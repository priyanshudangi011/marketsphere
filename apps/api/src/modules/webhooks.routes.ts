import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config/env.js';
import { claimWebhookEventPgTx, runDurableTx } from '../db/pgTransactions.js';
import { store } from '../db/store.js';
import { sha256, verifyHmacSha256 } from '../utils/crypto.js';
import { AppError } from '../utils/errors.js';
import { commitOrderPaymentCapture } from './paymentCaptureHelper.js';

export const webhooksRouter = Router();

const paymentWebhookSchema = z.object({
  eventId: z.string().min(4),
  eventType: z.enum(['payment.captured', 'payment.failed', 'payment.refunded']),
  providerPaymentId: z.string().min(4),
  amountCents: z.number().int().nonnegative().optional(),
});

const shippingWebhookSchema = z.object({
  eventId: z.string().min(4),
  trackingNumber: z.string().min(4),
  status: z.enum(['label_created', 'in_transit', 'out_for_delivery', 'delivered', 'exception']),
});

webhooksRouter.post('/webhooks/payment', async (req, res, next) => {
  try {
    const signature = req.header('x-webhook-signature') ?? '';
    const rawPayload = JSON.stringify(req.body);
    if (!verifyHmacSha256(rawPayload, signature, config.webhookPaymentSecret)) {
      throw new AppError(401, 'INVALID_WEBHOOK_SIGNATURE', 'Payment webhook signature verification failed.');
    }

    const event = paymentWebhookSchema.parse(req.body);

    const outcome = await runDurableTx(async (pgClient) => {
      const dedupeKey = `sandbox_pay:${event.eventId}`;
      if (store.webhookEvents.has(dedupeKey)) {
        return { duplicate: true, eventId: event.eventId };
      }
      if (pgClient) {
        const claimed = await claimWebhookEventPgTx(pgClient, {
          dedupeKey,
          provider: 'sandbox_pay',
          eventId: event.eventId,
          eventType: event.eventType,
          payloadHash: sha256(rawPayload),
          processedAt: new Date().toISOString(),
        });
        if (!claimed) {
          return { duplicate: true, eventId: event.eventId };
        }
      }

      const payment = Array.from(store.payments.values()).find(
        (p) => p.providerPaymentId === event.providerPaymentId
      );
      if (!payment) {
        throw new AppError(404, 'PAYMENT_NOT_FOUND', 'Referenced payment record not found.');
      }

      const order = store.orders.get(payment.orderId);
      if (!order) {
        throw new AppError(404, 'ORDER_NOT_FOUND', 'Referenced order record not found.');
      }

      const nowIso = new Date().toISOString();
      store.webhookEvents.set(dedupeKey, {
        id: crypto.randomUUID(),
        provider: 'sandbox_pay',
        eventId: event.eventId,
        eventType: event.eventType,
        payloadHash: sha256(rawPayload),
        processedAt: nowIso,
      });

      if (event.eventType === 'payment.captured' && payment.status !== 'captured') {
        commitOrderPaymentCapture(order, payment, nowIso);
      } else if (event.eventType === 'payment.failed' && payment.status !== 'failed') {
        payment.status = 'failed';
        payment.updatedAt = nowIso;
        order.status = 'cancelled';
        order.updatedAt = nowIso;

        for (const resv of store.stockReservations.values()) {
          if (resv.orderId === order.id && resv.status === 'active') {
            const bal = store.inventoryBalances.get(`${resv.skuId}:${resv.warehouseId}`);
            if (bal) {
              bal.reserved = Math.max(0, bal.reserved - resv.quantity);
              bal.version += 1;
              bal.updatedAt = nowIso;
            }
            resv.status = 'released';
            store.stockLedger.push({
              id: crypto.randomUUID(),
              skuId: resv.skuId,
              warehouseId: resv.warehouseId,
              delta: resv.quantity,
              movementType: 'release',
              referenceType: 'payment_failed',
              referenceId: payment.id,
              idempotencyKey: `release:${order.id}:${resv.skuId}`,
              createdAt: nowIso,
            });
          }
        }
      } else if (event.eventType === 'payment.refunded') {
        const refundDelta = event.amountCents ?? payment.amountCents;
        if (payment.status !== 'refunded') {
          payment.refundedCents = Math.min(payment.amountCents, payment.refundedCents + refundDelta);
          payment.status = 'refunded';
          payment.updatedAt = nowIso;
          order.status = 'refunded';
          order.updatedAt = nowIso;
        }
      }

      return { duplicate: false, eventId: event.eventId, orderStatus: order.status, paymentStatus: payment.status };
    });

    res.json({ success: true, requestId: req.requestId, data: outcome });
  } catch (err) {
    next(err);
  }
});

webhooksRouter.post('/webhooks/shipping', async (req, res, next) => {
  try {
    const signature = req.header('x-webhook-signature') ?? '';
    const rawPayload = JSON.stringify(req.body);
    if (!verifyHmacSha256(rawPayload, signature, config.webhookShippingSecret)) {
      throw new AppError(401, 'INVALID_WEBHOOK_SIGNATURE', 'Shipping webhook signature verification failed.');
    }

    const event = shippingWebhookSchema.parse(req.body);
    const dedupeKey = `sandbox_ship:${event.eventId}`;
    const outcome = await runDurableTx(async (pgClient) => {
      if (store.webhookEvents.has(dedupeKey)) {
        return { duplicate: true };
      }
      if (pgClient) {
        const claimed = await claimWebhookEventPgTx(pgClient, {
          dedupeKey,
          provider: 'sandbox_ship',
          eventId: event.eventId,
          eventType: `shipment.${event.status}`,
          payloadHash: sha256(rawPayload),
          processedAt: new Date().toISOString(),
        });
        if (!claimed) {
          return { duplicate: true };
        }
      }

      const shipment = Array.from(store.shipments.values()).find(
        (s) => s.trackingNumber === event.trackingNumber
      );
      if (!shipment) {
        throw new AppError(404, 'SHIPMENT_NOT_FOUND', 'Shipment not found.');
      }

      const nowIso = new Date().toISOString();
      store.webhookEvents.set(dedupeKey, {
        id: crypto.randomUUID(),
        provider: 'sandbox_ship',
        eventId: event.eventId,
        eventType: `shipment.${event.status}`,
        payloadHash: sha256(rawPayload),
        processedAt: nowIso,
      });

      shipment.status = event.status;
      shipment.updatedAt = nowIso;

      if (event.status === 'delivered') {
        const order = store.orders.get(shipment.orderId);
        if (order && order.status === 'shipped') {
          order.status = 'delivered';
          order.updatedAt = nowIso;
        }
      }

      return { duplicate: false, shipment };
    });

    res.json({ success: true, requestId: req.requestId, data: outcome });
  } catch (err) {
    next(err);
  }
});
