'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bot, CheckCircle2, Minus, Plus, ShoppingCart, Sparkles, Star, Store, Trash2, Truck } from 'lucide-react';
import { AdminPortalPanel } from '@/components/AdminPortalPanel';
import { AiAssistantDrawer } from '@/components/AiAssistantDrawer';
import { ProductDetailModal } from '@/components/ProductDetailModal';
import { useAuth } from '@/components/Providers';
import { SellerPortalPanel } from '@/components/SellerPortalPanel';
import { apiRequest } from '@/lib/apiClient';

interface SkuDto {
  id: string;
  skuCode: string;
  title: string;
  priceCents: number;
  availableStock: number;
}

interface ProductDto {
  id: string;
  title: string;
  description: string;
  category: string;
  brand: string;
  sellerName: string;
  minPriceCents: number;
  avgRating?: number | null;
  reviewCount?: number;
  skus: SkuDto[];
}

interface RecommendationsDto {
  strategy: string;
  source: 'fastapi' | 'fallback';
  items: Array<{
    productId: string;
    title: string;
    category: string;
    sellerName: string;
    minPriceCents: number;
    explanation: string;
    skus: SkuDto[];
  }>;
}

interface CartDto {
  items: Array<{
    skuId: string;
    skuCode: string;
    productTitle: string;
    unitPriceCents: number;
    quantity: number;
    lineTotalCents: number;
  }>;
  subtotalCents: number;
}

interface OrderDto {
  id: string;
  status: string;
  totalCents: number;
  createdAt: string;
  items: Array<{ id: string; skuId: string; quantity: number; lineTotalCents: number }>;
}

const DEMO_ACCOUNTS = [
  { label: 'Customer (Alex)', email: 'buyer.alex@marketsphere.test' },
  { label: 'Seller (Apex Gear)', email: 'seller.apex@marketsphere.test' },
  { label: 'Warehouse Operator', email: 'warehouse@marketsphere.test' },
  { label: 'Support Agent', email: 'support@marketsphere.test' },
  { label: 'Admin', email: 'admin@marketsphere.test' },
];

