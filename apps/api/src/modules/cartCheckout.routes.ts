import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { addToCartSchema, checkoutSchema } from '@marketsphere/shared';
import { config } from '../config/env.js';
import {
  claimIdempotencyKeyPgTx,
  reserveBalanceInPgTx,
  runDurableTx,
} from '../db/pgTransactions.js';
import { store, type OrderItemRecord, type OrderRecord } from '../db/store.js';
import { emailSandbox, paymentSandbox } from '../integrations/thirdPartySandboxes.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { createRateLimiter } from '../middleware/rateLimit.js';
import { AppError } from '../utils/errors.js';

export const cartCheckoutRouter = Router();
const checkoutLimiter = createRateLimiter('checkout', 15, 60_000);

function getCartDetails(userId: string) {
  const items = store.carts.get(userId) ?? [];
  let subtotalCents = 0;
  const enriched = items
    .map((item) => {
      const sku = store.skus.get(item.skuId);
      if (!sku) return null;
      const product = store.products.get(sku.productId);
      const lineTotalCents = sku.priceCents * item.quantity;
      subtotalCents += lineTotalCents;
      return {
        skuId: sku.id,
        skuCode: sku.skuCode,
        skuTitle: sku.title,
        productId: sku.productId,
        productTitle: product?.title ?? 'Unknown Product',
        unitPriceCents: sku.priceCents,
        quantity: item.quantity,
        lineTotalCents,
      };
    })
    .filter((i): i is NonNullable<typeof i> => i !== null);

  return { items: enriched, subtotalCents };
}

cartCheckoutRouter.get('/cart', authenticate, (req, res) => {
  res.json({
    success: true,
    requestId: req.requestId,
    data: getCartDetails(req.user!.sub),
  });
});

cartCheckoutRouter.post('/cart/items', authenticate, async (req, res, next) => {
  try {
    const body = addToCartSchema.parse(req.body);
    const data = await runDurableTx(() => {
      const sku = store.skus.get(body.skuId);
      if (!sku || !sku.isActive) {
        throw new AppError(404, 'SKU_NOT_FOUND', 'Requested SKU is unavailable.');
      }

      const items = store.carts.get(req.user!.sub) ?? [];
      const existing = items.find((i) => i.skuId === body.skuId);
      if (existing) {
        existing.quantity += body.quantity;
      } else {
        items.push({ skuId: body.skuId, quantity: body.quantity, addedAt: new Date().toISOString() });
      }
      store.carts.set(req.user!.sub, items);
      return getCartDetails(req.user!.sub);
    });

    res.status(201).json({
      success: true,
      requestId: req.requestId,
      data,
    });
  } catch (err) {
    next(err);
  }
});

cartCheckoutRouter.patch('/cart/items/:skuId', authenticate, async (req, res, next) => {
  try {
    const { quantity } = z.object({ quantity: z.number().int().min(0).max(100) }).parse(req.body);
    const data = await runDurableTx(() => {
      const items = store.carts.get(req.user!.sub) ?? [];
      if (quantity === 0) {
        store.carts.set(
          req.user!.sub,
          items.filter((i) => i.skuId !== req.params.skuId)
        );
      } else {
        const existing = items.find((i) => i.skuId === req.params.skuId);
        if (!existing) {
          throw new AppError(404, 'CART_ITEM_NOT_FOUND', 'Cart item not found.');
        }
        existing.quantity = quantity;
        store.carts.set(req.user!.sub, items);
      }
      return getCartDetails(req.user!.sub);
    });
    res.json({
      success: true,
      requestId: req.requestId,
      data,
    });
  } catch (err) {
    next(err);
  }
});

cartCheckoutRouter.delete('/cart/items/:skuId', authenticate, async (req, res, next) => {
  try {
    const data = await runDurableTx(() => {
      const items = store.carts.get(req.user!.sub) ?? [];
      store.carts.set(
        req.user!.sub,
        items.filter((i) => i.skuId !== req.params.skuId)
      );
      return getCartDetails(req.user!.sub);
    });
    res.json({
      success: true,
      requestId: req.requestId,
      data,
    });
  } catch (err) {
    next(err);
  }
});

