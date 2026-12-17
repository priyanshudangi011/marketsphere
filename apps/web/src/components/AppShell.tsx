'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  Bot,
  LifeBuoy,
  Menu,
  Package,
  ShieldCheck,
  ShoppingBag,
  Store,
  Truck,
  Warehouse,
  X,
} from 'lucide-react';
import { AiAssistantDrawer } from '@/components/AiAssistantDrawer';
import { CartDrawer } from '@/components/CartDrawer';
import { useAuth } from '@/components/Providers';
import { apiRequest } from '@/lib/apiClient';
import type { CartDto } from '@/lib/types';

export const DEMO_ACCOUNTS = [
  { label: 'Customer (Alex)', email: 'buyer.alex@marketsphere.test' },
  { label: 'Seller (Apex Gear)', email: 'seller.apex@marketsphere.test' },
  { label: 'Warehouse Operator', email: 'warehouse@marketsphere.test' },
  { label: 'Support Agent', email: 'support@marketsphere.test' },
  { label: 'Admin', email: 'admin@marketsphere.test' },
];

const NAV_ITEMS = [
  { href: '/', label: 'Storefront', icon: Store },
  { href: '/orders', label: 'Orders', icon: Truck },
  { href: '/seller', label: 'Seller', icon: Package },
  { href: '/warehouse', label: 'Warehouse', icon: Warehouse },
  { href: '/support', label: 'Support', icon: LifeBuoy },
  { href: '/admin', label: 'Admin', icon: ShieldCheck },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user, token, login, logout, setCartOpen, aiOpen, setAiOpen, banner, setBanner } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const cartQuery = useQuery({
    queryKey: ['cart', user?.id],
    enabled: Boolean(token),
    queryFn: () => apiRequest<CartDto>('/cart', { token }),
  });

  const cartCount = (cartQuery.data?.data?.items ?? []).reduce((sum, i) => sum + i.quantity, 0);

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <div className="bg-slate-950 px-4 py-1.5 text-center text-xs text-slate-200">
        Free express sandbox shipping on orders over $200 • Use promo code{' '}
        <span className="font-mono font-semibold text-indigo-300">WELCOME10</span> for 10% off
      </div>

      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
            <Link href="/" className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-brand-600 to-brand-800 text-white shadow-sm">
                <Store className="h-5 w-5" />
              </div>
              <div>
                <span className="text-lg font-extrabold tracking-tight text-slate-900">MarketSphere</span>
                <span className="ml-2 hidden rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-brand-700 sm:inline-block">
                  Pro Commerce
                </span>
              </div>
            </Link>
          </div>

          <nav aria-label="Primary navigation" className="hidden items-center gap-1 lg:flex">
            {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
              const active = href === '/' ? pathname === '/' : pathname.startsWith(href);
              return (
                <Link
                  key={href}
                  href={href}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                    active
                      ? 'bg-brand-600 text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setAiOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-brand-200 bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand-700 transition hover:bg-brand-100"
            >
              <Bot className="h-4 w-4" />
              <span className="hidden sm:inline">AI Assistant</span>
            </button>

            <button
              type="button"
              onClick={() => setCartOpen(true)}
              aria-label="Open shopping cart"
              className="relative inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 shadow-xs transition hover:bg-slate-50"
            >
              <ShoppingBag className="h-4 w-4 text-brand-600" />
              <span className="hidden sm:inline">Cart</span>
              <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-600 px-1.5 text-[11px] font-bold text-white">
                {cartCount}
              </span>
            </button>

            {user ? (
              <div className="flex items-center gap-2 pl-1">
                <div className="hidden text-right sm:block">
                  <p className="text-xs font-semibold text-slate-900">{user.fullName}</p>
                  <p className="text-[11px] font-medium uppercase tracking-wide text-brand-700">{user.role}</p>
                </div>
                <button
                  type="button"
                  onClick={logout}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  Sign out
                </button>
              </div>
            ) : (
              <select
                aria-label="Quick demo sign in"
                defaultValue=""
                onChange={(e) => {
                  if (e.target.value) void login(e.target.value, 'MarketSphere123!');
                }}
                className="max-w-[175px] rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 shadow-xs"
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

        {mobileMenuOpen && (
          <nav
            aria-label="Mobile navigation"
            className="grid grid-cols-3 gap-2 border-t border-slate-200 bg-white px-4 py-3 lg:hidden"
          >
            {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
              const active = href === '/' ? pathname === '/' : pathname.startsWith(href);
              return (
                <Link
                  key={href}
                  href={href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-semibold ${
                    active ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                </Link>
              );
            })}
          </nav>
        )}
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6">
        {banner && (
          <div
            role="status"
            className="mb-5 flex items-center justify-between rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm font-medium text-indigo-950 shadow-xs"
          >
            <span>{banner}</span>
            <button
              type="button"
              onClick={() => setBanner(null)}
              className="rounded px-2 py-0.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
            >
              Dismiss
            </button>
          </div>
        )}
        {children}
      </main>

      <footer className="border-t border-slate-200 bg-white py-6 text-xs text-slate-500">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4">
          <p className="font-medium text-slate-700">
            MarketSphere Multi-Vendor Commerce &amp; AI Platform • PostgreSQL Transactional Reservations • Redis Worker Lock
          </p>
          <div className="flex flex-wrap gap-4">
            <Link href="/" className="hover:text-slate-900">Storefront</Link>
            <Link href="/orders" className="hover:text-slate-900">Orders &amp; Account</Link>
            <Link href="/seller" className="hover:text-slate-900">Seller Portal</Link>
            <Link href="/warehouse" className="hover:text-slate-900">Warehouse</Link>
            <Link href="/support" className="hover:text-slate-900">Support</Link>
            <Link href="/admin" className="hover:text-slate-900">Admin</Link>
          </div>
        </div>
      </footer>

      <CartDrawer />
      <AiAssistantDrawer open={aiOpen} onClose={() => setAiOpen(false)} />
    </div>
  );
}
