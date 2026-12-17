'use client';

import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { BarChart3 } from 'lucide-react';
import { CategoryRevenueChart, OrderStatusDonutChart } from '@/components/AnalyticsCharts';
import { AppShell } from '@/components/AppShell';
import { useAuth } from '@/components/Providers';
import { SellerPortalPanel } from '@/components/SellerPortalPanel';
import { apiRequest } from '@/lib/apiClient';
import type { SellerAnalyticsDto } from '@/lib/types';

export default function SellerDashboardPage() {
  const { token, user, setBanner } = useAuth();
  const isSellerOrAdmin = Boolean(token && (user?.role === 'seller' || user?.role === 'admin'));

  const sellerMeQuery = useQuery({
    queryKey: ['seller-page-me', user?.id],
    enabled: Boolean(token && user?.role === 'seller'),
    queryFn: () => apiRequest<{ id: string }>('/sellers/me', { token }),
  });

  const activeSellerId = user?.sellerId ?? sellerMeQuery.data?.data?.id ?? (user?.role === 'admin' ? 'sel-apex-1' : undefined);

  const analyticsQuery = useQuery({
    queryKey: ['seller-analytics', activeSellerId],
    enabled: Boolean(isSellerOrAdmin && activeSellerId),
    queryFn: () => apiRequest<SellerAnalyticsDto>(`/sellers/${activeSellerId}/analytics`, { token }),
  });

  const analytics = analyticsQuery.data?.data;

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <BarChart3 className="h-6 w-6 text-brand-600" />
              <h1 className="text-2xl font-extrabold text-slate-900">Seller Analytics &amp; Catalog Hub</h1>
            </div>
            <p className="mt-1 text-xs text-slate-600">
              Live revenue charts, SKU inventory restocks, FastAPI commission previews, and net settlement payouts.
            </p>
          </div>
        </div>

        {analytics && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <CategoryRevenueChart data={analytics.revenueByCategory} title="Seller Revenue by Category" />
            <OrderStatusDonutChart data={analytics.ordersByStatus} title="Seller Order Pipeline" />
          </div>
        )}

        {analytics && analytics.topProducts.length > 0 && (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="text-sm font-bold text-slate-900">Top Performing SKUs</h2>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="py-2 pr-4">SKU</th>
                    <th className="py-2 pr-4">Product</th>
                    <th className="py-2 pr-4">Units Sold</th>
                    <th className="py-2">Gross Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {analytics.topProducts.map((item) => (
                    <tr key={item.skuCode}>
                      <td className="py-2.5 pr-4 font-mono font-semibold text-slate-700">{item.skuCode}</td>
                      <td className="py-2.5 pr-4 font-medium text-slate-900">{item.title}</td>
                      <td className="py-2.5 pr-4">{item.units}</td>
                      <td className="py-2.5 font-bold text-emerald-700">${(item.revenueCents / 100).toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        <SellerPortalPanel onNotify={setBanner} />
      </div>
    </AppShell>
  );
}
