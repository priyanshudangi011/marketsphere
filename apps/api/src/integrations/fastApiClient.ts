import { config } from '../config/env.js';

export interface FastApiRecommendationItem {
  product_id: string;
  title: string;
  category: string;
  score: number;
  explanation: string;
}

export interface FastApiRecommendationsResult {
  strategy: string;
  source: 'fastapi' | 'fallback';
  recommendations: FastApiRecommendationItem[];
}

export interface PricingPreviewInput {
  items: Array<{
    sku_code: string;
    seller_id: string;
    unit_price_cents: number;
    quantity: number;
    commission_bps: number;
  }>;
  promotion?: {
    code: string;
    discount_type: 'percentage' | 'fixed_cents';
    value: number;
    min_subtotal_cents: number;
  } | null;
  tax_rate_bps?: number;
}

export interface PricingPreviewResult {
  source: 'fastapi' | 'fallback';
  subtotal_cents: number;
  discount_cents: number;
  tax_cents: number;
  shipping_cents: number;
  total_cents: number;
  seller_breakdowns: Array<{
    seller_id: string;
    gross_cents: number;
    commission_cents: number;
    net_seller_cents: number;
  }>;
}

export async function checkFastApiHealth(): Promise<'ok' | 'degraded'> {
  try {
    const res = await fetch(`${config.fastApiUrl}/health`, {
      signal: AbortSignal.timeout(1500),
    });
    return res.ok ? 'ok' : 'degraded';
  } catch {
    return 'degraded';
  }
}

export async function fetchRecommendationsFromFastApi(params: {
  userId?: string;
  viewedOrPurchased: string[];
  categoryHint?: string;
  limit?: number;
}): Promise<FastApiRecommendationsResult | null> {
  try {
    const res = await fetch(`${config.fastApiUrl}/recommendations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        user_id: params.userId ?? null,
        viewed_or_purchased: params.viewedOrPurchased,
        category_hint: params.categoryHint ?? null,
        limit: params.limit ?? 3,
      }),
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      strategy: string;
      recommendations: FastApiRecommendationItem[];
    };
    return {
      strategy: data.strategy,
      source: 'fastapi',
      recommendations: data.recommendations,
    };
  } catch {
    return null;
  }
}

export async function calculatePricingViaFastApi(
  input: PricingPreviewInput
): Promise<PricingPreviewResult> {
  try {
    const res = await fetch(`${config.fastApiUrl}/pricing/calculate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
      signal: AbortSignal.timeout(2500),
    });
    if (res.ok) {
      const payload = (await res.json()) as Omit<PricingPreviewResult, 'source'>;
      return { ...payload, source: 'fastapi' };
    }
  } catch {
    // Graceful deterministic fallback below
  }

  const subtotal = input.items.reduce((acc, i) => acc + i.unit_price_cents * i.quantity, 0);
  let discount = 0;
  if (input.promotion && subtotal >= input.promotion.min_subtotal_cents) {
    discount =
      input.promotion.discount_type === 'percentage'
        ? Math.round((subtotal * input.promotion.value) / 100)
        : Math.min(subtotal, input.promotion.value);
  }
  const taxable = Math.max(0, subtotal - discount);
  const taxRate = input.tax_rate_bps ?? 800;
  const tax = Math.round((taxable * taxRate) / 10000);
  const shipping = taxable >= 20000 ? 0 : 995;

  const bySeller = new Map<string, { gross: number; comm: number }>();
  for (const item of input.items) {
    const gross = item.unit_price_cents * item.quantity;
    const comm = Math.round((gross * item.commission_bps) / 10000);
    const prev = bySeller.get(item.seller_id) ?? { gross: 0, comm: 0 };
    bySeller.set(item.seller_id, { gross: prev.gross + gross, comm: prev.comm + comm });
  }

  return {
    source: 'fallback',
    subtotal_cents: subtotal,
    discount_cents: discount,
    tax_cents: tax,
    shipping_cents: shipping,
    total_cents: taxable + tax + shipping,
    seller_breakdowns: Array.from(bySeller.entries()).map(([seller_id, v]) => ({
      seller_id,
      gross_cents: v.gross,
      commission_cents: v.comm,
      net_seller_cents: v.gross - v.comm,
    })),
  };
}
