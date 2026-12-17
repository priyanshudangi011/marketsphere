import crypto from 'node:crypto';
import { Router } from 'express';
import { sellerOnboardingSchema } from '@marketsphere/shared';
import { runDurableTx } from '../db/pgTransactions.js';
import { store } from '../db/store.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { AppError } from '../utils/errors.js';

export const sellersRouter = Router();

sellersRouter.get('/me', authenticate, requireRole('seller', 'admin'), (req, res, next) => {
  const seller = Array.from(store.sellers.values()).find((s) => s.ownerUserId === req.user!.sub);
  if (!seller) {
    return next(new AppError(404, 'SELLER_NOT_FOUND', 'No seller profile associated with your account.'));
  }
  res.json({ success: true, requestId: req.requestId, data: seller });
});

sellersRouter.get('/', authenticate, requireRole('admin', 'support_agent'), (req, res) => {
  res.json({
    success: true,
    requestId: req.requestId,
    data: Array.from(store.sellers.values()),
  });
});

sellersRouter.post('/onboard', authenticate, requireRole('seller', 'customer'), async (req, res, next) => {
  try {
    const body = sellerOnboardingSchema.parse(req.body);
    const seller = await runDurableTx(() => {
      const existing = Array.from(store.sellers.values()).find((s) => s.ownerUserId === req.user!.sub);
      if (existing) {
        throw new AppError(409, 'SELLER_EXISTS', 'Seller profile already exists for this user.');
      }

      const sellerId = `sel-${crypto.randomUUID().slice(0, 8)}`;
      const created = {
        id: sellerId,
        ownerUserId: req.user!.sub,
        storeName: body.storeName,
        legalName: body.legalName,
        taxId: body.taxId,
        supportEmail: body.supportEmail,
        status: 'pending' as const,
        commissionBps: body.commissionBps ?? 1200,
        createdAt: new Date().toISOString(),
      };
      store.sellers.set(sellerId, created);

      const user = store.users.get(req.user!.sub);
      if (user && user.role === 'customer') {
        user.role = 'seller';
      }

      // Create default warehouse for new seller
      const whId = `wh-${crypto.randomUUID().slice(0, 8)}`;
      store.warehouses.set(whId, {
        id: whId,
        sellerId,
        code: `WH-${sellerId.toUpperCase()}`,
        name: `${body.storeName} Primary Warehouse`,
        region: 'us-east',
        isActive: true,
      });

      return created;
    });

    res.status(201).json({ success: true, requestId: req.requestId, data: seller });
  } catch (err) {
    next(err);
  }
});

sellersRouter.post('/:id/approve', authenticate, requireRole('admin'), async (req, res, next) => {
  try {
    const seller = await runDurableTx(() => {
      const target = store.sellers.get(String(req.params.id));
      if (!target) throw new AppError(404, 'SELLER_NOT_FOUND', 'Seller not found.');
      target.status = 'approved';
      store.recordAudit({
        correlationId: req.requestId,
        actorId: req.user!.sub,
        actorRole: req.user!.role,
        action: 'seller.approved',
        resourceType: 'seller',
        resourceId: target.id,
        details: { storeName: target.storeName },
      });
      return target;
    });
    res.json({ success: true, requestId: req.requestId, data: seller });
  } catch (err) {
    next(err);
  }
});

sellersRouter.post('/:id/suspend', authenticate, requireRole('admin'), async (req, res, next) => {
  try {
    const seller = await runDurableTx(() => {
      const target = store.sellers.get(String(req.params.id));
      if (!target) throw new AppError(404, 'SELLER_NOT_FOUND', 'Seller not found.');
      target.status = 'suspended';
      return target;
    });
    res.json({ success: true, requestId: req.requestId, data: seller });
  } catch (err) {
    next(err);
  }
});

sellersRouter.get('/:id/settlements', authenticate, requireRole('seller', 'admin'), (req, res, next) => {
  const seller = store.sellers.get(String(req.params.id));
  if (!seller) return next(new AppError(404, 'SELLER_NOT_FOUND', 'Seller not found.'));
  if (req.user!.role === 'seller' && seller.ownerUserId !== req.user!.sub) {
    return next(new AppError(403, 'FORBIDDEN', 'Cannot view settlements for another seller.'));
  }

  let grossSalesCents = 0;
  let commissionCents = 0;
  let refundsCents = 0;

  for (const order of store.orders.values()) {
    if (order.status === 'cancelled') continue;
    for (const item of order.items) {
      if (item.sellerId === seller.id) {
        grossSalesCents += item.lineTotalCents;
        commissionCents += item.commissionCents;
      }
    }
  }

  for (const ret of store.returns.values()) {
    if (ret.status === 'refunded') {
      const order = store.orders.get(ret.orderId);
      const item = order?.items.find((i) => i.id === ret.orderItemId);
      if (item?.sellerId === seller.id) {
        refundsCents += ret.refundAmountCents;
      }
    }
  }

  res.json({
    success: true,
    requestId: req.requestId,
    data: {
      sellerId: seller.id,
      storeName: seller.storeName,
      commissionBps: seller.commissionBps,
      grossSalesCents,
      commissionCents,
      refundsCents,
      netPayoutCents: Math.max(0, grossSalesCents - commissionCents - refundsCents),
    },
  });
});
