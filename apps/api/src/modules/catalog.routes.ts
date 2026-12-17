import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { createProductSchema, reviewSchema } from '@marketsphere/shared';
import { runDurableTx } from '../db/pgTransactions.js';
import { store } from '../db/store.js';
import {
  calculatePricingViaFastApi,
  fetchRecommendationsFromFastApi,
} from '../integrations/fastApiClient.js';
import { objectStorageSandbox } from '../integrations/thirdPartySandboxes.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { AppError } from '../utils/errors.js';

export const catalogRouter = Router();

function getAvailableStockForSku(skuId: string): number {
  let available = 0;
  for (const bal of store.inventoryBalances.values()) {
    if (bal.skuId === skuId) {
      available += Math.max(0, bal.onHand - bal.reserved);
    }
  }
  return available;
}

catalogRouter.get('/products', (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
  const category = typeof req.query.category === 'string' ? req.query.category.trim().toLowerCase() : '';
  const brand = typeof req.query.brand === 'string' ? req.query.brand.trim().toLowerCase() : '';
  const sellerId = typeof req.query.sellerId === 'string' ? req.query.sellerId : '';
  const inStockOnly = req.query.inStock === 'true';
  const sort = typeof req.query.sort === 'string' ? req.query.sort : 'featured';
  const minPrice = req.query.minPrice ? Number(req.query.minPrice) : 0;
  const maxPrice = req.query.maxPrice ? Number(req.query.maxPrice) : Number.MAX_SAFE_INTEGER;
  const page = Math.max(1, Number(req.query.page ?? 1));
  const limit = Math.min(50, Math.max(1, Number(req.query.limit ?? 36)));

  let items = Array.from(store.products.values()).filter((p) => p.isPublished);
  if (q) {
    items = items.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
    );
  }
  if (category) {
    items = items.filter((p) => p.category.toLowerCase() === category);
  }
  if (brand) {
    items = items.filter((p) => p.brand.toLowerCase() === brand);
  }
  if (sellerId) {
    items = items.filter((p) => p.sellerId === sellerId);
  }

  const enriched = items
    .map((product) => {
      const skus = Array.from(store.skus.values())
        .filter((s) => s.productId === product.id && s.isActive)
        .map((s) => ({
          ...s,
          availableStock: getAvailableStockForSku(s.id),
        }));
      const minSkuPrice = skus.length ? Math.min(...skus.map((s) => s.priceCents)) : 0;
      const totalStock = skus.reduce((acc, s) => acc + s.availableStock, 0);
      const seller = store.sellers.get(product.sellerId);
      const reviews = Array.from(store.reviews.values()).filter((r) => r.productId === product.id);
      const avgRating = reviews.length
        ? Number((reviews.reduce((a, r) => a + r.rating, 0) / reviews.length).toFixed(2))
        : null;

      return {
        ...product,
        sellerName: seller?.storeName ?? 'Unknown Seller',
        minPriceCents: minSkuPrice,
        totalStock,
        avgRating,
        reviewCount: reviews.length,
        skus,
      };
    })
    .filter((item) => item.minPriceCents >= minPrice && item.minPriceCents <= maxPrice)
    .filter((item) => (!inStockOnly ? true : item.totalStock > 0));

  if (sort === 'price_asc') {
    enriched.sort((a, b) => a.minPriceCents - b.minPriceCents);
  } else if (sort === 'price_desc') {
    enriched.sort((a, b) => b.minPriceCents - a.minPriceCents);
  } else if (sort === 'rating') {
    enriched.sort((a, b) => (b.avgRating ?? 0) - (a.avgRating ?? 0) || b.reviewCount - a.reviewCount);
  } else if (sort === 'newest') {
    enriched.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  const total = enriched.length;
  const start = (page - 1) * limit;
  const paged = enriched.slice(start, start + limit);

  res.json({
    success: true,
    requestId: req.requestId,
    data: paged,
    meta: { page, limit, total },
  });
});

