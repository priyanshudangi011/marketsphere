import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { runDurableTx } from '../db/pgTransactions.js';
import { store } from '../db/store.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { AppError } from '../utils/errors.js';

export const analyticsSupportRouter = Router();

analyticsSupportRouter.get(
  '/sellers/:id/analytics',
  authenticate,
  requireRole('seller', 'admin'),
  (req, res, next) => {
    const seller = store.sellers.get(String(req.params.id));
    if (!seller) return next(new AppError(404, 'SELLER_NOT_FOUND', 'Seller not found.'));
    if (req.user!.role === 'seller' && seller.ownerUserId !== req.user!.sub) {
      return next(new AppError(403, 'FORBIDDEN', 'Cannot view analytics for another seller.'));
    }

    const byCategory = new Map<string, { revenueCents: number; units: number }>();
    const byStatus = new Map<string, number>();
    const bySku = new Map<string, { skuCode: string; title: string; revenueCents: number; units: number }>();

    let grossSalesCents = 0;
    let commissionCents = 0;
    let orderCount = 0;

    for (const order of store.orders.values()) {
      const sellerItems = order.items.filter((i) => i.sellerId === seller.id);
      if (sellerItems.length === 0) continue;

      orderCount += 1;
      byStatus.set(order.status, (byStatus.get(order.status) ?? 0) + 1);
      if (order.status === 'cancelled') continue;

      for (const item of sellerItems) {
        grossSalesCents += item.lineTotalCents;
        commissionCents += item.commissionCents;

        const sku = store.skus.get(item.skuId);
        const prod = sku ? store.products.get(sku.productId) : undefined;
        const cat = prod?.category ?? 'Other';
        const prevCat = byCategory.get(cat) ?? { revenueCents: 0, units: 0 };
        byCategory.set(cat, {
          revenueCents: prevCat.revenueCents + item.lineTotalCents,
          units: prevCat.units + item.quantity,
        });

        const prevSku = bySku.get(item.skuId) ?? {
          skuCode: sku?.skuCode ?? item.skuId,
          title: prod?.title ?? item.skuId,
          revenueCents: 0,
          units: 0,
        };
        bySku.set(item.skuId, {
          ...prevSku,
          revenueCents: prevSku.revenueCents + item.lineTotalCents,
          units: prevSku.units + item.quantity,
        });
      }
    }

    const sellerProducts = Array.from(store.products.values()).filter((p) => p.sellerId === seller.id);
    const sellerSkus = Array.from(store.skus.values()).filter((s) => s.sellerId === seller.id);
    let lowStockCount = 0;
    for (const bal of store.inventoryBalances.values()) {
      if (sellerSkus.some((s) => s.id === bal.skuId) && bal.onHand - bal.reserved <= 5) {
        lowStockCount += 1;
      }
    }

    res.json({
      success: true,
      requestId: req.requestId,
      data: {
        sellerId: seller.id,
        storeName: seller.storeName,
        totalProducts: sellerProducts.length,
        totalSkus: sellerSkus.length,
        lowStockCount,
        orderCount,
        grossSalesCents,
        commissionCents,
        netPayoutCents: grossSalesCents - commissionCents,
        revenueByCategory: Array.from(byCategory.entries()).map(([category, v]) => ({
          category,
          revenueCents: v.revenueCents,
          units: v.units,
        })),
        ordersByStatus: Array.from(byStatus.entries()).map(([status, count]) => ({ status, count })),
        topProducts: Array.from(bySku.values())
          .sort((a, b) => b.revenueCents - a.revenueCents)
          .slice(0, 5),
      },
    });
  }
);

