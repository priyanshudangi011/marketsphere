import crypto from 'node:crypto';
import { Router } from 'express';
import { ORDER_TRANSITIONS, returnRequestSchema, type OrderStatus } from '@marketsphere/shared';
import { z } from 'zod';
import { claimIdempotencyKeyPgTx, runDurableTx } from '../db/pgTransactions.js';
import { store } from '../db/store.js';
import { paymentSandbox, shippingSandbox } from '../integrations/thirdPartySandboxes.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { AppError } from '../utils/errors.js';
import { commitOrderPaymentCapture } from './paymentCaptureHelper.js';

export const ordersRouter = Router();

ordersRouter.get('/orders', authenticate, (req, res) => {
  const role = req.user!.role;
  let orders = Array.from(store.orders.values());

  if (role === 'customer') {
    orders = orders.filter((o) => o.customerId === req.user!.sub);
  } else if (role === 'seller') {
    const seller = Array.from(store.sellers.values()).find((s) => s.ownerUserId === req.user!.sub);
    orders = seller
      ? orders
          .filter((o) => o.items.some((i) => i.sellerId === seller.id))
          .map((o) => ({
            ...o,
            items: o.items.filter((i) => i.sellerId === seller.id),
          }))
      : [];
  }

  res.json({
    success: true,
    requestId: req.requestId,
    data: orders.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
  });
});

ordersRouter.get('/orders/:id', authenticate, (req, res, next) => {
  const order = store.orders.get(String(req.params.id));
  if (!order) return next(new AppError(404, 'ORDER_NOT_FOUND', 'Order not found.'));

  const role = req.user!.role;
  if (role === 'customer' && order.customerId !== req.user!.sub) {
    return next(new AppError(403, 'FORBIDDEN', 'You do not have access to this order.'));
  }
  if (role === 'seller') {
    const seller = Array.from(store.sellers.values()).find((s) => s.ownerUserId === req.user!.sub);
    if (!seller || !order.items.some((i) => i.sellerId === seller.id)) {
      return next(new AppError(403, 'FORBIDDEN', 'Order does not contain items for your store.'));
    }
  }

  const payment = Array.from(store.payments.values()).find((p) => p.orderId === order.id);
  const shipments = Array.from(store.shipments.values()).filter((s) => s.orderId === order.id);

  res.json({
    success: true,
    requestId: req.requestId,
    data: { order, payment, shipments },
  });
});

const transitionSchema = z.object({
  status: z.enum([
    'pending_payment',
    'confirmed',
    'picking',
    'shipped',
    'delivered',
    'cancelled',
    'return_requested',
    'refunded',
  ]),
});

ordersRouter.post('/orders/:id/transition', authenticate, requireRole('warehouse_operator', 'support_agent', 'admin', 'seller'), async (req, res, next) => {
  try {
    const { status } = transitionSchema.parse(req.body);
    const order = await runDurableTx(() => {
      const target = store.orders.get(String(req.params.id));
      if (!target) throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found.');

      if (req.user!.role === 'seller') {
        const seller = Array.from(store.sellers.values()).find((s) => s.ownerUserId === req.user!.sub);
        if (!seller || !target.items.some((i) => i.sellerId === seller.id)) {
          throw new AppError(403, 'FORBIDDEN', 'Order does not belong to your seller account.');
        }
      }

      const allowed = ORDER_TRANSITIONS[target.status];
      if (!allowed.includes(status as OrderStatus)) {
        throw new AppError(
          409,
          'INVALID_STATE_TRANSITION',
          `Cannot transition order from '${target.status}' to '${status}'.`
        );
      }

      target.status = status as OrderStatus;
      target.updatedAt = new Date().toISOString();
      return target;
    });

    res.json({ success: true, requestId: req.requestId, data: order });
  } catch (err) {
    next(err);
  }
});

ordersRouter.post('/orders/:id/capture-sandbox', authenticate, requireRole('customer', 'admin'), async (req, res, next) => {
  try {
    const result = await runDurableTx(async (pgClient) => {
      const order = store.orders.get(String(req.params.id));
      if (!order) throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found.');
      if (req.user!.role === 'customer' && order.customerId !== req.user!.sub) {
        throw new AppError(403, 'FORBIDDEN', 'You do not have access to this order.');
      }

      const payment = Array.from(store.payments.values()).find((p) => p.orderId === order.id);
      if (!payment) throw new AppError(404, 'PAYMENT_NOT_FOUND', 'Payment record not found.');

      if (payment.status === 'captured') {
        return { order, payment, idempotentReplay: true };
      }
      if (order.status !== 'pending_payment') {
        throw new AppError(409, 'INVALID_ORDER_STATE', `Order is in state '${order.status}'.`);
      }

      if (pgClient) {
        const claimed = await claimIdempotencyKeyPgTx(pgClient, 'capture_sandbox', order.id, {
          paymentId: payment.id,
        });
        if (!claimed) {
          return { order, payment, idempotentReplay: true };
        }
      }

      commitOrderPaymentCapture(order, payment, new Date().toISOString());
      store.recordAudit({
        correlationId: req.requestId,
        actorId: req.user!.sub,
        actorRole: req.user!.role,
        action: 'payment.sandbox_captured',
        resourceType: 'order',
        resourceId: order.id,
        details: { paymentId: payment.id },
      });
      return { order, payment, idempotentReplay: false };
    });

    res.json({ success: true, requestId: req.requestId, data: result });
  } catch (err) {
    next(err);
  }
});

