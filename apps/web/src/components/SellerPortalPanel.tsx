'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Calculator, Package, PlusCircle, RefreshCw } from 'lucide-react';
import { useAuth } from '@/components/Providers';
import { apiRequest } from '@/lib/apiClient';

interface InventoryBalanceDto {
  id: string;
  skuId: string;
  warehouseId: string;
  onHand: number;
  reserved: number;
  available: number;
  skuCode?: string;
  productTitle?: string;
  sellerId?: string;
}

interface SettlementSummaryDto {
  sellerId: string;
  storeName: string;
  commissionBps: number;
  grossSalesCents: number;
  commissionCents: number;
  refundsCents: number;
  netPayoutCents: number;
}

interface WarehouseDto {
  id: string;
  code: string;
  name: string;
}

interface SellerDto {
  id: string;
  storeName: string;
  status: string;
  commissionBps: number;
}

interface PricingPreviewDto {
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

export function SellerPortalPanel({ onNotify }: { onNotify: (msg: string) => void }) {
  const { token, user } = useAuth();
  const queryClient = useQueryClient();

  const [prodTitle, setProdTitle] = useState('');
  const [prodSlug, setProdSlug] = useState('');
  const [prodDesc, setProdDesc] = useState('');
  const [prodCategory, setProdCategory] = useState('Electronics');
  const [prodBrand, setProdBrand] = useState('');
  const [skuCode, setSkuCode] = useState('');
  const [skuTitle, setSkuTitle] = useState('Standard Edition');
  const [priceDollars, setPriceDollars] = useState('99');
  const [initialStock, setInitialStock] = useState('15');
  const [warehouseId, setWarehouseId] = useState('');

  const [calcSkuId, setCalcSkuId] = useState('');
  const [calcQty, setCalcQty] = useState(2);
  const [calcCode, setCalcCode] = useState('WELCOME10');
  const [pricingResult, setPricingResult] = useState<PricingPreviewDto | null>(null);

  const [storeName, setStoreName] = useState('');
  const [legalName, setLegalName] = useState('');
  const [taxId, setTaxId] = useState('');
  const [supportEmail, setSupportEmail] = useState('');

  const isSellerOrAdmin = Boolean(token && (user?.role === 'seller' || user?.role === 'admin'));
  const canAccessInventory = Boolean(
    token && (user?.role === 'seller' || user?.role === 'warehouse_operator' || user?.role === 'admin')
  );
  const canExpireReservations = Boolean(
    token && (user?.role === 'warehouse_operator' || user?.role === 'admin')
  );

  const sellerProfileQuery = useQuery({
    queryKey: ['seller-me', user?.id],
    enabled: Boolean(token && user?.role === 'seller'),
    queryFn: () => apiRequest<SellerDto>('/sellers/me', { token }),
  });

  const activeSellerId = user?.sellerId ?? sellerProfileQuery.data?.data?.id ?? (user?.role === 'admin' ? 'sel-apex-1' : undefined);

  const settlementsQuery = useQuery({
    queryKey: ['seller-settlements', activeSellerId],
    enabled: Boolean(isSellerOrAdmin && activeSellerId),
    queryFn: () => apiRequest<SettlementSummaryDto>(`/sellers/${activeSellerId}/settlements`, { token }),
  });

  const inventoryQuery = useQuery({
    queryKey: ['seller-inventory', user?.id],
    enabled: canAccessInventory,
    queryFn: () => apiRequest<InventoryBalanceDto[]>('/inventory', { token }),
  });

  const warehousesQuery = useQuery({
    queryKey: ['seller-warehouses', user?.id],
    enabled: canAccessInventory,
    queryFn: () => apiRequest<WarehouseDto[]>('/warehouses', { token }),
  });

  const expireReservationsMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ releasedCount: number }>('/inventory/expire-reservations', {
        method: 'POST',
        token,
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['seller-inventory'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      onNotify(`Released ${res.data?.releasedCount ?? 0} expired stock reservations.`);
    },
    onError: (err: Error) => onNotify(err.message),
  });

