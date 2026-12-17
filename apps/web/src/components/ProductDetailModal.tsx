'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Star, X } from 'lucide-react';
import { useAuth } from '@/components/Providers';
import { apiRequest } from '@/lib/apiClient';

interface ReviewDto {
  id: string;
  customerId: string;
  rating: number;
  title: string;
  comment: string;
  createdAt: string;
}

interface ProductDetailDto {
  id: string;
  title: string;
  description: string;
  category: string;
  brand: string;
  sellerName: string;
  attributes: Record<string, string | number | boolean>;
  skus: Array<{
    id: string;
    skuCode: string;
    title: string;
    priceCents: number;
    availableStock: number;
  }>;
  reviews: ReviewDto[];
}

export function ProductDetailModal({
  productId,
  onClose,
  onAddToCart,
}: {
  productId: string | null;
  onClose: () => void;
  onAddToCart: (skuId: string) => void;
}) {
  const { token, user } = useAuth();
  const queryClient = useQueryClient();
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState('');
  const [comment, setComment] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const detailQuery = useQuery({
    queryKey: ['product-detail', productId],
    enabled: Boolean(productId),
    queryFn: () => apiRequest<ProductDetailDto>(`/products/${productId}`),
  });

  const submitReview = useMutation({
    mutationFn: () =>
      apiRequest(`/products/${productId}/reviews`, {
        method: 'POST',
        token,
        body: JSON.stringify({ productId, rating, title, comment }),
      }),
    onSuccess: () => {
      setTitle('');
      setComment('');
      setFeedback('Review submitted.');
      queryClient.invalidateQueries({ queryKey: ['product-detail', productId] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
    },
    onError: (err: Error) => setFeedback(err.message),
  });

  if (!productId) return null;

  const product = detailQuery.data?.data;

  return (
    <div
      role="dialog"
      aria-label="Product details and reviews"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-brand-700">
              {product?.category ?? 'Loading'} • {product?.sellerName ?? ''}
            </p>
            <h2 className="mt-1 text-lg font-bold text-slate-900">
              {product?.title ?? 'Loading product...'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close product details"
            className="rounded-md p-1 text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {detailQuery.isLoading && <p className="py-6 text-sm text-slate-500">Loading product details...</p>}

        {product && (
          <div className="mt-4 space-y-5">
            <p className="text-sm text-slate-700">{product.description}</p>

            {Object.keys(product.attributes).length > 0 && (
              <div className="flex flex-wrap gap-2">
                {Object.entries(product.attributes).map(([k, v]) => (
                  <span key={k} className="rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-700">
                    <strong>{k}:</strong> {String(v)}
                  </span>
                ))}
              </div>
            )}

            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600">Available SKUs</h3>
              {product.skus.map((sku) => (
                <div key={sku.id} className="flex items-center justify-between rounded-lg bg-white px-3 py-2 text-xs shadow-sm">
                  <div>
                    <p className="font-semibold text-slate-900">
                      {sku.title} <span className="font-mono text-slate-500">({sku.skuCode})</span>
                    </p>
                    <p className="text-slate-600">
                      ${(sku.priceCents / 100).toFixed(2)} • {sku.availableStock} available
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={!token || sku.availableStock === 0}
                    onClick={() => onAddToCart(sku.id)}
                    className="rounded bg-brand-600 px-3 py-1.5 font-medium text-white hover:bg-brand-700 disabled:bg-slate-300"
                  >
                    {sku.availableStock === 0 ? 'Sold out' : 'Add to Cart'}
                  </button>
                </div>
              ))}
            </div>

            <div className="space-y-3 border-t border-slate-100 pt-4">
              <h3 className="text-sm font-semibold text-slate-900">
                Customer Reviews ({product.reviews.length})
              </h3>
              {product.reviews.length === 0 ? (
                <p className="text-xs text-slate-500">No reviews yet. Be the first verified reviewer!</p>
              ) : (
                <div className="space-y-2">
                  {product.reviews.map((rev) => (
                    <div key={rev.id} className="rounded-lg border border-slate-200 p-3">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-900">{rev.title}</span>
                        <span className="inline-flex items-center gap-1 font-medium text-amber-600">
                          <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
                          {rev.rating}/5
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-600">{rev.comment}</p>
                    </div>
                  ))}
                </div>
              )}

              {token && (user?.role === 'customer' || user?.role === 'admin') && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    submitReview.mutate();
                  }}
                  className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3"
                >
                  <p className="text-xs font-semibold text-slate-800">Write a Review</p>
                  {feedback && <p className="text-xs text-brand-700">{feedback}</p>}
                  <div className="flex gap-2">
                    <select
                      aria-label="Review rating"
                      value={rating}
                      onChange={(e) => setRating(Number(e.target.value))}
                      className="rounded border border-slate-300 bg-white px-2 py-1.5 text-xs"
                    >
                      {[5, 4, 3, 2, 1].map((r) => (
                        <option key={r} value={r}>
                          {r} Stars
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      required
                      minLength={2}
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="Short review headline"
                      className="flex-1 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <textarea
                    required
                    minLength={5}
                    rows={2}
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="Share your experience with build quality, shipping, or sound..."
                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={submitReview.isPending}
                    className="rounded bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:bg-slate-400"
                  >
                    {submitReview.isPending ? 'Posting...' : 'Submit Review'}
                  </button>
                </form>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