ordersRouter.post('/orders/:id/ship', authenticate, requireRole('seller', 'warehouse_operator', 'admin'), async (req, res, next) => {
  try {
    const shipment = await runDurableTx(async () => {
      const order = store.orders.get(String(req.params.id));
      if (!order) throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found.');
      if (order.status !== 'confirmed' && order.status !== 'picking') {
        throw new AppError(409, 'ORDER_NOT_READY_TO_SHIP', `Order status '${order.status}' cannot be shipped.`);
      }

      let sellerId = order.items[0]?.sellerId;
      if (req.user!.role === 'seller') {
        const seller = Array.from(store.sellers.values()).find((s) => s.ownerUserId === req.user!.sub);
        if (!seller || !order.items.some((i) => i.sellerId === seller.id)) {
          throw new AppError(403, 'FORBIDDEN', 'Cannot ship items for another seller.');
        }
        sellerId = seller.id;
      }

      const label = await shippingSandbox.createLabel({
        orderId: order.id,
        sellerId,
        carrier: typeof req.body?.carrier === 'string' ? req.body.carrier : undefined,
      });

      const shipmentId = `shp-${crypto.randomUUID().slice(0, 8)}`;
      const nowIso = new Date().toISOString();
      const created = {
        id: shipmentId,
        orderId: order.id,
        sellerId,
        carrier: label.carrier,
        trackingNumber: label.trackingNumber,
        status: 'label_created' as const,
        labelUrl: label.labelUrl,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      store.shipments.set(shipmentId, created);

      order.status = 'shipped';
      order.updatedAt = nowIso;
      return created;
    });

    res.status(201).json({ success: true, requestId: req.requestId, data: shipment });
  } catch (err) {
    next(err);
  }
});

ordersRouter.get('/returns', authenticate, (req, res) => {
  let list = Array.from(store.returns.values());
  if (req.user!.role === 'customer') {
    list = list.filter((r) => r.customerId === req.user!.sub);
  }
  res.json({ success: true, requestId: req.requestId, data: list });
});

ordersRouter.post('/returns', authenticate, requireRole('customer', 'support_agent', 'admin'), async (req, res, next) => {
  try {
    const body = returnRequestSchema.parse(req.body);
    const ret = await runDurableTx(() => {
      const order = store.orders.get(body.orderId);
      if (!order) throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found.');
      if (req.user!.role === 'customer' && order.customerId !== req.user!.sub) {
        throw new AppError(403, 'FORBIDDEN', 'Cannot request return for another customer order.');
      }

      const item = order.items.find((i) => i.id === body.orderItemId);
      if (!item || body.quantity > item.quantity) {
        throw new AppError(400, 'INVALID_RETURN_ITEM', 'Order item not found or quantity exceeds purchased quantity.');
      }

      const returnId = `ret-${crypto.randomUUID().slice(0, 8)}`;
      const nowIso = new Date().toISOString();
      const refundAmountCents = item.unitPriceCents * body.quantity;
      const created = {
        id: returnId,
        orderId: order.id,
        orderItemId: item.id,
        customerId: order.customerId,
        quantity: body.quantity,
        reason: body.reason,
        status: 'requested' as const,
        refundAmountCents,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      store.returns.set(returnId, created);
      if (order.status === 'shipped' || order.status === 'delivered') {
        order.status = 'return_requested';
        order.updatedAt = nowIso;
      }
      return created;
    });

    res.status(201).json({ success: true, requestId: req.requestId, data: ret });
  } catch (err) {
    next(err);
  }
});

ordersRouter.post('/returns/:id/decide', authenticate, requireRole('support_agent', 'admin'), async (req, res, next) => {
  try {
    const decision = z
      .object({
        approve: z.boolean(),
        idempotencyKey: z.string().min(4).max(128).optional(),
      })
      .parse(req.body);

    const outcome = await runDurableTx(async (pgClient) => {
      const ret = store.returns.get(String(req.params.id));
      if (!ret) throw new AppError(404, 'RETURN_NOT_FOUND', 'Return request not found.');

      if (ret.status === 'refunded' || ret.status === 'rejected') {
        return { return: ret, idempotentReplay: true };
      }

      const nowIso = new Date().toISOString();
      ret.reviewedBy = req.user!.sub;
      ret.updatedAt = nowIso;

      if (!decision.approve) {
        ret.status = 'rejected';
        return { return: ret, idempotentReplay: false };
      }

      const payment = Array.from(store.payments.values()).find((p) => p.orderId === ret.orderId);
      if (!payment || payment.status === 'refunded') {
        ret.status = 'refunded';
        return { return: ret, idempotentReplay: true };
      }

      const idemKey = decision.idempotencyKey ?? `refund:${ret.id}`;
      if (pgClient) {
        const claimed = await claimIdempotencyKeyPgTx(pgClient, 'refund', idemKey, {
          returnId: ret.id,
          paymentId: payment.id,
        });
        if (!claimed) {
          ret.status = 'refunded';
          return { return: ret, payment, idempotentReplay: true };
        }
      }

      await paymentSandbox.issueRefund({
        providerPaymentId: payment.providerPaymentId,
        amountCents: ret.refundAmountCents,
        idempotencyKey: idemKey,
      });

      payment.refundedCents = Math.min(payment.amountCents, payment.refundedCents + ret.refundAmountCents);
      payment.status = 'refunded';
      payment.updatedAt = nowIso;
      ret.status = 'refunded';
      ret.idempotencyKey = idemKey;

      const order = store.orders.get(ret.orderId);
      if (order) {
        order.status = 'refunded';
        order.updatedAt = nowIso;
      }

      return { return: ret, payment, idempotentReplay: false };
    });

    res.json({ success: true, requestId: req.requestId, data: outcome });
  } catch (err) {
    next(err);
  }
});