cartCheckoutRouter.post('/checkout', authenticate, requireRole('customer', 'admin'), checkoutLimiter, async (req, res, next) => {
  try {
    const body = checkoutSchema.parse(req.body);

    const checkoutResult = await runDurableTx(async (pgClient) => {
      // 1. Idempotency check: prevent duplicate order on network retry
      const existingOrder = Array.from(store.orders.values()).find(
        (o) => o.idempotencyKey === body.idempotencyKey && o.customerId === req.user!.sub
      );
      if (existingOrder) {
        const payment = Array.from(store.payments.values()).find((p) => p.orderId === existingOrder.id);
        return { order: existingOrder, payment, idempotentReplay: true };
      }

      const cartItems = store.carts.get(req.user!.sub) ?? [];
      if (cartItems.length === 0) {
        throw new AppError(400, 'EMPTY_CART', 'Your shopping cart is empty.');
      }

      const now = new Date();
      const nowIso = now.toISOString();
      const expiresAt = new Date(now.getTime() + config.reservationTtlMinutes * 60_000).toISOString();

      // 2. Validate availability and find warehouse balances atomically under lock
      const plannedAllocations: Array<{
        skuId: string;
        warehouseId: string;
        sellerId: string;
        quantity: number;
        unitPriceCents: number;
        commissionBps: number;
      }> = [];

      let subtotalCents = 0;

      for (const item of cartItems) {
        const sku = store.skus.get(item.skuId);
        if (!sku || !sku.isActive) {
          throw new AppError(404, 'SKU_UNAVAILABLE', `SKU ${item.skuId} is no longer available.`);
        }
        const seller = store.sellers.get(sku.sellerId);
        if (!seller || seller.status !== 'approved') {
          throw new AppError(409, 'SELLER_UNAVAILABLE', 'Seller is not active.');
        }

        const balance = Array.from(store.inventoryBalances.values()).find(
          (b) => b.skuId === sku.id && b.onHand - b.reserved >= item.quantity
        );
        if (!balance) {
          throw new AppError(
            409,
            'INSUFFICIENT_STOCK',
            `Insufficient available stock for SKU ${sku.skuCode}.`
          );
        }

        subtotalCents += sku.priceCents * item.quantity;
        plannedAllocations.push({
          skuId: sku.id,
          warehouseId: balance.warehouseId,
          sellerId: sku.sellerId,
          quantity: item.quantity,
          unitPriceCents: sku.priceCents,
          commissionBps: seller.commissionBps,
        });
      }

      // 3. Apply and validate promotion / discount code on server
      let discountCents = 0;
      let appliedCode: string | undefined;
      if (body.discountCode) {
        const code = body.discountCode.trim().toUpperCase();
        const discount = store.discounts.get(code);
        if (!discount || !discount.isActive || discount.validUntil < nowIso) {
          throw new AppError(400, 'INVALID_DISCOUNT', 'Discount code is invalid or expired.');
        }
        if (discount.maxUses !== undefined && discount.usedCount >= discount.maxUses) {
          throw new AppError(400, 'DISCOUNT_EXHAUSTED', 'Discount code usage limit reached.');
        }
        if (subtotalCents < discount.minSubtotalCents) {
          throw new AppError(
            400,
            'DISCOUNT_MIN_SUBTOTAL',
            `Minimum subtotal of ${discount.minSubtotalCents} cents required for code ${code}.`
          );
        }
        discountCents =
          discount.discountType === 'percentage'
            ? Math.floor((subtotalCents * discount.value) / 100)
            : Math.min(subtotalCents, discount.value);
        discount.usedCount += 1;
        appliedCode = code;
      }

      const taxableCents = Math.max(0, subtotalCents - discountCents);
      const taxCents = Math.round(taxableCents * 0.08);
      const shippingCents = taxableCents >= 20000 ? 0 : 995;
      const totalCents = taxableCents + taxCents + shippingCents;

      const orderId = `ord-${crypto.randomUUID().slice(0, 8)}`;

      // 4. Reserve stock (with PostgreSQL FOR UPDATE row locks when DATA_BACKEND=postgres) and append stock_ledger entries
      const orderItems: OrderItemRecord[] = [];
      for (const alloc of plannedAllocations) {
        const resvId = `resv-${crypto.randomUUID().slice(0, 8)}`;
        const ledgerId = crypto.randomUUID();
        const resvIdemKey = `resv:${orderId}:${alloc.skuId}`;
        const ledgerIdemKey = `ledger:reserve:${orderId}:${alloc.skuId}`;

        if (pgClient) {
          const lockedWh = await reserveBalanceInPgTx(pgClient, {
            skuId: alloc.skuId,
            quantity: alloc.quantity,
            reservationId: resvId,
            orderId,
            userId: req.user!.sub,
            resvIdempotencyKey: resvIdemKey,
            ledgerId,
            ledgerIdempotencyKey: ledgerIdemKey,
            expiresAt,
            nowIso,
          });
          if (!lockedWh) {
            throw new AppError(409, 'INSUFFICIENT_STOCK', `Insufficient available stock for SKU ${alloc.skuId}.`);
          }
          alloc.warehouseId = lockedWh;
        }

        const bal = store.inventoryBalances.get(`${alloc.skuId}:${alloc.warehouseId}`)!;
        bal.reserved += alloc.quantity;
        bal.version += 1;
        bal.updatedAt = nowIso;

        store.stockReservations.set(resvId, {
          id: resvId,
          skuId: alloc.skuId,
          warehouseId: alloc.warehouseId,
          orderId,
          userId: req.user!.sub,
          quantity: alloc.quantity,
          status: 'active',
          idempotencyKey: resvIdemKey,
          expiresAt,
          createdAt: nowIso,
        });

        store.stockLedger.push({
          id: ledgerId,
          skuId: alloc.skuId,
          warehouseId: alloc.warehouseId,
          delta: -alloc.quantity,
          movementType: 'reserve',
          referenceType: 'order',
          referenceId: orderId,
          idempotencyKey: ledgerIdemKey,
          createdAt: nowIso,
        });

        const lineTotalCents = alloc.unitPriceCents * alloc.quantity;
        const commissionCents = Math.round((lineTotalCents * alloc.commissionBps) / 10000);
        orderItems.push({
          id: `oi-${crypto.randomUUID().slice(0, 8)}`,
          orderId,
          skuId: alloc.skuId,
          sellerId: alloc.sellerId,
          warehouseId: alloc.warehouseId,
          quantity: alloc.quantity,
          unitPriceCents: alloc.unitPriceCents,
          lineTotalCents,
          commissionCents,
          fulfillmentStatus: 'pending',
        });
      }

      const order: OrderRecord = {
        id: orderId,
        customerId: req.user!.sub,
        status: 'pending_payment',
        subtotalCents,
        discountCents,
        taxCents,
        shippingCents,
        totalCents,
        currency: 'USD',
        discountCode: appliedCode,
        shippingAddress: body.shippingAddress,
        idempotencyKey: body.idempotencyKey,
        items: orderItems,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      store.orders.set(orderId, order);

      // 5. Create sandbox payment intent
      const intent = await paymentSandbox.createPaymentIntent({
        orderId,
        amountCents: totalCents,
        currency: 'USD',
        idempotencyKey: `pay:${body.idempotencyKey}`,
      });

      const paymentId = `pay-${crypto.randomUUID().slice(0, 8)}`;
      const payment = {
        id: paymentId,
        orderId,
        provider: intent.provider,
        providerPaymentId: intent.providerPaymentId,
        amountCents: totalCents,
        refundedCents: 0,
        currency: 'USD',
        status: 'authorized' as const,
        idempotencyKey: `pay:${body.idempotencyKey}`,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      store.payments.set(paymentId, payment);

      if (pgClient) {
        const claimed = await claimIdempotencyKeyPgTx(pgClient, `checkout:${req.user!.sub}`, body.idempotencyKey, {
          orderId,
          paymentId,
        });
        if (!claimed) {
          throw new AppError(409, 'DUPLICATE_CHECKOUT', 'Checkout idempotency key already claimed.');
        }
      }

      // Clear customer cart after successful reservation & order creation
      store.carts.set(req.user!.sub, []);

      // Index an owner-scoped order summary for grounded customer AI assistant
      store.upsertKnowledgeChunk({
        sourceType: 'order_summary',
        sourceId: orderId,
        tenantId: req.user!.sub,
        accessScope: 'customer_owner',
        allowedRoles: ['customer', 'support_agent', 'admin'],
        content: `Order ${orderId} status is ${order.status}, total $${(totalCents / 100).toFixed(2)} USD with ${orderItems.length} line item(s).`,
        metadata: { orderId },
        isRevoked: false,
      });

      const user = store.users.get(req.user!.sub);
      if (user) {
        await emailSandbox.sendTransactional(
          user.email,
          `MarketSphere Order ${orderId} Received`,
          'order_received'
        );
      }

      return { order, payment, clientSecret: intent.clientSecret, idempotentReplay: false };
    });

    res.status(checkoutResult.idempotentReplay ? 200 : 201).json({
      success: true,
      requestId: req.requestId,
      data: checkoutResult,
    });
  } catch (err) {
    next(err);
  }
});
