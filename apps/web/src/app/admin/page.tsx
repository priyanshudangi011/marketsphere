'use client';

import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { ShieldCheck } from 'lucide-react';
import { AdminPortalPanel } from '@/components/AdminPortalPanel';
import { CategoryRevenueChart, OrderStatusDonutChart } from '@/components/AnalyticsCharts';
import { AppShell } from '@/components/AppShell';
import { useAuth } from '@/components/Providers';
import { apiRequest } from '@/lib/apiClient';
import type { AdminAnalyticsDto } from '@/lib/types';

export default function AdminDashboardPage() {
  const { token, user, setBanner } = useAuth();
  const isPrivileged = Boolean(token && (user?.role === 'admin' || user?.role === 'support_agent'));

  const adminAnalyticsQuery = useQuery({
    queryKey: ['admin-analytics', user?.id],
    enabled: isPrivileged,
    queryFn: () => apiRequest<AdminAnalyticsDto>('/admin/analytics', { token }),
  });

  const stats = adminAnalyticsQuery.data?.data;

  return (
    <AppShell>
      <div className="space-y-6">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-6 w-6 text-brand-600" />
            <h1 className="text-2xl font-extrabold text-slate-900">Administrator Governance &amp; AI Operations</h1>
          </div>
          <p className="mt-1 text-xs text-slate-600">
            Platform-wide GMV analytics, seller onboarding governance, AI kill-switch, prompt rollback, and audit logs.
          </p>
        </div>

        {stats && (
          <>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <p className="text-xs text-slate-500">Platform GMV</p>
                <p className="mt-1 text-xl font-extrabold text-slate-900">${(stats.gmvCents / 100).toFixed(2)}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <p className="text-xs text-slate-500">Marketplace Fees</p>
                <p className="mt-1 text-xl font-extrabold text-emerald-700">${(stats.totalCommissionCents / 100).toFixed(2)}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <p className="text-xs text-slate-500">Approved / Pending Sellers</p>
                <p className="mt-1 text-xl font-extrabold text-slate-900">
                  {stats.approvedSellers} / {stats.pendingSellers}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <p className="text-xs text-slate-500">Open Support Tickets</p>
                <p className="mt-1 text-xl font-extrabold text-amber-700">{stats.openTickets}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <p className="text-xs text-slate-500">Published Products</p>
                <p className="mt-1 text-xl font-extrabold text-brand-700">{stats.totalProducts}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <CategoryRevenueChart data={stats.revenueByCategory} title="Platform GMV by Category" />
              <OrderStatusDonutChart data={stats.ordersByStatus} title="Platform Order Distribution" />
            </div>
          </>
        )}

        <AdminPortalPanel onNotify={setBanner} />
      </div>
    </AppShell>
  );
}