catalogRouter.get('/recommendations', async (req, res) => {
  const categoryHint = typeof req.query.category === 'string' && req.query.category.trim() ? req.query.category.trim() : undefined;
  const viewedParam = typeof req.query.viewed === 'string' ? req.query.viewed.split(',').map((s) => s.trim()).filter(Boolean) : [];
  const limit = Math.min(6, Math.max(1, Number(req.query.limit ?? 3)));

  const fastApiResp = await fetchRecommendationsFromFastApi({
    viewedOrPurchased: viewedParam,
    categoryHint,
    limit,
  });

  if (fastApiResp && fastApiResp.recommendations.length > 0) {
    const items = fastApiResp.recommendations
      .map((rec) => {
        const product = store.products.get(rec.product_id);
        if (!product || !product.isPublished) return null;
        const skus = Array.from(store.skus.values())
          .filter((s) => s.productId === product.id && s.isActive)
          .map((s) => ({ ...s, availableStock: getAvailableStockForSku(s.id) }));
        const seller = store.sellers.get(product.sellerId);
        return {
          productId: product.id,
          title: product.title,
          category: product.category,
          brand: product.brand,
          sellerName: seller?.storeName ?? 'Unknown Seller',
          minPriceCents: skus.length ? Math.min(...skus.map((s) => s.priceCents)) : 0,
          score: rec.score,
          explanation: rec.explanation,
          skus,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    return res.json({
      success: true,
      requestId: req.requestId,
      data: {
        strategy: fastApiResp.strategy,
        source: fastApiResp.source,
        items,
      },
    });
  }

  // Deterministic local fallback if FastAPI is unreachable
  const fallbackItems = Array.from(store.products.values())
    .filter((p) => p.isPublished && (!categoryHint || p.category.toLowerCase() === categoryHint.toLowerCase()))
    .slice(0, limit)
    .map((product) => {
      const skus = Array.from(store.skus.values())
        .filter((s) => s.productId === product.id && s.isActive)
        .map((s) => ({ ...s, availableStock: getAvailableStockForSku(s.id) }));
      const seller = store.sellers.get(product.sellerId);
      return {
        productId: product.id,
        title: product.title,
        category: product.category,
        brand: product.brand,
        sellerName: seller?.storeName ?? 'Unknown Seller',
        minPriceCents: skus.length ? Math.min(...skus.map((s) => s.priceCents)) : 0,
        score: 80,
        explanation: 'Popular in MarketSphere catalog (local fallback)',
        skus,
      };
    });

  return res.json({
    success: true,
    requestId: req.requestId,
    data: {
      strategy: 'local_catalog_fallback',
      source: 'fallback',
      items: fallbackItems,
    },
  });
});

catalogRouter.post('/pricing/preview', authenticate, async (req, res, next) => {
  try {
    const body = z
      .object({
        skuId: z.string().min(1),
        quantity: z.number().int().min(1).max(500),
        discountCode: z.string().max(40).optional(),
        taxRateBps: z.number().int().min(0).max(3000).default(800),
      })
      .parse(req.body);

    const sku = store.skus.get(body.skuId);
    if (!sku) throw new AppError(404, 'SKU_NOT_FOUND', 'SKU not found.');
    const seller = store.sellers.get(sku.sellerId);
    const discount = body.discountCode ? store.discounts.get(body.discountCode.trim().toUpperCase()) : undefined;

    const result = await calculatePricingViaFastApi({
      items: [
        {
          sku_code: sku.skuCode,
          seller_id: sku.sellerId,
          unit_price_cents: sku.priceCents,
          quantity: body.quantity,
          commission_bps: seller?.commissionBps ?? 1200,
        },
      ],
      promotion:
        discount && discount.isActive
          ? {
              code: discount.code,
              discount_type: discount.discountType,
              value: discount.value,
              min_subtotal_cents: discount.minSubtotalCents,
            }
          : null,
      tax_rate_bps: body.taxRateBps,
    });

    res.json({ success: true, requestId: req.requestId, data: result });
  } catch (err) {
    next(err);
  }
});

catalogRouter.get('/products/:id', (req, res, next) => {
  const product = store.products.get(req.params.id);
  if (!product) {
    return next(new AppError(404, 'PRODUCT_NOT_FOUND', 'Product not found.'));
  }

  const skus = Array.from(store.skus.values())
    .filter((s) => s.productId === product.id)
    .map((s) => ({
      ...s,
      availableStock: getAvailableStockForSku(s.id),
    }));
  const seller = store.sellers.get(product.sellerId);
  const reviews = Array.from(store.reviews.values()).filter((r) => r.productId === product.id);

  res.json({
    success: true,
    requestId: req.requestId,
    data: {
      ...product,
      sellerName: seller?.storeName ?? 'Unknown Seller',
      skus,
      reviews,
    },
  });
});

catalogRouter.post('/products', authenticate, requireRole('seller', 'admin'), async (req, res, next) => {
  try {
    const body = createProductSchema.parse(req.body);
    const data = await runDurableTx(() => {
      const seller = Array.from(store.sellers.values()).find((s) => s.ownerUserId === req.user!.sub);
      if (!seller && req.user!.role !== 'admin') {
        throw new AppError(403, 'SELLER_PROFILE_REQUIRED', 'Complete seller onboarding first.');
      }
      const targetSeller = seller ?? Array.from(store.sellers.values())[0];
      if (!targetSeller || targetSeller.status !== 'approved') {
        throw new AppError(403, 'SELLER_NOT_APPROVED', 'Only approved sellers can publish products.');
      }

      const slugConflict = Array.from(store.products.values()).some((p) => p.slug === body.slug);
      if (slugConflict) {
        throw new AppError(409, 'SLUG_EXISTS', 'A product with this slug already exists.');
      }

      for (const v of body.variants) {
        const wh = store.warehouses.get(v.warehouseId);
        if (!wh || (req.user!.role === 'seller' && wh.sellerId !== targetSeller.id)) {
          throw new AppError(403, 'INVALID_WAREHOUSE', `Warehouse '${v.warehouseId}' is not owned by your seller account.`);
        }
        const skuConflict = Array.from(store.skus.values()).some((s) => s.skuCode === v.sku);
        if (skuConflict) {
          throw new AppError(409, 'SKU_EXISTS', `SKU '${v.sku}' already exists.`);
        }
      }

      const now = new Date().toISOString();
      const productId = `prd-${crypto.randomUUID().slice(0, 8)}`;
      const product = {
        id: productId,
        sellerId: targetSeller.id,
        title: body.title,
        slug: body.slug,
        description: body.description,
        category: body.category,
        brand: body.brand,
        attributes: body.attributes,
        isPublished: true,
        createdAt: now,
      };
      store.products.set(productId, product);

      const createdSkus = body.variants.map((v) => {
        const skuId = `sku-${crypto.randomUUID().slice(0, 8)}`;
        const sku = {
          id: skuId,
          productId,
          sellerId: targetSeller.id,
          skuCode: v.sku,
          title: v.title,
          priceCents: v.priceCents,
          currency: v.currency,
          isActive: true,
        };
        store.skus.set(skuId, sku);

        const balId = `${skuId}:${v.warehouseId}`;
        store.inventoryBalances.set(balId, {
          id: balId,
          skuId,
          warehouseId: v.warehouseId,
          onHand: v.initialStock,
          reserved: 0,
          version: 1,
          updatedAt: now,
        });

        if (v.initialStock > 0) {
          store.stockLedger.push({
            id: crypto.randomUUID(),
            skuId,
            warehouseId: v.warehouseId,
            delta: v.initialStock,
            movementType: 'restock',
            referenceType: 'product_create',
            referenceId: productId,
            idempotencyKey: `init:${skuId}`,
            createdAt: now,
          });
        }
        return sku;
      });

      // Index new product into AI knowledge store for grounded retrieval
      store.upsertKnowledgeChunk({
        sourceType: 'product',
        sourceId: product.id,
        tenantId: 'global',
        accessScope: 'public',
        allowedRoles: ['customer', 'seller', 'warehouse_operator', 'support_agent', 'admin'],
        content: `Product ${product.title} by ${product.brand} (${product.category}): ${product.description}`,
        metadata: { productId: product.id, category: product.category, brand: product.brand },
        isRevoked: false,
      });

      return { ...product, skus: createdSkus };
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

catalogRouter.post('/products/:id/reviews', authenticate, requireRole('customer', 'admin'), async (req, res, next) => {
  try {
    const body = reviewSchema.parse({ ...req.body, productId: req.params.id });
    const review = await runDurableTx(() => {
      const product = store.products.get(String(req.params.id));
      if (!product) {
        throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Product not found.');
      }
      const reviewId = `${product.id}:${req.user!.sub}`;
      const created = {
        id: reviewId,
        productId: product.id,
        customerId: req.user!.sub,
        rating: body.rating,
        title: body.title,
        comment: body.comment,
        createdAt: new Date().toISOString(),
      };
      store.reviews.set(reviewId, created);
      return created;
    });
    res.status(201).json({ success: true, requestId: req.requestId, data: review });
  } catch (err) {
    next(err);
  }
});

catalogRouter.post('/uploads/product-image', authenticate, requireRole('seller', 'admin'), (req, res, next) => {
  try {
    const seller = Array.from(store.sellers.values()).find((s) => s.ownerUserId === req.user!.sub);
    const sellerId = seller?.id ?? 'admin-upload';
    const asset = objectStorageSandbox.uploadProductImage({
      sellerId,
      filename: String(req.body?.filename ?? ''),
      contentType: String(req.body?.contentType ?? ''),
      sizeBytes: Number(req.body?.sizeBytes ?? 0),
    });
    res.status(201).json({ success: true, requestId: req.requestId, data: asset });
  } catch (err) {
    next(err);
  }
});
