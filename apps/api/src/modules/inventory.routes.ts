import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { claimIdempotencyKeyPgTx, runDurableTx } from '../db/pgTransactions.js';
import { store } from '../db/store.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { AppError } from '../utils/errors.js';

export const inventoryRouter = Router();

const restockSchema = z.object({
  skuId: z.string().min(1),
  warehouseId: z.string().min(1),
  quantity: z.number().int().min(1).max(100_000),
  idempotencyKey: z.string().min(4).max(128),
});

inventoryRouter.get('/warehouses', authenticate, (req, res) => {
  let list = Array.from(store.warehouses.values());
  if (req.user!.role === 'seller') {
    const seller = Array.from(store.sellers.values()).find((s) => s.ownerUserId === req.user!.sub);
    list = seller ? list.filter((w) => w.sellerId === seller.id) : [];
  }
  res.json({ success: true, requestId: req.requestId, data: list });
});

inventoryRouter.get('/inventory', authenticate, requireRole('seller', 'warehouse_operator', 'admin'), (req, res) => {
  const seller = Array.from(store.sellers.values()).find((s) => s.ownerUserId === req.user!.sub);
  const items = Array.from(store.inventoryBalances.values())
    .map((bal) => {
      const sku = store.skus.get(bal.skuId);
      const product = sku ? store.products.get(sku.productId) : undefined;
      return {
        ...bal,
        available: Math.max(0, bal.onHand - bal.reserved),
        skuCode: sku?.skuCode,
        productTitle: product?.title,
        sellerId: sku?.sellerId,
      };
    })
    .filter((item) => (req.user!.role === 'seller' ? item.sellerId === seller?.id : true));

  res.json({ success: true, requestId: req.requestId, data: items });
});

inventoryRouter.post('/inventory/restock', authenticate, requireRole('seller', 'warehouse_operator', 'admin'), async (req, res, next) => {
  try {
    const body = restockSchema.parse(req.body);
    const result = await runDurableTx(async (pgClient) => {
      const duplicate = store.stockLedger.find((l) => l.idempotencyKey === body.idempotencyKey);
      const sku = store.skus.get(body.skuId);
      if (!sku) throw new AppError(404, 'SKU_NOT_FOUND', 'SKU not found.');

      if (req.user!.role === 'seller') {
        const seller = Array.from(store.sellers.values()).find((s) => s.ownerUserId === req.user!.sub);
        if (!seller || sku.sellerId !== seller.id) {
          throw new AppError(403, 'FORBIDDEN', 'Sellers can only restock their own SKUs.');
        }
      }

      const balId = `${body.skuId}:${body.warehouseId}`;
      const bal = store.inventoryBalances.get(balId);
      if (!bal) throw new AppError(404, 'BALANCE_NOT_FOUND', 'Inventory balance record not found.');

      if (duplicate) {
        return { balance: bal, idempotentReplay: true };
      }
      if (pgClient) {
        const claimed = await claimIdempotencyKeyPgTx(pgClient, 'restock', body.idempotencyKey, {
          skuId: body.skuId,
        });
        if (!claimed) {
          return { balance: bal, idempotentReplay: true };
        }
      }

      bal.onHand += body.quantity;
      bal.version += 1;
      bal.updatedAt = new Date().toISOString();

      store.stockLedger.push({
        id: crypto.randomUUID(),
        skuId: body.skuId,
        warehouseId: body.warehouseId,
        delta: body.quantity,
        movementType: 'restock',
        referenceType: 'manual_restock',
        referenceId: req.user!.sub,
        idempotencyKey: body.idempotencyKey,
        createdAt: bal.updatedAt,
      });

      return { balance: bal, idempotentReplay: false };
    });

    res.json({ success: true, requestId: req.requestId, data: result });
  } catch (err) {
    next(err);
  }
});

inventoryRouter.post('/inventory/expire-reservations', authenticate, requireRole('warehouse_operator', 'admin'), async (req, res, next) => {
  try {
    const releasedCount = await runDurableTx(() => {
      const nowIso = new Date().toISOString();
      let released = 0;

      for (const resv of store.stockReservations.values()) {
        if (resv.status === 'active' && resv.expiresAt <= nowIso) {
          const bal = store.inventoryBalances.get(`${resv.skuId}:${resv.warehouseId}`);
          if (bal && bal.reserved >= resv.quantity) {
            bal.reserved -= resv.quantity;
            bal.version += 1;
            bal.updatedAt = nowIso;
          }
          resv.status = 'expired';
          store.stockLedger.push({
            id: crypto.randomUUID(),
            skuId: resv.skuId,
            warehouseId: resv.warehouseId,
            delta: resv.quantity,
            movementType: 'release',
            referenceType: 'reservation_expiry',
            referenceId: resv.id,
            idempotencyKey: `expire:${resv.id}`,
            createdAt: nowIso,
          });
          released += 1;
        }
      }
      return released;
    });

    res.json({ success: true, requestId: req.requestId, data: { releasedCount } });
  } catch (err) {
    next(err);
  }
});