analyticsSupportRouter.get(
  '/admin/analytics',
  authenticate,
  requireRole('admin', 'support_agent'),
  (req, res) => {
    let gmvCents = 0;
    let totalCommissionCents = 0;
    const ordersByStatus = new Map<string, number>();
    const revenueByCategory = new Map<string, number>();

    for (const order of store.orders.values()) {
      ordersByStatus.set(order.status, (ordersByStatus.get(order.status) ?? 0) + 1);
      if (order.status === 'cancelled') continue;
      gmvCents += order.totalCents;
      for (const item of order.items) {
        totalCommissionCents += item.commissionCents;
        const sku = store.skus.get(item.skuId);
        const prod = sku ? store.products.get(sku.productId) : undefined;
        const cat = prod?.category ?? 'Other';
        revenueByCategory.set(cat, (revenueByCategory.get(cat) ?? 0) + item.lineTotalCents);
      }
    }

    const sellers = Array.from(store.sellers.values());
    const lowStockSkus = Array.from(store.inventoryBalances.values()).filter(
      (b) => b.onHand - b.reserved <= 5
    ).length;

    res.json({
      success: true,
      requestId: req.requestId,
      data: {
        gmvCents,
        totalCommissionCents,
        totalOrders: store.orders.size,
        totalProducts: store.products.size,
        totalUsers: store.users.size,
        approvedSellers: sellers.filter((s) => s.status === 'approved').length,
        pendingSellers: sellers.filter((s) => s.status === 'pending').length,
        openTickets: Array.from(store.supportTickets.values()).filter((t) => t.status !== 'resolved').length,
        lowStockSkus,
        ordersByStatus: Array.from(ordersByStatus.entries()).map(([status, count]) => ({ status, count })),
        revenueByCategory: Array.from(revenueByCategory.entries()).map(([category, revenueCents]) => ({
          category,
          revenueCents,
        })),
      },
    });
  }
);

analyticsSupportRouter.get('/support/tickets', authenticate, (req, res) => {
  let tickets = Array.from(store.supportTickets.values());
  if (req.user!.role !== 'support_agent' && req.user!.role !== 'admin') {
    tickets = tickets.filter((t) => t.userId === req.user!.sub);
  }
  res.json({
    success: true,
    requestId: req.requestId,
    data: tickets.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
  });
});

analyticsSupportRouter.post('/support/tickets', authenticate, async (req, res, next) => {
  try {
    const body = z
      .object({
        orderId: z.string().optional(),
        subject: z.string().min(4).max(160),
        category: z.enum(['delivery', 'billing', 'warranty', 'seller_dispute', 'account']).default('delivery'),
        priority: z.enum(['low', 'medium', 'high']).default('medium'),
        message: z.string().min(8).max(2000),
      })
      .parse(req.body);

    const ticket = await runDurableTx(() => {
      const id = `tkt-${crypto.randomUUID().slice(0, 8)}`;
      const nowIso = new Date().toISOString();
      const created = {
        id,
        userId: req.user!.sub,
        userEmail: req.user!.email,
        orderId: body.orderId,
        subject: body.subject,
        category: body.category,
        priority: body.priority,
        status: 'open' as const,
        message: body.message,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      store.supportTickets.set(id, created);
      store.recordAudit({
        correlationId: req.requestId,
        actorId: req.user!.sub,
        actorRole: req.user!.role,
        action: 'support.ticket_created',
        resourceType: 'support_ticket',
        resourceId: id,
        details: { category: body.category, priority: body.priority },
      });
      return created;
    });

    res.status(201).json({ success: true, requestId: req.requestId, data: ticket });
  } catch (err) {
    next(err);
  }
});

analyticsSupportRouter.post(
  '/support/tickets/:id/resolve',
  authenticate,
  requireRole('support_agent', 'admin'),
  async (req, res, next) => {
    try {
      const body = z
        .object({
          status: z.enum(['in_progress', 'resolved']).default('resolved'),
          resolutionNote: z.string().min(3).max(1000),
        })
        .parse(req.body);

      const ticket = await runDurableTx(() => {
        const existing = store.supportTickets.get(String(req.params.id));
        if (!existing) throw new AppError(404, 'TICKET_NOT_FOUND', 'Support ticket not found.');
        existing.status = body.status;
        existing.resolutionNote = body.resolutionNote;
        existing.assignedTo = req.user!.sub;
        existing.updatedAt = new Date().toISOString();

        store.recordAudit({
          correlationId: req.requestId,
          actorId: req.user!.sub,
          actorRole: req.user!.role,
          action: 'support.ticket_updated',
          resourceType: 'support_ticket',
          resourceId: existing.id,
          details: { status: body.status },
        });
        return existing;
      });

      res.json({ success: true, requestId: req.requestId, data: ticket });
    } catch (err) {
      next(err);
    }
  }
);