  const restockMutation = useMutation({
    mutationFn: (bal: InventoryBalanceDto) =>
      apiRequest('/inventory/restock', {
        method: 'POST',
        token,
        body: JSON.stringify({
          skuId: bal.skuId,
          warehouseId: bal.warehouseId,
          quantity: 10,
          idempotencyKey: `ui-restock-${bal.skuId}-${Date.now()}`,
        }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['seller-inventory'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      onNotify('Restocked +10 units atomically with stock ledger entry.');
    },
    onError: (err: Error) => onNotify(err.message),
  });

  const createProductMutation = useMutation({
    mutationFn: () => {
      const targetWh = warehouseId || warehousesQuery.data?.data?.[0]?.id || 'wh-east-1';
      return apiRequest('/products', {
        method: 'POST',
        token,
        body: JSON.stringify({
          title: prodTitle,
          slug: prodSlug,
          description: prodDesc,
          category: prodCategory,
          brand: prodBrand,
          attributes: { sellerCreated: true },
          variants: [
            {
              sku: skuCode,
              title: skuTitle,
              priceCents: Math.max(100, Math.round(Number(priceDollars) * 100)),
              currency: 'USD',
              initialStock: Math.max(0, Number(initialStock)),
              warehouseId: targetWh,
            },
          ],
        }),
      });
    },
    onSuccess: () => {
      setProdTitle('');
      setProdSlug('');
      setProdDesc('');
      setProdBrand('');
      setSkuCode('');
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['seller-inventory'] });
      onNotify('Product & SKU published and indexed into AI knowledge store.');
    },
    onError: (err: Error) => onNotify(err.message),
  });

  const onboardMutation = useMutation({
    mutationFn: () =>
      apiRequest('/sellers/onboard', {
        method: 'POST',
        token,
        body: JSON.stringify({ storeName, legalName, taxId, supportEmail }),
      }),
    onSuccess: () => {
      onNotify('Seller onboarding submitted (status: pending admin approval).');
      setStoreName('');
      setLegalName('');
      setTaxId('');
      setSupportEmail('');
    },
    onError: (err: Error) => onNotify(err.message),
  });

  const pricingMutation = useMutation({
    mutationFn: () => {
      const targetSku = calcSkuId || inventoryQuery.data?.data?.[0]?.skuId || 'sku-keyb-blk';
      return apiRequest<PricingPreviewDto>('/pricing/preview', {
        method: 'POST',
        token,
        body: JSON.stringify({
          skuId: targetSku,
          quantity: calcQty,
          discountCode: calcCode || undefined,
        }),
      });
    },
    onSuccess: (res) => {
      if (res.data) setPricingResult(res.data);
    },
    onError: (err: Error) => onNotify(err.message),
  });

  if (!token) {
    return (
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center gap-2">
          <Package className="h-5 w-5 text-brand-600" />
          <h2 className="text-base font-semibold">Seller Catalog, Inventory & Settlements</h2>
        </div>
        <p className="mt-2 text-sm text-slate-600">
          Select <strong>Seller (Apex Gear)</strong> from the Demo Sign In selector above to manage SKUs, restock inventory, calculate FastAPI commissions, and view net settlements.
        </p>
      </section>
    );
  }

  if (user?.role === 'customer') {
    return (
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-base font-semibold text-slate-900">Apply for Seller Onboarding</h2>
        <p className="mt-1 text-xs text-slate-600">
          Signed in as Customer. Submit a seller application or switch to <strong>Seller (Apex Gear)</strong> above.
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onboardMutation.mutate();
          }}
          className="mt-4 grid max-w-xl grid-cols-1 gap-3 sm:grid-cols-2"
        >
          <input required value={storeName} onChange={(e) => setStoreName(e.target.value)} placeholder="Store Name" className="rounded border border-slate-300 px-3 py-2 text-sm" />
          <input required value={legalName} onChange={(e) => setLegalName(e.target.value)} placeholder="Legal Entity Name" className="rounded border border-slate-300 px-3 py-2 text-sm" />
          <input required value={taxId} onChange={(e) => setTaxId(e.target.value)} placeholder="Tax ID (e.g. US-99-1234)" className="rounded border border-slate-300 px-3 py-2 text-sm" />
          <input required type="email" value={supportEmail} onChange={(e) => setSupportEmail(e.target.value)} placeholder="Support Email" className="rounded border border-slate-300 px-3 py-2 text-sm" />
          <button type="submit" disabled={onboardMutation.isPending} className="rounded bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 sm:col-span-2">
            {onboardMutation.isPending ? 'Submitting...' : 'Submit Seller Application'}
          </button>
        </form>
      </section>
    );
  }

  if (user?.role === 'support_agent') {
    return (
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-base font-semibold text-slate-900">Support Role Scope</h2>
        <p className="mt-2 text-sm text-slate-600">
          Support agents manage customer returns, refunds, and AI observability from the <strong>Admin</strong> tab and fulfill/inspect orders from the <strong>Orders</strong> tab.
        </p>
      </section>
    );
  }

  const settlement = settlementsQuery.data?.data;
  const balances = inventoryQuery.data?.data ?? [];

  return (
    <div className="space-y-6">
      {settlement && (
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Package className="h-5 w-5 text-brand-600" />
              <h2 className="text-base font-semibold text-slate-900">
                {settlement.storeName} — Settlement Summary
              </h2>
            </div>
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700">
              Commission Rate: {(settlement.commissionBps / 100).toFixed(2)}% ({settlement.commissionBps} bps)
            </span>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-lg bg-slate-50 p-3">
              <p className="text-xs text-slate-500">Gross Sales</p>
              <p className="mt-1 text-lg font-bold text-slate-900">${(settlement.grossSalesCents / 100).toFixed(2)}</p>
            </div>
            <div className="rounded-lg bg-slate-50 p-3">
              <p className="text-xs text-slate-500">Marketplace Commission</p>
              <p className="mt-1 text-lg font-bold text-amber-700">-${(settlement.commissionCents / 100).toFixed(2)}</p>
            </div>
            <div className="rounded-lg bg-slate-50 p-3">
              <p className="text-xs text-slate-500">Refunds</p>
              <p className="mt-1 text-lg font-bold text-rose-700">-${(settlement.refundsCents / 100).toFixed(2)}</p>
            </div>
            <div className="rounded-lg bg-emerald-50 p-3">
              <p className="text-xs text-emerald-700">Net Payout</p>
              <p className="mt-1 text-lg font-bold text-emerald-900">${(settlement.netPayoutCents / 100).toFixed(2)}</p>
            </div>
          </div>
        </section>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900">
              {user?.role === 'warehouse_operator' ? 'Warehouse Inventory & Reservation Operations' : 'SKU Inventory Balances'}
            </h3>
            {canExpireReservations && (
              <button
                type="button"
                disabled={expireReservationsMutation.isPending}
                onClick={() => expireReservationsMutation.mutate()}
                className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Expire Stale Reservations
              </button>
            )}
          </div>
          <div className="mt-3 space-y-2">
            {balances.map((bal) => (
              <div key={bal.id} className="flex items-center justify-between rounded-lg border border-slate-200 p-3 text-xs">
                <div>
                  <p className="font-semibold text-slate-900">
                    {bal.productTitle} <span className="font-mono text-slate-500">({bal.skuCode})</span>
                  </p>
                  <p className="mt-0.5 text-slate-600">
                    On Hand: <strong>{bal.onHand}</strong> • Reserved: <strong>{bal.reserved}</strong> • Available:{' '}
                    <strong className="text-emerald-700">{bal.available}</strong>
                  </p>
                </div>
                <button
                  type="button"
                  disabled={restockMutation.isPending}
                  onClick={() => restockMutation.mutate(bal)}
                  className="inline-flex items-center gap-1 rounded bg-slate-900 px-2.5 py-1.5 font-medium text-white hover:bg-slate-800 disabled:bg-slate-400"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Restock +10
                </button>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2">
            <Calculator className="h-4 w-4 text-brand-600" />
            <h3 className="text-sm font-semibold text-slate-900">FastAPI Pricing & Commission Calculator</h3>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
            <select
              aria-label="Select SKU for pricing preview"
              value={calcSkuId || balances[0]?.skuId || ''}
              onChange={(e) => setCalcSkuId(e.target.value)}
              className="rounded border border-slate-300 px-2.5 py-1.5 text-xs"
            >
              {balances.map((b) => (
                <option key={b.skuId} value={b.skuId}>
                  {b.skuCode}
                </option>
              ))}
            </select>
            <input
              type="number"
              min={1}
              max={100}
              value={calcQty}
              onChange={(e) => setCalcQty(Number(e.target.value))}
              className="rounded border border-slate-300 px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              value={calcCode}
              onChange={(e) => setCalcCode(e.target.value)}
              placeholder="Promo code"
              className="rounded border border-slate-300 px-2.5 py-1.5 text-xs"
            />
          </div>
          <button
            type="button"
            onClick={() => pricingMutation.mutate()}
            disabled={pricingMutation.isPending}
            className="mt-3 rounded bg-brand-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-700"
          >
            {pricingMutation.isPending ? 'Calculating...' : 'Calculate via FastAPI'}
          </button>

          {pricingResult && (
            <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs space-y-1">
              <p className="font-semibold text-slate-800">
                Engine Source: <span className="uppercase text-brand-700">{pricingResult.source}</span>
              </p>
              <p>Subtotal: ${(pricingResult.subtotal_cents / 100).toFixed(2)} • Discount: -${(pricingResult.discount_cents / 100).toFixed(2)}</p>
              <p>Tax: ${(pricingResult.tax_cents / 100).toFixed(2)} • Shipping: ${(pricingResult.shipping_cents / 100).toFixed(2)}</p>
              <p className="font-bold text-slate-900">Buyer Total: ${(pricingResult.total_cents / 100).toFixed(2)}</p>
              {pricingResult.seller_breakdowns[0] && (
                <p className="text-emerald-800">
                  Net Seller Payout: ${(pricingResult.seller_breakdowns[0].net_seller_cents / 100).toFixed(2)} (Commission: $
                  {(pricingResult.seller_breakdowns[0].commission_cents / 100).toFixed(2)})
                </p>
              )}
            </div>
          )}
        </section>
      </div>

      {isSellerOrAdmin && (
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2">
            <PlusCircle className="h-4 w-4 text-brand-600" />
            <h3 className="text-sm font-semibold text-slate-900">Publish New Product & SKU</h3>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createProductMutation.mutate();
            }}
            className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3"
          >
            <input required value={prodTitle} onChange={(e) => setProdTitle(e.target.value)} placeholder="Product Title" className="rounded border border-slate-300 px-3 py-1.5 text-xs" />
            <input required pattern="[a-z0-9-]+" value={prodSlug} onChange={(e) => setProdSlug(e.target.value)} placeholder="slug-lowercase-dashes" className="rounded border border-slate-300 px-3 py-1.5 text-xs" />
            <input required value={prodBrand} onChange={(e) => setProdBrand(e.target.value)} placeholder="Brand Name" className="rounded border border-slate-300 px-3 py-1.5 text-xs" />
            <select value={prodCategory} onChange={(e) => setProdCategory(e.target.value)} className="rounded border border-slate-300 px-3 py-1.5 text-xs">
              <option value="Electronics">Electronics</option>
              <option value="Audio">Audio</option>
              <option value="Accessories">Accessories</option>
            </select>
            <input required pattern="[A-Za-z0-9_-]+" value={skuCode} onChange={(e) => setSkuCode(e.target.value)} placeholder="SKU Code (e.g. APX-MOUSE-1)" className="rounded border border-slate-300 px-3 py-1.5 text-xs" />
            <input required value={skuTitle} onChange={(e) => setSkuTitle(e.target.value)} placeholder="Variant Name" className="rounded border border-slate-300 px-3 py-1.5 text-xs" />
            <input required type="number" min={1} value={priceDollars} onChange={(e) => setPriceDollars(e.target.value)} placeholder="Price USD" className="rounded border border-slate-300 px-3 py-1.5 text-xs" />
            <input required type="number" min={0} value={initialStock} onChange={(e) => setInitialStock(e.target.value)} placeholder="Initial Stock" className="rounded border border-slate-300 px-3 py-1.5 text-xs" />
            <select
              value={warehouseId || warehousesQuery.data?.data?.[0]?.id || ''}
              onChange={(e) => setWarehouseId(e.target.value)}
              className="rounded border border-slate-300 px-3 py-1.5 text-xs"
            >
              {(warehousesQuery.data?.data ?? []).map((wh) => (
                <option key={wh.id} value={wh.id}>
                  {wh.name} ({wh.code})
                </option>
              ))}
            </select>
            <textarea
              required
              minLength={10}
              value={prodDesc}
              onChange={(e) => setProdDesc(e.target.value)}
              placeholder="Product description (min 10 chars)..."
              className="rounded border border-slate-300 px-3 py-1.5 text-xs sm:col-span-3"
            />
            <button
              type="submit"
              disabled={createProductMutation.isPending}
              className="rounded bg-brand-600 px-4 py-2 text-xs font-medium text-white hover:bg-brand-700 sm:col-span-3"
            >
              {createProductMutation.isPending ? 'Publishing...' : 'Publish Product & Index for AI Search'}
            </button>
          </form>
        </section>
      )}
    </div>
  );
}
