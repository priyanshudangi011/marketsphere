'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, CheckCircle2, CreditCard, Lock, MapPin, Tag } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { useAuth } from '@/components/Providers';
import { apiRequest } from '@/lib/apiClient';
import type { CartDto, OrderDto } from '@/lib/types';

export default function CheckoutPage() {
  const { token, user, setBanner } = useAuth();
  const queryClient = useQueryClient();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [line1, setLine1] = useState('420 Congress Ave');
  const [city, setCity] = useState('Austin');
  const [stateCode, setStateCode] = useState('TX');
  const [postalCode, setPostalCode] = useState('78701');
  const [country, setCountry] = useState('US');
  const [discountCode, setDiscountCode] = useState('WELCOME10');
  const [confirmedOrder, setConfirmedOrder] = useState<OrderDto | null>(null);

  const cartQuery = useQuery({
    queryKey: ['cart', user?.id],
    enabled: Boolean(token),
    queryFn: () => apiRequest<CartDto>('/cart', { token }),
  });

  const placeOrder = useMutation({
    mutationFn: () =>
      apiRequest<{ order: OrderDto }>('/checkout', {
        method: 'POST',
        token,
        body: JSON.stringify({
          idempotencyKey: `ui-checkout-${Date.now()}`,
          discountCode: discountCode.trim() || undefined,
          shippingAddress: { line1, city, state: stateCode, postalCode, country },
        }),
      }),
    onSuccess: (res) => {
      if (res.data?.order) setConfirmedOrder(res.data.order);
      queryClient.invalidateQueries({ queryKey: ['cart'] });
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      setBanner(`Order ${res.data?.order.id} created with atomic inventory reservation.`);
    },
    onError: (err: Error) => setBanner(err.message),
  });

  const items = cartQuery.data?.data?.items ?? [];
  const subtotalCents = cartQuery.data?.data?.subtotalCents ?? 0;
  const estDiscountCents =
    discountCode.trim().toUpperCase() === 'WELCOME10' && subtotalCents >= 5000
      ? Math.floor(subtotalCents * 0.1)
      : discountCode.trim().toUpperCase() === 'SAVE20USD' && subtotalCents >= 15000
        ? Math.min(subtotalCents, 2000)
        : 0;
  const taxableCents = Math.max(0, subtotalCents - estDiscountCents);
  const taxCents = Math.round(taxableCents * 0.08);
  const shippingCents = taxableCents >= 20000 || subtotalCents === 0 ? 0 : 995;
  const totalCents = taxableCents + taxCents + shippingCents;

  return (
    <AppShell>
      <div className="mx-auto max-w-4xl space-y-6">
        <Link href="/" className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-700 hover:underline">
          <ArrowLeft className="h-3.5 w-3.5" /> Continue Shopping
        </Link>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900">Multi-Step Atomic Checkout</h1>
            <p className="text-xs text-slate-600">
              PostgreSQL <code>SELECT ... FOR UPDATE</code> locks inventory for 15 minutes during checkout.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs font-semibold">
            {[
              { n: 1, label: '1. Shipping' },
              { n: 2, label: '2. Promo & Review' },
              { n: 3, label: '3. Sandbox Payment' },
            ].map((s) => (
              <span
                key={s.n}
                className={`rounded-full px-3 py-1 ${
                  step === s.n ? 'bg-brand-600 text-white' : step > s.n ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                }`}
              >
                {s.label}
              </span>
            ))}
          </div>
        </div>

        {confirmedOrder ? (
          <section className="rounded-3xl border border-emerald-200 bg-white p-8 text-center shadow-sm">
            <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" />
            <h2 className="mt-3 text-xl font-extrabold text-slate-900">Order Reserved &amp; Created!</h2>
            <p className="mt-1 text-sm text-slate-600">
              Order <span className="font-mono font-bold text-slate-900">{confirmedOrder.id}</span> • Total{' '}
              <strong>${(confirmedOrder.totalCents / 100).toFixed(2)}</strong>
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link
                href="/orders"
                className="rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-700"
              >
                Track &amp; Confirm Sandbox Payment
              </Link>
              <Link
                href="/"
                className="rounded-xl border border-slate-300 px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Back to Storefront
              </Link>
            </div>
          </section>
        ) : !token ? (
          <section className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xs">
            <p className="text-sm font-semibold text-slate-900">Sign in as Customer (Alex) above to complete checkout.</p>
          </section>
        ) : items.length === 0 ? (
          <section className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xs">
            <p className="text-sm font-semibold text-slate-900">Your cart is empty.</p>
            <Link href="/" className="mt-3 inline-block text-xs font-semibold text-brand-700 hover:underline">
              Browse 32 curated products
            </Link>
          </section>
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-7">
              {step === 1 && (
                <div className="space-y-4">
                  <div className="flex items-center gap-2">
                    <MapPin className="h-5 w-5 text-brand-600" />
                    <h2 className="text-base font-bold text-slate-900">Step 1: Shipping Destination</h2>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <input
                      required
                      value={line1}
                      onChange={(e) => setLine1(e.target.value)}
                      placeholder="Street Address"
                      className="rounded-xl border border-slate-300 px-3 py-2 text-sm sm:col-span-2"
                    />
                    <input
                      required
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="City"
                      className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                    <input
                      required
                      value={stateCode}
                      onChange={(e) => setStateCode(e.target.value)}
                      placeholder="State"
                      className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                    <input
                      required
                      value={postalCode}
                      onChange={(e) => setPostalCode(e.target.value)}
                      placeholder="Postal Code"
                      className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                    <input
                      required
                      maxLength={2}
                      value={country}
                      onChange={(e) => setCountry(e.target.value.toUpperCase())}
                      placeholder="Country (US)"
                      className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-700"
                  >
                    Continue to Promo &amp; Review
                  </button>
                </div>
              )}

              {step === 2 && (
                <div className="space-y-4">
                  <div className="flex items-center gap-2">
                    <Tag className="h-5 w-5 text-brand-600" />
                    <h2 className="text-base font-bold text-slate-900">Step 2: Promo Code &amp; Order Review</h2>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600">
                      Promotion Code (Try WELCOME10 or SAVE20USD)
                    </label>
                    <input
                      type="text"
                      value={discountCode}
                      onChange={(e) => setDiscountCode(e.target.value)}
                      className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="rounded-xl bg-slate-50 p-4 text-xs text-slate-700">
                    <p className="font-semibold text-slate-900">Shipping To:</p>
                    <p className="mt-1">
                      {line1}, {city}, {stateCode} {postalCode}, {country}
                    </p>
                  </div>
                  <div className="flex gap-3">
                    <button
                      type="button"
                      onClick={() => setStep(1)}
                      className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700"
                    >
                      Back
                    </button>
                    <button
                      type="button"
                      onClick={() => setStep(3)}
                      className="rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-700"
                    >
                      Continue to Payment
                    </button>
                  </div>
                </div>
              )}

              {step === 3 && (
                <div className="space-y-4">
                  <div className="flex items-center gap-2">
                    <CreditCard className="h-5 w-5 text-brand-600" />
                    <h2 className="text-base font-bold text-slate-900">Step 3: Sandbox Payment Authorization</h2>
                  </div>
                  <div className="rounded-xl border border-indigo-100 bg-indigo-50/70 p-4 text-xs text-indigo-950">
                    <p className="flex items-center gap-1.5 font-semibold">
                      <Lock className="h-3.5 w-3.5 text-brand-600" /> Sandbox Payment Intent + Idempotency Key
                    </p>
                    <p className="mt-1">
                      Submitting creates an authorized sandbox payment intent and locks warehouse stock inside a PostgreSQL transaction.
                    </p>
                  </div>
                  <div className="flex gap-3">
                    <button
                      type="button"
                      onClick={() => setStep(2)}
                      className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700"
                    >
                      Back
                    </button>
                    <button
                      type="button"
                      disabled={placeOrder.isPending}
                      onClick={() => placeOrder.mutate()}
                      className="flex-1 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white shadow-sm hover:bg-emerald-700 disabled:bg-slate-300"
                    >
                      {placeOrder.isPending ? 'Reserving Stock...' : `Authorize & Place Order ($${(totalCents / 100).toFixed(2)})`}
                    </button>
                  </div>
                </div>
              )}
            </section>

            <aside className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-5 lg:self-start">
              <h3 className="text-sm font-bold text-slate-900">Order Summary ({items.length} line items)</h3>
              <div className="mt-3 space-y-2 border-b border-slate-100 pb-3 text-xs">
                {items.map((item) => (
                  <div key={item.skuId} className="flex justify-between gap-2">
                    <span className="text-slate-700">
                      {item.productTitle} × {item.quantity}
                    </span>
                    <span className="font-semibold text-slate-900">${(item.lineTotalCents / 100).toFixed(2)}</span>
                  </div>
                ))}
              </div>
              <div className="mt-3 space-y-1.5 text-xs text-slate-600">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span>${(subtotalCents / 100).toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-emerald-700">
                  <span>Discount</span>
                  <span>-${(estDiscountCents / 100).toFixed(2)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Estimated Tax (8%)</span>
                  <span>${(taxCents / 100).toFixed(2)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Shipping</span>
                  <span>{shippingCents === 0 ? 'FREE' : `$${(shippingCents / 100).toFixed(2)}`}</span>
                </div>
                <div className="flex justify-between border-t border-slate-100 pt-2 text-sm font-extrabold text-slate-900">
                  <span>Estimated Total</span>
                  <span>${(totalCents / 100).toFixed(2)}</span>
                </div>
              </div>
            </aside>
          </div>
        )}
      </div>
    </AppShell>
  );
}
