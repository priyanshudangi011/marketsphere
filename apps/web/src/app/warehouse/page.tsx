'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, Clock, PackageCheck, RefreshCw, Truck, Warehouse } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { useAuth } from '@/components/Providers';
import { apiRequest } from '@/lib/apiClient';
import type { OrderDto } from '@/lib/types';

interface InventoryBalanceDto {
  id: string;
  skuId: string;
  warehouseId: string;
  onHand: number;
  reserved: number;
  available: number;
  skuCode?: string;
  productTitle?: string;
}

interface WarehouseDto {
  id: string;
  code: string;
  name: string;
  region: string;
}

export default function WarehouseDashboardPage() {
  const { token, user, setBanner } = useAuth();
  const queryClient = useQueryClient();
  const [selectedWh, setSelectedWh] = useState('');

  const authorized = Boolean(token && (user?.role === 'warehouse_operator' || user?.role === 'admin'));

  const inventoryQuery = useQuery({
    queryKey: ['wh-inventory', user?.id],
    enabled: authorized,
    queryFn: () => apiRequest<InventoryBalanceDto[]>('/inventory', { token }),
  });

  const warehousesQuery = useQuery({
    queryKey: ['wh-list', user?.id],
    enabled: authorized,
    queryFn: () => apiRequest<WarehouseDto[]>('/warehouses', { token }),
  });

  const ordersQuery = useQuery({
    queryKey: ['wh-orders', user?.id],
    enabled: authorized,
    queryFn: () => apiRequest<OrderDto[]>('/orders', { token }),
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
          idempotencyKey: `wh-ui-restock-${bal.skuId}-${Date.now()}`,
        }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['wh-inventory'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      setBanner('Warehouse inventory restocked (+10 units).');
    },
    onError: (err: Error) => setBanner(err.message),
  });

  const expireMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ releasedCount: number }>('/inventory/expire-reservations', { method: 'POST', token }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['wh-inventory'] });
      setBanner(`Released ${res.data?.releasedCount ?? 0} expired stock reservations.`);
    },
    onError: (err: Error) => setBanner(err.message),
  });

  const shipMutation = useMutation({
    mutationFn: (orderId: string) =>
      apiRequest(`/orders/${orderId}/ship`, { method: 'POST', token, body: JSON.stringify({}) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['wh-orders'] });
      setBanner('Shipment label generated & order marked shipped.');
    },
    onError: (err: Error) => setBanner(err.message),
  });

  const deliverMutation = useMutation({
    mutationFn: (orderId: string) =>
      apiRequest(`/orders/${orderId}/transition`, {
        method: 'POST',
        token,
        body: JSON.stringify({ status: 'delivered' }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['wh-orders'] });
      setBanner('Order marked delivered.');
    },
    onError: (err: Error) => setBanner(err.message),
  });

  const allBalances = inventoryQuery.data?.data ?? [];
  const balances = selectedWh ? allBalances.filter((b) => b.warehouseId === selectedWh) : allBalances;
  const lowStockCount = allBalances.filter((b) => b.available <= 5).length;
  const totalReserved = allBalances.reduce((sum, b) => sum + b.reserved, 0);

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Warehouse className="h-6 w-6 text-brand-600" />
              <h1 className="text-2xl font-extrabold text-slate-900">Warehouse Inventory &amp; Fulfillment</h1>
            </div>
            <p className="mt-1 text-xs text-slate-600">
              Monitor multi-hub stock balances, release expired reservations, and fulfill confirmed orders.
            </p>
          </div>
          {authorized && (
            <button
              type="button"
              onClick={() => expireMutation.mutate()}
              disabled={expireMutation.isPending}
              className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <Clock className="h-4 w-4" />
              Expire Stale Reservations
            </button>
          )}
        </div>

        {!authorized ? (
          <section className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xs">
            <p className="text-sm font-semibold text-slate-900">
              Select <strong>Warehouse Operator</strong> or <strong>Admin</strong> in Demo Sign In above to access warehouse operations.
            </p>
          </section>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <p className="text-xs font-medium text-slate-500">Tracked SKU Balances</p>
                <p className="mt-1 text-2xl font-extrabold text-slate-900">{allBalances.length}</p>
              </div>
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 shadow-xs">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-amber-800">
                  <AlertTriangle className="h-4 w-4" /> Low Stock Alerts (&le;5)
                </p>
                <p className="mt-1 text-2xl font-extrabold text-amber-950">{lowStockCount}</p>
              </div>
              <div className="rounded-2xl border border-indigo-200 bg-indigo-50 p-4 shadow-xs">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-indigo-800">
                  <PackageCheck className="h-4 w-4" /> Active Reserved Units
                </p>
                <p className="mt-1 text-2xl font-extrabold text-indigo-950">{totalReserved}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-7">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-slate-900">Multi-Warehouse Stock Ledger</h2>
                  <select
                    aria-label="Filter by warehouse"
                    value={selectedWh}
                    onChange={(e) => setSelectedWh(e.target.value)}
                    className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium"
                  >
                    <option value="">All Warehouses</option>
                    {(warehousesQuery.data?.data ?? []).map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name} ({w.code})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="mt-4 max-h-[460px] space-y-2 overflow-y-auto pr-1">
                  {balances.map((bal) => (
                    <div
                      key={bal.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-slate-900">
                          {bal.productTitle}{' '}
                          <span className="font-mono text-slate-500">({bal.skuCode})</span>
                        </p>
                        <p className="mt-0.5 text-slate-600">
                          On Hand: <strong>{bal.onHand}</strong> • Reserved: <strong>{bal.reserved}</strong> •
                          Available:{' '}
                          <strong className={bal.available <= 5 ? 'text-amber-700' : 'text-emerald-700'}>
                            {bal.available}
                          </strong>
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={restockMutation.isPending}
                        onClick={() => restockMutation.mutate(bal)}
                        className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-slate-900 px-3 py-1.5 font-semibold text-white hover:bg-slate-800"
                      >
                        <RefreshCw className="h-3.5 w-3.5" /> +10
                      </button>
                    </div>
                  ))}
                </div>
              </section>

              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-5">
                <div className="flex items-center gap-2">
                  <Truck className="h-4 w-4 text-brand-600" />
                  <h2 className="text-sm font-bold text-slate-900">Fulfillment &amp; Dispatch Queue</h2>
                </div>
                <div className="mt-4 max-h-[460px] space-y-3 overflow-y-auto">
                  {(ordersQuery.data?.data ?? []).map((order) => (
                    <div key={order.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-bold text-slate-900">{order.id}</span>
                        <span className="rounded-full bg-white px-2.5 py-0.5 font-semibold uppercase text-slate-700 shadow-xs">
                          {order.status}
                        </span>
                      </div>
                      <p className="mt-1 text-slate-600">
                        {order.items.length} item(s) • Total ${(order.totalCents / 100).toFixed(2)}
                      </p>
                      <div className="mt-2.5 flex flex-wrap gap-2">
                        {(order.status === 'confirmed' || order.status === 'picking') && (
                          <button
                            type="button"
                            onClick={() => shipMutation.mutate(order.id)}
                            className="rounded-lg bg-brand-600 px-3 py-1.5 font-semibold text-white hover:bg-brand-700"
                          >
                            Create Shipment Label
                          </button>
                        )}
                        {order.status === 'shipped' && (
                          <button
                            type="button"
                            onClick={() => deliverMutation.mutate(order.id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-700"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" /> Mark Delivered
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}
