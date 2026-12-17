'use client';

import React from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { useAuth } from '@/components/Providers';
import { apiRequest } from '@/lib/apiClient';
import type { CartDto } from '@/lib/types';

export function CartDrawer() {
  const { token, user, cartOpen, setCartOpen, setBanner } = useAuth();
  const queryClient = useQueryClient();

  const cartQuery = useQuery({
    queryKey: ['cart', user?.id],
    enabled: Boolean(token),
    queryFn: () => apiRequest<CartDto>('/cart', { token }),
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

  if (!cartOpen) return null;

  const items = cartQuery.data?.data?.items ?? [];
  const subtotalCents = cartQuery.data?.data?.subtotalCents ?? 0;
  const freeShippingTargetCents = 20000;
  const remainingForFreeShipping = Math.max(0, freeShippingTargetCents - subtotalCents);
  const progressPct = Math.min(100, Math.round((subtotalCents / freeShippingTargetCents) * 100));

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/40 backdrop-blur-xs">
      <aside
        aria-label="Shopping Cart Drawer"
        className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl animate-fade-in"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
              <ShoppingBag className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Your Shopping Cart</h2>
              <p className="text-xs text-slate-500">
                {items.reduce((acc, i) => acc + i.quantity, 0)} item(s) • Atomic reservation on checkout
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setCartOpen(false)}
            aria-label="Close shopping cart"
            className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {token && (
          <div className="border-b border-slate-100 bg-slate-50 px-5 py-3">
            <div className="flex items-center justify-between text-xs font-medium text-slate-700">
              <span>
                {remainingForFreeShipping === 0
                  ? 'Free express sandbox shipping unlocked!'
                  : `Add $${(remainingForFreeShipping / 100).toFixed(2)} more for free shipping`}
              </span>
              <span>{progressPct}%</span>
            </div>
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
              <div
                className="h-full rounded-full bg-brand-600 transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        )}

        <div className="flex-1 space-y-3 overflow-y-auto p-5">
          {!token ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center">
              <ShoppingBag className="mx-auto h-8 w-8 text-slate-400" />
              <p className="mt-3 text-sm font-semibold text-slate-900">Sign in to manage your cart</p>
              <p className="mt-1 text-xs text-slate-600">
                Use the Demo Sign In selector in the header to pick Customer (Alex) and test atomic reservations.
              </p>
            </div>
          ) : items.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center">
              <ShoppingBag className="mx-auto h-8 w-8 text-slate-400" />
              <p className="mt-3 text-sm font-semibold text-slate-900">Your cart is empty</p>
              <p className="mt-1 text-xs text-slate-600">Explore our 32 curated hardware, audio, and workspace essentials.</p>
            </div>
          ) : (
            items.map((item) => (
              <div
                key={item.skuId}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-slate-900">{item.productTitle}</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    <span className="font-mono">{item.skuCode}</span> • ${(item.unitPriceCents / 100).toFixed(2)} each
                  </p>
                  <div className="mt-2.5 flex items-center gap-2">
                    <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50">
                      <button
                        type="button"
                        aria-label={`Decrease ${item.productTitle}`}
                        onClick={() => updateCartQty.mutate({ skuId: item.skuId, quantity: item.quantity - 1 })}
                        className="p-1.5 text-slate-700 hover:bg-slate-200/70"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="w-7 text-center text-xs font-semibold text-slate-900">{item.quantity}</span>
                      <button
                        type="button"
                        aria-label={`Increase ${item.productTitle}`}
                        onClick={() => updateCartQty.mutate({ skuId: item.skuId, quantity: item.quantity + 1 })}
                        className="p-1.5 text-slate-700 hover:bg-slate-200/70"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <button
                      type="button"
                      aria-label={`Remove ${item.productTitle}`}
                      onClick={() => updateCartQty.mutate({ skuId: item.skuId, quantity: 0 })}
                      className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-sm font-bold text-slate-900">${(item.lineTotalCents / 100).toFixed(2)}</p>
                </div>
              </div>
            ))
          )}
        </div>

        {token && items.length > 0 && (
          <div className="border-t border-slate-200 bg-slate-50 p-5">
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-600">Subtotal</span>
              <span className="text-lg font-bold text-slate-900">${(subtotalCents / 100).toFixed(2)}</span>
            </div>
            <p className="mt-1 text-xs text-slate-500">Taxes &amp; promo codes (e.g. WELCOME10) calculated in Step 2.</p>
            <Link
              href="/checkout"
              onClick={() => setCartOpen(false)}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-700"
            >
              Proceed to Multi-Step Checkout
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        )}
      </aside>
    </div>
  );
}
