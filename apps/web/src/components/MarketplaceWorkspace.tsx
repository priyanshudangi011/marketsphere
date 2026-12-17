'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  Bot,
  Camera,
  CheckCircle2,
  Cpu,
  Headphones,
  Home,
  Laptop,
  PackageCheck,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Star,
  Tag,
} from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { ProductDetailModal } from '@/components/ProductDetailModal';
import { useAuth } from '@/components/Providers';
import { apiRequest } from '@/lib/apiClient';
import type { ProductDto, RecommendationsDto } from '@/lib/types';

const CATEGORIES = [
  { id: '', label: 'All Gear', icon: Tag },
  { id: 'Electronics', label: 'Electronics', icon: Cpu },
  { id: 'Audio', label: 'Audio', icon: Headphones },
  { id: 'Accessories', label: 'Accessories', icon: PackageCheck },
  { id: 'Smart Home', label: 'Smart Home', icon: Home },
  { id: 'Photography', label: 'Photography', icon: Camera },
  { id: 'Workspace', label: 'Workspace', icon: Laptop },
];

export function MarketplaceWorkspace() {
  const { token, setBanner, setCartOpen, setAiOpen } = useAuth();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [brand, setBrand] = useState('');
  const [priceBucket, setPriceBucket] = useState('');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [sort, setSort] = useState('featured');
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);

  const { minPrice, maxPrice } = useMemo(() => {
    if (priceBucket === 'under100') return { minPrice: 0, maxPrice: 9999 };
    if (priceBucket === '100to200') return { minPrice: 10000, maxPrice: 20000 };
    if (priceBucket === 'over200') return { minPrice: 20001, maxPrice: 10000000 };
    return { minPrice: 0, maxPrice: 0 };
  }, [priceBucket]);

  const productsQuery = useQuery({
    queryKey: ['products', search, category, brand, priceBucket, inStockOnly, sort],
    queryFn: () => {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('q', search.trim());
      if (category) qs.set('category', category);
      if (brand) qs.set('brand', brand);
      if (inStockOnly) qs.set('inStock', 'true');
      if (sort) qs.set('sort', sort);
      if (minPrice > 0) qs.set('minPrice', String(minPrice));
      if (maxPrice > 0) qs.set('maxPrice', String(maxPrice));
      qs.set('limit', '36');
      return apiRequest<ProductDto[]>(`/products?${qs.toString()}`);
    },
  });

  const recommendationsQuery = useQuery({
    queryKey: ['recommendations', category, selectedProductId],
    queryFn: () =>
      apiRequest<RecommendationsDto>(
        `/recommendations?category=${encodeURIComponent(category)}${selectedProductId ? `&viewed=${encodeURIComponent(selectedProductId)}` : ''}`
      ),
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
      setCartOpen(true);
    },
    onError: (err: Error) => setBanner(err.message),
  });

  const products = productsQuery.data?.data ?? [];
  const availableBrands = useMemo(() => {
    const set = new Set<string>(['Apex Gear', 'Lumen Audio', 'Kinetix', 'Verve Optics']);
    for (const p of products) set.add(p.brand);
    return Array.from(set);
  }, [products]);

  function resetFilters() {
    setSearch('');
    setCategory('');
    setBrand('');
    setPriceBucket('');
    setInStockOnly(false);
    setSort('featured');
  }

  return (
    <AppShell>
      <div className="space-y-8">
        {/* Commercial Hero Banner */}
        <section className="relative overflow-hidden rounded-3xl bg-slate-950 text-white shadow-xl">
          <img
            src="/images/hero-banner.svg"
            alt="Curated hardware and audio collection"
            className="absolute inset-0 h-full w-full object-cover opacity-55"
          />
          <div className="relative z-10 grid grid-cols-1 gap-6 bg-gradient-to-r from-slate-950/95 via-slate-950/80 to-transparent p-7 sm:p-10 lg:grid-cols-12 lg:items-center">
            <div className="space-y-4 lg:col-span-7">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-400/30 bg-indigo-500/20 px-3 py-1 text-xs font-semibold text-indigo-200">
                <Sparkles className="h-3.5 w-3.5" /> Multi-Vendor Tech &amp; Lifestyle Marketplace
              </span>
              <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl lg:text-5xl">
                Precision Hardware, Studio Audio &amp; Smart Living.
              </h1>
              <p className="max-w-xl text-sm leading-relaxed text-slate-300 sm:text-base">
                Shop 32 curated products from verified independent sellers — backed by PostgreSQL atomic stock reservations, signed sandbox fulfillment, and a grounded AI shopping concierge.
              </p>
              <div className="flex flex-wrap gap-3 pt-1">
                <a
                  href="#catalog"
                  className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white shadow-md transition hover:bg-brand-500"
                >
                  Explore Catalog <ArrowRight className="h-4 w-4" />
                </a>
                <button
                  type="button"
                  onClick={() => setAiOpen(true)}
                  className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-5 py-2.5 text-sm font-semibold text-white backdrop-blur-xs transition hover:bg-white/20"
                >
                  <Bot className="h-4 w-4" /> Ask AI Shopping Concierge
                </button>
              </div>
              <div className="flex flex-wrap gap-x-5 gap-y-2 pt-2 text-xs text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-emerald-400" /> Transactional Stock Lock
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-indigo-400" /> Verified Multi-Vendor Catalog
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Tag className="h-4 w-4 text-amber-400" /> Code WELCOME10 for 10% Off
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Category Strip */}
        <section aria-label="Shop by category">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">Browse Categories</h2>
            {category && (
              <button
                type="button"
                onClick={() => setCategory('')}
                className="text-xs font-semibold text-brand-700 hover:underline"
              >
                Show all categories
              </button>
            )}
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
            {CATEGORIES.map(({ id, label, icon: Icon }) => {
              const active = category === id;
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => setCategory(id)}
                  className={`flex items-center gap-2 rounded-2xl border px-3.5 py-2.5 text-left text-xs font-semibold transition ${
                    active
                      ? 'border-brand-600 bg-brand-600 text-white shadow-sm'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-brand-200 hover:bg-indigo-50/40'
                  }`}
                >
                  <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-white' : 'text-brand-600'}`} />
                  <span className="truncate">{label}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* FastAPI Recommendations Strip */}
        {Array.isArray(recommendationsQuery.data?.data?.items) &&
          recommendationsQuery.data.data.items.length > 0 && (
            <section className="rounded-2xl border border-indigo-100 bg-gradient-to-r from-indigo-50/70 via-white to-slate-50 p-5 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-brand-600" />
                  <h2 className="text-sm font-bold text-slate-900">Recommended For You</h2>
                </div>
                <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-medium text-slate-600 shadow-xs">
                  {recommendationsQuery.data.data.strategy} ({recommendationsQuery.data.data.source})
                </span>
              </div>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                {recommendationsQuery.data.data.items.map((rec) => (
                  <Link
                    key={rec.productId}
                    href={`/products/${rec.productId}`}
                    className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-3.5 transition hover:-translate-y-0.5 hover:border-brand-500 hover:shadow-md"
                  >
                    <div>
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-brand-700">
                        {rec.category}
                      </span>
                      <p className="mt-0.5 text-sm font-bold text-slate-900 group-hover:text-brand-700">
                        {rec.title}
                      </p>
                      <p className="mt-1 text-xs text-slate-600">{rec.explanation}</p>
                    </div>
                    <div className="mt-3 flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-900">${(rec.minPriceCents / 100).toFixed(2)}</span>
                      <span className="inline-flex items-center gap-1 font-semibold text-brand-700">
                        View product <ArrowRight className="h-3.5 w-3.5" />
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          )}

        {/* Search, Filter & Catalog Grid */}
        <section id="catalog" className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Faceted Filter Sidebar */}
          <aside className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-3 lg:self-start">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="h-4 w-4 text-brand-600" />
                <h2 className="text-sm font-bold text-slate-900">Filter Catalog</h2>
              </div>
              <button
                type="button"
                onClick={resetFilters}
                className="text-xs font-semibold text-brand-700 hover:underline"
              >
                Reset
              </button>
            </div>

            <div>
              <label htmlFor="filter-category" className="block text-xs font-semibold text-slate-700">
                Category
              </label>
              <select
                id="filter-category"
                aria-label="Filter by category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800"
              >
                <option value="">All Categories</option>
                <option value="Electronics">Electronics</option>
                <option value="Audio">Audio</option>
                <option value="Accessories">Accessories</option>
                <option value="Smart Home">Smart Home</option>
                <option value="Photography">Photography</option>
                <option value="Workspace">Workspace</option>
              </select>
            </div>

            <div>
              <label htmlFor="filter-brand" className="block text-xs font-semibold text-slate-700">
                Brand / Vendor
              </label>
              <select
                id="filter-brand"
                aria-label="Filter by brand"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800"
              >
                <option value="">All Brands</option>
                {availableBrands.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="filter-price" className="block text-xs font-semibold text-slate-700">
                Price Range
              </label>
              <select
                id="filter-price"
                aria-label="Filter by price"
                value={priceBucket}
                onChange={(e) => setPriceBucket(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800"
              >
                <option value="">Any Price</option>
                <option value="under100">Under $100</option>
                <option value="100to200">$100 – $200</option>
                <option value="over200">$200+</option>
              </select>
            </div>

            <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={inStockOnly}
                onChange={(e) => setInStockOnly(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-brand-600"
              />
              In-stock items only
            </label>
          </aside>

          {/* Product Grid */}
          <div className="space-y-4 lg:col-span-9">
            <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search keyboards, DACs, lenses, smart locks..."
                  aria-label="Search marketplace catalog"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-brand-600 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-2">
                <label htmlFor="sort-catalog" className="text-xs font-medium text-slate-500">
                  Sort:
                </label>
                <select
                  id="sort-catalog"
                  aria-label="Sort products"
                  value={sort}
                  onChange={(e) => setSort(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800"
                >
                  <option value="featured">Featured</option>
                  <option value="price_asc">Price: Low to High</option>
                  <option value="price_desc">Price: High to Low</option>
                  <option value="rating">Top Rated</option>
                  <option value="newest">Newest</option>
                </select>
              </div>
              <span className="text-xs font-medium text-slate-500">
                {products.length} product{products.length === 1 ? '' : 's'}
              </span>
            </div>

            {productsQuery.error && (
              <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
                Failed to load catalog: {(productsQuery.error as Error).message}
              </div>
            )}

            {productsQuery.isLoading ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {Array.from({ length: 6 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="h-80 animate-pulse rounded-2xl border border-slate-200 bg-white p-4"
                  >
                    <div className="h-40 rounded-xl bg-slate-200" />
                    <div className="mt-4 h-4 w-3/4 rounded bg-slate-200" />
                    <div className="mt-2 h-3 w-1/2 rounded bg-slate-100" />
                    <div className="mt-6 h-8 rounded-lg bg-slate-200" />
                  </div>
                ))}
              </div>
            ) : products.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
                <p className="text-base font-semibold text-slate-900">No products match your filters</p>
                <p className="mt-1 text-xs text-slate-600">Try clearing your search term or switching category.</p>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="mt-4 rounded-xl bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700"
                >
                  Clear All Filters
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
                {products.map((product) => {
                  const primarySku = product.skus[0];
                  const totalStock = product.skus.reduce((sum, s) => sum + s.availableStock, 0);
                  return (
                    <article
                      key={product.id}
                      className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs transition duration-200 hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-lg"
                    >
                      <div>
                        <Link href={`/products/${product.id}`} className="relative block aspect-[4/3] overflow-hidden bg-slate-100">
                          <img
                            src={product.imageUrl ?? '/products/prd-keyb-1.svg'}
                            alt={product.title}
                            className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                          />
                          {product.badge && (
                            <span className="absolute left-3 top-3 rounded-full bg-slate-950/85 px-2.5 py-0.5 text-[11px] font-semibold text-white backdrop-blur-xs">
                              {product.badge}
                            </span>
                          )}
                          <span
                            className={`absolute right-3 top-3 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                              totalStock === 0
                                ? 'bg-rose-100 text-rose-800'
                                : totalStock <= 3
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {totalStock === 0 ? 'Sold out' : totalStock <= 3 ? `Only ${totalStock} left` : `${totalStock} in stock`}
                          </span>
                        </Link>

                        <div className="p-4">
                          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                            <span>{product.category}</span>
                            <span className="text-brand-700">{product.sellerName}</span>
                          </div>
                          <Link href={`/products/${product.id}`}>
                            <h3 className="mt-1 line-clamp-1 text-base font-bold text-slate-900 group-hover:text-brand-700">
                              {product.title}
                            </h3>
                          </Link>
                          <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-600">
                            {product.description}
                          </p>

                          <div className="mt-3 flex items-center justify-between">
                            <span className="text-lg font-extrabold text-slate-900">
                              ${((primarySku?.priceCents ?? product.minPriceCents) / 100).toFixed(2)}
                            </span>
                            {product.avgRating != null ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700">
                                <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
                                {product.avgRating} ({product.reviewCount ?? 0})
                              </span>
                            ) : (
                              <span className="text-xs text-slate-400">New listing</span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 border-t border-slate-100 bg-slate-50/70 px-4 py-3">
                        <button
                          type="button"
                          onClick={() => setSelectedProductId(product.id)}
                          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                        >
                          Quick View
                        </button>
                        <button
                          type="button"
                          disabled={!token || !primarySku || primarySku.availableStock === 0 || addToCart.isPending}
                          onClick={() => primarySku && addToCart.mutate(primarySku.id)}
                          className="flex-1 rounded-xl bg-brand-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-brand-700 disabled:bg-slate-300"
                        >
                          {!primarySku || primarySku.availableStock === 0
                            ? 'Sold out'
                            : !token
                              ? 'Sign in to Add'
                              : 'Add to Cart'}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </div>

      <ProductDetailModal
        productId={selectedProductId}
        onClose={() => setSelectedProductId(null)}
        onAddToCart={(skuId) => addToCart.mutate(skuId)}
      />
    </AppShell>
  );
}