export function MarketplaceWorkspace() {
  const { user, token, login, logout } = useAuth();
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<'storefront' | 'orders' | 'seller' | 'admin'>('storefront');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [discountCode, setDiscountCode] = useState('WELCOME10');
  const [aiOpen, setAiOpen] = useState(false);
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [pendingAgentRun, setPendingAgentRun] = useState<{
    id: string;
    summary: string;
  } | null>(null);

  const productsQuery = useQuery({
    queryKey: ['products', search, category],
    queryFn: () =>
      apiRequest<ProductDto[]>(
        `/products?q=${encodeURIComponent(search)}&category=${encodeURIComponent(category)}`
      ),
  });

  const recommendationsQuery = useQuery({
    queryKey: ['recommendations', category, selectedProductId],
    queryFn: () =>
      apiRequest<RecommendationsDto>(
        `/recommendations?category=${encodeURIComponent(category)}${selectedProductId ? `&viewed=${encodeURIComponent(selectedProductId)}` : ''}`
      ),
  });

  const cartQuery = useQuery({
    queryKey: ['cart', user?.id],
    enabled: Boolean(token),
    queryFn: () => apiRequest<CartDto>('/cart', { token }),
  });

  const ordersQuery = useQuery({
    queryKey: ['orders', user?.id],
    enabled: Boolean(token),
    queryFn: () => apiRequest<OrderDto[]>('/orders', { token }),
  });

  const addToCart = useMutation({
    mutationFn: (skuId: string) =>
      apiRequest('/cart/items', {
        method: 'POST',
        token,
        body: JSON.stringify({ skuId, quantity: 1 }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cart'] });
      setBanner('Item added to cart.');
    },
    onError: (err: Error) => setBanner(err.message),
  });

  const updateCartQty = useMutation({
    mutationFn: ({ skuId, quantity }: { skuId: string; quantity: number }) =>
      apiRequest(`/cart/items/${skuId}`, {
        method: 'PATCH',
        token,
        body: JSON.stringify({ quantity }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cart'] });
    },
    onError: (err: Error) => setBanner(err.message),
  });

  const captureOrderSandbox = useMutation({
    mutationFn: (orderId: string) =>
      apiRequest(`/orders/${orderId}/capture-sandbox`, { method: 'POST', token }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      setBanner('Sandbox payment captured and stock committed.');
    },
    onError: (err: Error) => setBanner(err.message),
  });

  const shipOrderMutation = useMutation({
    mutationFn: (orderId: string) =>
      apiRequest(`/orders/${orderId}/ship`, { method: 'POST', token, body: JSON.stringify({}) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      setBanner('Shipment label generated and order marked shipped.');
    },
    onError: (err: Error) => setBanner(err.message),
  });

  const transitionOrderMutation = useMutation({
    mutationFn: ({ orderId, status }: { orderId: string; status: string }) =>
      apiRequest(`/orders/${orderId}/transition`, {
        method: 'POST',
        token,
        body: JSON.stringify({ status }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      setBanner('Order status updated.');
    },
    onError: (err: Error) => setBanner(err.message),
  });

  const checkout = useMutation({
    mutationFn: () =>
      apiRequest<{ order: OrderDto }>('/checkout', {
        method: 'POST',
        token,
        body: JSON.stringify({
          idempotencyKey: `ui-${Date.now()}`,
          discountCode: discountCode || undefined,
          shippingAddress: {
            line1: '100 Commerce Way',
            city: 'Austin',
            state: 'TX',
            postalCode: '78701',
            country: 'US',
          },
        }),
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['cart'] });
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      setBanner(`Order ${res.data?.order.id} placed and inventory reserved.`);
    },
    onError: (err: Error) => setBanner(err.message),
  });

  async function startAgentReturn(orderId: string, orderItemId: string) {
    if (!token) return;
    const res = await apiRequest<{ id: string; proposedAction: { summary: string } }>(
      '/ai/agent/return-assistant',
      {
        method: 'POST',
        token,
        body: JSON.stringify({
          orderId,
          orderItemId,
          reason: 'Customer requested return via UI assistant',
          idempotencyKey: `agent-ui-${orderId}-${orderItemId}`,
        }),
      }
    );
    if (res.data) {
      setPendingAgentRun({ id: res.data.id, summary: res.data.proposedAction.summary });
    }
  }

  async function decideAgentReturn(approved: boolean) {
    if (!token || !pendingAgentRun) return;
    await apiRequest('/ai/agent/approve', {
      method: 'POST',
      token,
      body: JSON.stringify({ workflowRunId: pendingAgentRun.id, approved }),
    });
    setBanner(approved ? 'Agent return proposal approved & executed.' : 'Agent return proposal rejected.');
    setPendingAgentRun(null);
    queryClient.invalidateQueries({ queryKey: ['orders'] });
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3">
          <div className="flex items-center gap-2">
            <Store className="h-6 w-6 text-brand-600" />
            <span className="text-lg font-bold tracking-tight text-slate-900">MarketSphere</span>
            <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
              Multi-Vendor Sandbox
            </span>
          </div>

          <nav aria-label="Primary navigation" className="flex flex-wrap items-center gap-2">
            {(['storefront', 'orders', 'seller', 'admin'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTab(t)}
                className={`rounded-md px-3 py-1.5 text-sm font-medium capitalize ${
                  tab === t ? 'bg-brand-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {t}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setAiOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-md border border-brand-600 px-3 py-1.5 text-sm font-medium text-brand-700 hover:bg-brand-50"
            >
              <Bot className="h-4 w-4" /> AI Assistant
            </button>
          </nav>

          <div className="flex items-center gap-2">
            {user ? (
              <>
                <span className="text-xs text-slate-600">
                  <strong>{user.fullName}</strong> ({user.role})
                </span>
                <button
                  type="button"
                  onClick={logout}
                  className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                  Sign out
                </button>
              </>
            ) : (
              <select
                aria-label="Quick demo sign in"
                defaultValue=""
                onChange={(e) => {
                  if (e.target.value) login(e.target.value, 'MarketSphere123!');
                }}
                className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800"
              >
                <option value="" disabled>
                  Demo Sign In (Select Role)...
                </option>
                {DEMO_ACCOUNTS.map((acc) => (
                  <option key={acc.email} value={acc.email}>
                    {acc.label}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6">
        {banner && (
          <div className="mb-4 flex items-center justify-between rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm text-blue-900">
            <span>{banner}</span>
            <button type="button" onClick={() => setBanner(null)} className="text-xs underline">
              Dismiss
            </button>
          </div>
        )}

        {pendingAgentRun && (
          <div
            role="dialog"
            aria-label="Human approval required"
            className="mb-6 rounded-lg border border-amber-300 bg-amber-50 p-4 shadow-sm"
          >
            <h3 className="text-sm font-semibold text-amber-900">Human Approval Required (Agentic Workflow)</h3>
            <p className="mt-1 text-sm text-amber-800">{pendingAgentRun.summary}</p>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={() => decideAgentReturn(true)}
                className="rounded bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
              >
                Approve & Execute
              </button>
              <button
                type="button"
                onClick={() => decideAgentReturn(false)}
                className="rounded bg-rose-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-700"
              >
                Reject
              </button>
            </div>
          </div>
        )}

        {tab === 'storefront' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <section className="space-y-4 lg:col-span-2">
              <div className="flex flex-wrap gap-3">
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search keyboards, audio, backpacks..."
                  aria-label="Search marketplace catalog"
                  className="flex-1 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
                />
                <select
                  aria-label="Filter by category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="">All Categories</option>
                  <option value="Electronics">Electronics</option>
                  <option value="Audio">Audio</option>
                  <option value="Accessories">Accessories</option>
                </select>
              </div>

              {productsQuery.isLoading && <p className="text-sm text-slate-500">Loading catalog...</p>}
              {productsQuery.error && (
                <p className="rounded border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
                  Failed to load catalog: {(productsQuery.error as Error).message}
                </p>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {productsQuery.data?.data?.map((product) => (
                  <article key={product.id} className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                    <div>
                      <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>{product.category}</span>
                        <span>{product.sellerName}</span>
                      </div>
                      <div className="mt-1 flex items-start justify-between gap-2">
                        <h2 className="text-base font-semibold text-slate-900">{product.title}</h2>
                        {product.avgRating != null && (
                          <span className="inline-flex shrink-0 items-center gap-1 rounded bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-700">
                            <Star className="h-3 w-3 fill-amber-400 text-amber-500" />
                            {product.avgRating}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-slate-600">{product.description}</p>
                      <button
                        type="button"
                        onClick={() => setSelectedProductId(product.id)}
                        className="mt-2 text-xs font-medium text-brand-700 hover:underline"
                      >
                        View details & reviews ({product.reviewCount ?? 0})
                      </button>
                    </div>

                    <div className="mt-4 space-y-2 border-t border-slate-100 pt-3">
                      {product.skus.map((sku) => (
                        <div key={sku.id} className="flex items-center justify-between text-xs">
                          <div>
                            <p className="font-medium text-slate-800">{sku.title}</p>
                            <p className="text-slate-500">
                              ${(sku.priceCents / 100).toFixed(2)} • {sku.availableStock} in stock
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={!token || sku.availableStock === 0}
                            onClick={() => addToCart.mutate(sku.id)}
                            className="rounded bg-brand-600 px-2.5 py-1 font-medium text-white hover:bg-brand-700 disabled:bg-slate-300"
                          >
                            {sku.availableStock === 0 ? 'Sold out' : 'Add'}
                          </button>
                        </div>
                      ))}
                    </div>
                  </article>
                ))}
              </div>

              {Array.isArray(recommendationsQuery.data?.data?.items) &&
                recommendationsQuery.data.data.items.length > 0 && (
                  <div className="rounded-xl border border-brand-100 bg-white p-4 shadow-sm">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Sparkles className="h-4 w-4 text-brand-600" />
                        <h3 className="text-sm font-semibold text-slate-900">Recommended For You</h3>
                      </div>
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600">
                        {recommendationsQuery.data.data.strategy} ({recommendationsQuery.data.data.source})
                      </span>
                    </div>
                    <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                      {recommendationsQuery.data.data.items.map((rec) => (
                        <div key={rec.productId} className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                          <p className="font-semibold text-slate-900">{rec.title}</p>
                          <p className="mt-1 text-slate-600">{rec.explanation}</p>
                          <div className="mt-2 flex items-center justify-between">
                            <span className="font-semibold text-slate-800">
                              ${(rec.minPriceCents / 100).toFixed(2)}
                            </span>
                            <button
                              type="button"
                              onClick={() => setSelectedProductId(rec.productId)}
                              className="font-medium text-brand-700 hover:underline"
                            >
                              Inspect
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
            </section>

            <aside className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                <ShoppingCart className="h-5 w-5 text-brand-600" />
                <h2 className="text-base font-semibold text-slate-900">Cart & Checkout</h2>
              </div>

              {!token ? (
                <p className="mt-4 text-sm text-slate-500">Sign in using the role selector above to add items and test atomic checkout.</p>
              ) : (
                <div className="mt-4 space-y-3">
                  {cartQuery.data?.data?.items.length === 0 && (
                    <p className="text-sm text-slate-500">Your cart is empty.</p>
                  )}
                  {cartQuery.data?.data?.items.map((item) => (
                    <div key={item.skuId} className="flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium text-slate-800">{item.productTitle}</p>
                        <p className="text-slate-500">${(item.lineTotalCents / 100).toFixed(2)}</p>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          aria-label={`Decrease ${item.productTitle}`}
                          onClick={() => updateCartQty.mutate({ skuId: item.skuId, quantity: item.quantity - 1 })}
                          className="rounded border border-slate-300 p-1 hover:bg-slate-100"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="w-5 text-center font-semibold">{item.quantity}</span>
                        <button
                          type="button"
                          aria-label={`Increase ${item.productTitle}`}
                          onClick={() => updateCartQty.mutate({ skuId: item.skuId, quantity: item.quantity + 1 })}
                          className="rounded border border-slate-300 p-1 hover:bg-slate-100"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Remove ${item.productTitle}`}
                          onClick={() => updateCartQty.mutate({ skuId: item.skuId, quantity: 0 })}
                          className="rounded p-1 text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                  <div className="border-t border-slate-100 pt-3">
                    <label className="block text-xs font-medium text-slate-600">Discount Code</label>
                    <input
                      type="text"
                      value={discountCode}
                      onChange={(e) => setDiscountCode(e.target.value)}
                      className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 text-sm"
                    />
                  </div>
                  <div className="flex justify-between text-sm font-semibold">
                    <span>Subtotal</span>
                    <span>${((cartQuery.data?.data?.subtotalCents ?? 0) / 100).toFixed(2)}</span>
                  </div>
                  <button
                    type="button"
                    disabled={!cartQuery.data?.data?.items.length || checkout.isPending}
                    onClick={() => checkout.mutate()}
                    className="w-full rounded-md bg-brand-600 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:bg-slate-300"
                  >
                    {checkout.isPending ? 'Reserving & Processing...' : 'Place Sandbox Order'}
                  </button>
                </div>
              )}
            </aside>
          </div>
        )}

        {tab === 'orders' && (
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2">
              <Truck className="h-5 w-5 text-brand-600" />
              <h2 className="text-base font-semibold">Order Tracking & Return Agent</h2>
            </div>
            {!token ? (
              <p className="mt-3 text-sm text-slate-500">Sign in to view orders.</p>
            ) : (
              <div className="mt-4 space-y-3">
                {ordersQuery.data?.data?.length === 0 && (
                  <p className="text-sm text-slate-500">No orders yet. Place a sandbox order from the Storefront tab.</p>
                )}
                {ordersQuery.data?.data?.map((order) => (
                  <div key={order.id} className="rounded-lg border border-slate-200 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-sm font-semibold">{order.id}</span>
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium">{order.status}</span>
                      <span className="text-sm font-semibold">${(order.totalCents / 100).toFixed(2)}</span>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {order.status === 'pending_payment' &&
                        (user?.role === 'customer' || user?.role === 'admin') && (
                          <button
                            type="button"
                            onClick={() => captureOrderSandbox.mutate(order.id)}
                            className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-700"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Confirm Sandbox Payment
                          </button>
                        )}
                      {(order.status === 'confirmed' || order.status === 'picking') &&
                        (user?.role === 'seller' || user?.role === 'warehouse_operator' || user?.role === 'admin') && (
                          <button
                            type="button"
                            onClick={() => shipOrderMutation.mutate(order.id)}
                            className="rounded bg-slate-900 px-2.5 py-1 text-xs font-medium text-white hover:bg-slate-800"
                          >
                            Create Sandbox Shipment
                          </button>
                        )}
                      {order.status === 'shipped' &&
                        (user?.role === 'seller' || user?.role === 'warehouse_operator' || user?.role === 'admin') && (
                          <button
                            type="button"
                            onClick={() => transitionOrderMutation.mutate({ orderId: order.id, status: 'delivered' })}
                            className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            Mark Delivered
                          </button>
                        )}
                      {order.items[0] && (order.status === 'delivered' || order.status === 'shipped') && (
                        <button
                          type="button"
                          onClick={() => startAgentReturn(order.id, order.items[0].id)}
                          className="rounded border border-brand-600 px-2.5 py-1 text-xs font-medium text-brand-700 hover:bg-brand-50"
                        >
                          Start AI Return Proposal (Human-Approved)
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {tab === 'seller' && <SellerPortalPanel onNotify={setBanner} />}

        {tab === 'admin' && <AdminPortalPanel onNotify={setBanner} />}
      </main>

      <ProductDetailModal
        productId={selectedProductId}
        onClose={() => setSelectedProductId(null)}
        onAddToCart={(skuId) => addToCart.mutate(skuId)}
      />
      <AiAssistantDrawer open={aiOpen} onClose={() => setAiOpen(false)} />
    </div>
  );
}
