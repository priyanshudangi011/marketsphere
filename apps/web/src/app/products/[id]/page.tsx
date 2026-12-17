'use client';

import React, { use, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, CheckCircle2, ShieldCheck, ShoppingBag, Sparkles, Star, Truck } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { useAuth } from '@/components/Providers';
import { apiRequest } from '@/lib/apiClient';
import type { ProductDetailDto, RecommendationsDto } from '@/lib/types';

export default function ProductDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { token, user, setBanner, setCartOpen } = useAuth();
  const queryClient = useQueryClient();

  const [selectedSkuId, setSelectedSkuId] = useState<string>('');
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState('');
  const [comment, setComment] = useState('');

  const detailQuery = useQuery({
    queryKey: ['product-detail-page', id],
    queryFn: () => apiRequest<ProductDetailDto>(`/products/${id}`),
  });

  const recsQuery = useQuery({
    queryKey: ['product-recs', id],
    queryFn: () => apiRequest<RecommendationsDto>(`/recommendations?viewed=${encodeURIComponent(id)}&limit=3`),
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
      setBanner('Added to cart.');
      setCartOpen(true);
    },
    onError: (err: Error) => setBanner(err.message),
  });

  const submitReview = useMutation({
    mutationFn: () =>
      apiRequest(`/products/${id}/reviews`, {
        method: 'POST',
        token,
        body: JSON.stringify({ productId: id, rating, title, comment }),
      }),
    onSuccess: () => {
      setTitle('');
      setComment('');
      setBanner('Verified review published.');
      queryClient.invalidateQueries({ queryKey: ['product-detail-page', id] });
    },
    onError: (err: Error) => setBanner(err.message),
  });

  const product = detailQuery.data?.data;
  const activeSku = product?.skus.find((s) => s.id === selectedSkuId) ?? product?.skus[0];

  return (
    <AppShell>
      <div className="space-y-8">
        <Link href="/" className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-700 hover:underline">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Marketplace
        </Link>

        {detailQuery.isLoading && (
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
            <div className="h-96 animate-pulse rounded-3xl bg-slate-200" />
            <div className="space-y-4">
              <div className="h-8 w-3/4 animate-pulse rounded bg-slate-200" />
              <div className="h-24 animate-pulse rounded bg-slate-200" />
              <div className="h-12 animate-pulse rounded bg-slate-200" />
            </div>
          </div>
        )}

        {product && (
          <>
            <div className="grid grid-cols-1 gap-8 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm lg:grid-cols-12">
              <div className="overflow-hidden rounded-2xl bg-slate-100 lg:col-span-6">
                <img
                  src={product.imageUrl ?? '/products/prd-keyb-1.svg'}
                  alt={product.title}
                  className="h-full w-full object-cover"
                />
              </div>

              <div className="flex flex-col justify-between space-y-6 lg:col-span-6">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                    <span className="rounded-full bg-indigo-50 px-3 py-1 text-brand-700">{product.category}</span>
                    <span className="rounded-full bg-slate-100 px-3 py-1 text-slate-700">Sold by {product.sellerName}</span>
                    {product.badge && (
                      <span className="rounded-full bg-amber-100 px-3 py-1 text-amber-900">{product.badge}</span>
                    )}
                  </div>

                  <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
                    {product.title}
                  </h1>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">{product.description}</p>

                  {activeSku && (
                    <div className="mt-5 flex items-baseline gap-3">
                      <span className="text-3xl font-extrabold text-slate-900">
                        ${(activeSku.priceCents / 100).toFixed(2)}
                      </span>
                      <span
                        className={`text-xs font-semibold ${
                          activeSku.availableStock > 0 ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {activeSku.availableStock > 0
                          ? `${activeSku.availableStock} units available for atomic reservation`
                          : 'Currently sold out'}
                      </span>
                    </div>
                  )}

                  <div className="mt-5 space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Select Variant / SKU</p>
                    <div className="flex flex-wrap gap-2">
                      {product.skus.map((sku) => {
                        const selected = activeSku?.id === sku.id;
                        return (
                          <button
                            key={sku.id}
                            type="button"
                            onClick={() => setSelectedSkuId(sku.id)}
                            className={`rounded-xl border px-3.5 py-2 text-left text-xs transition ${
                              selected
                                ? 'border-brand-600 bg-brand-50 text-brand-900 ring-1 ring-brand-600'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <p className="font-bold">{sku.title}</p>
                            <p className="font-mono text-[11px] text-slate-500">
                              {sku.skuCode} • ${(sku.priceCents / 100).toFixed(2)}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {Object.keys(product.attributes).length > 0 && (
                    <div className="mt-5 grid grid-cols-2 gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs sm:grid-cols-3">
                      {Object.entries(product.attributes).map(([k, v]) => (
                        <div key={k}>
                          <p className="text-[11px] uppercase tracking-wide text-slate-500">{k}</p>
                          <p className="font-semibold text-slate-900">{String(v)}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-3 border-t border-slate-100 pt-4">
                  <button
                    type="button"
                    disabled={!token || !activeSku || activeSku.availableStock === 0 || addToCart.isPending}
                    onClick={() => activeSku && addToCart.mutate(activeSku.id)}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-5 py-3.5 text-sm font-bold text-white shadow-md transition hover:bg-brand-700 disabled:bg-slate-300"
                  >
                    <ShoppingBag className="h-4 w-4" />
                    {!activeSku || activeSku.availableStock === 0
                      ? 'Out of Stock'
                      : !token
                        ? 'Sign In Above to Add to Cart'
                        : 'Add to Cart & Reserve at Checkout'}
                  </button>
                  <div className="flex flex-wrap gap-4 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <ShieldCheck className="h-4 w-4 text-emerald-600" /> 15-min PostgreSQL stock lock on checkout
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Truck className="h-4 w-4 text-brand-600" /> 30-day sandbox return eligibility
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Customer Reviews */}
            <section className="grid grid-cols-1 gap-6 rounded-3xl border border-slate-200 bg-white p-6 shadow-xs lg:grid-cols-12">
              <div className="space-y-4 lg:col-span-7">
                <h2 className="text-lg font-bold text-slate-900">
                  Verified Customer Reviews ({product.reviews.length})
                </h2>
                {product.reviews.length === 0 ? (
                  <p className="text-sm text-slate-500">No reviews yet. Be the first customer to leave feedback.</p>
                ) : (
                  <div className="space-y-3">
                    {product.reviews.map((rev) => (
                      <article key={rev.id} className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                        <div className="flex items-center justify-between">
                          <h3 className="text-sm font-bold text-slate-900">{rev.title}</h3>
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800">
                            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
                            {rev.rating}/5
                          </span>
                        </div>
                        <p className="mt-1.5 text-xs leading-relaxed text-slate-700">{rev.comment}</p>
                      </article>
                    ))}
                  </div>
                )}
              </div>

              <div className="lg:col-span-5">
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5">
                  <h3 className="text-sm font-bold text-slate-900">Write a Review</h3>
                  {!token || (user?.role !== 'customer' && user?.role !== 'admin') ? (
                    <p className="mt-2 text-xs text-slate-600">
                      Sign in as Customer (Alex) in the header to post a review.
                    </p>
                  ) : (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        submitReview.mutate();
                      }}
                      className="mt-3 space-y-3"
                    >
                      <select
                        aria-label="Review rating"
                        value={rating}
                        onChange={(e) => setRating(Number(e.target.value))}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium"
                      >
                        {[5, 4, 3, 2, 1].map((r) => (
                          <option key={r} value={r}>
                            {r} Stars
                          </option>
                        ))}
                      </select>
                      <input
                        required
                        minLength={2}
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="Review headline"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                      />
                      <textarea
                        required
                        minLength={5}
                        rows={3}
                        value={comment}
                        onChange={(e) => setComment(e.target.value)}
                        placeholder="Share your feedback on quality, battery, or delivery..."
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                      />
                      <button
                        type="submit"
                        disabled={submitReview.isPending}
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        {submitReview.isPending ? 'Submitting...' : 'Publish Review'}
                      </button>
                    </form>
                  )}
                </div>
              </div>
            </section>

            {/* Related Recommendations */}
            {Array.isArray(recsQuery.data?.data?.items) && recsQuery.data.data.items.length > 0 && (
              <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-brand-600" />
                  <h2 className="text-base font-bold text-slate-900">Customers Also Bought (FastAPI)</h2>
                </div>
                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                  {recsQuery.data.data.items.map((rec) => (
                    <Link
                      key={rec.productId}
                      href={`/products/${rec.productId}`}
                      className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs transition hover:border-brand-500"
                    >
                      <p className="font-bold text-slate-900">{rec.title}</p>
                      <p className="mt-1 text-slate-600">{rec.explanation}</p>
                      <p className="mt-2 font-bold text-brand-700">${(rec.minPriceCents / 100).toFixed(2)}</p>
                    </Link>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </AppShell>
  );
}
