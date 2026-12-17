'use client';

import React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Activity, AlertTriangle, CheckCircle2, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/components/Providers';
import { apiRequest } from '@/lib/apiClient';

interface SellerListItem {
  id: string;
  storeName: string;
  legalName: string;
  supportEmail: string;
  status: 'pending' | 'approved' | 'suspended' | 'rejected';
  commissionBps: number;
}

interface ReturnListItem {
  id: string;
  orderId: string;
  reason: string;
  status: string;
  refundAmountCents: number;
}

interface ObservabilityDto {
  aiEnabled: boolean;
  activePromptVersion: string;
  availablePromptVersions: string[];
  provider: string;
  model: string;
  dailyBudgetUsd: number;
  totalCostUsd: number;
  totalRequests: number;
  fallbackCount: number;
  blockedSecurityCount: number;
  avgLatencyMs: number;
  recentLogs: Array<{
    id: string;
    correlationId: string;
    userRole: string;
    promptVersion: string;
    status: string;
    latencyMs: number;
  }>;
  recentAuditEvents: Array<{
    id: string;
    action: string;
    actorRole: string;
    resourceType: string;
    resourceId: string;
    createdAt: string;
  }>;
}

export function AdminPortalPanel({ onNotify }: { onNotify: (msg: string) => void }) {
  const { token, user } = useAuth();
  const queryClient = useQueryClient();

  const isPrivileged = Boolean(token && (user?.role === 'admin' || user?.role === 'support_agent'));
  const isAdmin = Boolean(token && user?.role === 'admin');

  const sellersQuery = useQuery({
    queryKey: ['admin-sellers', user?.id],
    enabled: isPrivileged,
    queryFn: () => apiRequest<SellerListItem[]>('/sellers', { token }),
  });

  const obsQuery = useQuery({
    queryKey: ['admin-ai-observability', user?.id],
    enabled: isPrivileged,
    queryFn: () => apiRequest<ObservabilityDto>('/ai/observability', { token }),
  });

  const returnsQuery = useQuery({
    queryKey: ['admin-returns', user?.id],
    enabled: isPrivileged,
    queryFn: () => apiRequest<ReturnListItem[]>('/returns', { token }),
  });

  const returnDecisionMutation = useMutation({
    mutationFn: ({ id, approve }: { id: string; approve: boolean }) =>
      apiRequest(`/returns/${id}/decide`, {
        method: 'POST',
        token,
        body: JSON.stringify({ approve, idempotencyKey: `ui-refund-${id}` }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-returns'] });
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      onNotify('Return decision processed.');
    },
    onError: (err: Error) => onNotify(err.message),
  });

  const sellerAction = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'approve' | 'suspend' }) =>
      apiRequest(`/sellers/${id}/${action}`, { method: 'POST', token }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-sellers'] });
      queryClient.invalidateQueries({ queryKey: ['admin-ai-observability'] });
      onNotify('Seller status updated.');
    },
    onError: (err: Error) => onNotify(err.message),
  });

  const aiConfigMutation = useMutation({
    mutationFn: (payload: { enabled?: boolean; promptVersion?: string; forceProviderFailure?: boolean }) =>
      apiRequest('/ai/admin/config', {
        method: 'POST',
        token,
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-ai-observability'] });
      onNotify('AI runtime configuration updated.');
    },
    onError: (err: Error) => onNotify(err.message),
  });

  const expireReservationsMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ releasedCount: number }>('/inventory/expire-reservations', {
        method: 'POST',
        token,
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['products'] });
      onNotify(`Released ${res.data?.releasedCount ?? 0} expired stock reservations.`);
    },
    onError: (err: Error) => onNotify(err.message),
  });

  if (!isPrivileged) {
    return (
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-brand-600" />
          <h2 className="text-base font-semibold">Admin Governance, Incident Kill-Switch & AI Observability</h2>
        </div>
        <p className="mt-2 text-sm text-slate-600">
          Select <strong>Admin</strong> or <strong>Support Agent</strong> from the Demo Sign In selector above to approve sellers, inspect AI observability, toggle kill-switches, and simulate provider outages.
        </p>
      </section>
    );
  }

  const obs = obsQuery.data?.data;

  return (
    <div className="space-y-6">
      {obs && (
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Activity className="h-5 w-5 text-brand-600" />
              <h2 className="text-base font-semibold text-slate-900">AI Observability & Incident Controls</h2>
            </div>
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700">
              Provider: {obs.provider} ({obs.model}) • Prompt: {obs.activePromptVersion}
            </span>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
            <div className="rounded-lg bg-slate-50 p-3">
              <p className="text-xs text-slate-500">AI Requests</p>
              <p className="mt-1 text-lg font-bold text-slate-900">{obs.totalRequests}</p>
            </div>
            <div className="rounded-lg bg-slate-50 p-3">
              <p className="text-xs text-slate-500">Avg Latency</p>
              <p className="mt-1 text-lg font-bold text-slate-900">{obs.avgLatencyMs} ms</p>
            </div>
            <div className="rounded-lg bg-amber-50 p-3">
              <p className="text-xs text-amber-700">Fallbacks</p>
              <p className="mt-1 text-lg font-bold text-amber-900">{obs.fallbackCount}</p>
            </div>
            <div className="rounded-lg bg-rose-50 p-3">
              <p className="text-xs text-rose-700">Security Blocks</p>
              <p className="mt-1 text-lg font-bold text-rose-900">{obs.blockedSecurityCount}</p>
            </div>
            <div className="rounded-lg bg-slate-50 p-3">
              <p className="text-xs text-slate-500">Spend / Budget</p>
              <p className="mt-1 text-lg font-bold text-slate-900">
                ${obs.totalCostUsd.toFixed(4)} / ${obs.dailyBudgetUsd}
              </p>
            </div>
          </div>

          {isAdmin && (
            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => aiConfigMutation.mutate({ enabled: !obs.aiEnabled })}
                className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium text-white ${
                  obs.aiEnabled ? 'bg-rose-600 hover:bg-rose-700' : 'bg-emerald-600 hover:bg-emerald-700'
                }`}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {obs.aiEnabled ? 'Disable AI (Kill-Switch)' : 'Enable AI'}
              </button>

              <button
                type="button"
                onClick={() => aiConfigMutation.mutate({ forceProviderFailure: true })}
                className="inline-flex items-center gap-1.5 rounded bg-amber-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-700"
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                Simulate Outage
              </button>

              <button
                type="button"
                onClick={() => aiConfigMutation.mutate({ forceProviderFailure: false })}
                className="rounded border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Restore Provider
              </button>

              <select
                aria-label="Active prompt version"
                value={obs.activePromptVersion}
                onChange={(e) => aiConfigMutation.mutate({ promptVersion: e.target.value })}
                className="rounded border border-slate-300 px-2.5 py-1.5 text-xs"
              >
                {obs.availablePromptVersions.map((v) => (
                  <option key={v} value={v}>
                    Prompt {v}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => expireReservationsMutation.mutate()}
                className="rounded border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Expire Stale Reservations
              </button>
            </div>
          )}
        </section>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-slate-900">Marketplace Sellers</h3>
          <div className="mt-3 space-y-2">
            {(sellersQuery.data?.data ?? []).map((seller) => (
              <div key={seller.id} className="flex items-center justify-between rounded-lg border border-slate-200 p-3 text-xs">
                <div>
                  <p className="font-semibold text-slate-900">
                    {seller.storeName} <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px]">{seller.status}</span>
                  </p>
                  <p className="text-slate-500">
                    {seller.legalName} • {(seller.commissionBps / 100).toFixed(2)}% commission
                  </p>
                </div>
                {isAdmin && (
                  <div className="flex gap-2">
                    {seller.status !== 'approved' && (
                      <button
                        type="button"
                        onClick={() => sellerAction.mutate({ id: seller.id, action: 'approve' })}
                        className="rounded bg-emerald-600 px-2.5 py-1 font-medium text-white hover:bg-emerald-700"
                      >
                        Approve
                      </button>
                    )}
                    {seller.status === 'approved' && (
                      <button
                        type="button"
                        onClick={() => sellerAction.mutate({ id: seller.id, action: 'suspend' })}
                        className="rounded border border-rose-300 px-2.5 py-1 font-medium text-rose-700 hover:bg-rose-50"
                      >
                        Suspend
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-slate-900">Support Return & Refund Queue</h3>
          <div className="mt-3 max-h-64 space-y-2 overflow-y-auto">
            {(returnsQuery.data?.data ?? []).map((ret) => (
              <div key={ret.id} className="flex items-center justify-between gap-2 rounded border border-slate-200 p-3 text-xs">
                <div>
                  <p className="font-mono font-semibold text-slate-900">
                    {ret.id} <span className="rounded bg-slate-100 px-1.5 py-0.5 font-sans">{ret.status}</span>
                  </p>
                  <p className="text-slate-600">
                    Order {ret.orderId} • ${(ret.refundAmountCents / 100).toFixed(2)} • {ret.reason}
                  </p>
                </div>
                {ret.status === 'requested' && (
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => returnDecisionMutation.mutate({ id: ret.id, approve: true })}
                      className="rounded bg-emerald-600 px-2.5 py-1 font-medium text-white hover:bg-emerald-700"
                    >
                      Approve Refund
                    </button>
                    <button
                      type="button"
                      onClick={() => returnDecisionMutation.mutate({ id: ret.id, approve: false })}
                      className="rounded border border-rose-300 px-2.5 py-1 font-medium text-rose-700 hover:bg-rose-50"
                    >
                      Reject
                    </button>
                  </div>
                )}
              </div>
            ))}
            {(returnsQuery.data?.data ?? []).length === 0 && (
              <p className="text-xs text-slate-500">No pending or historical return requests.</p>
            )}
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-slate-900">Recent Audit & AI Events</h3>
          <div className="mt-3 max-h-64 space-y-2 overflow-y-auto">
            {(obs?.recentAuditEvents ?? []).map((ev) => (
              <div key={ev.id} className="rounded border border-slate-200 bg-slate-50 p-2.5 text-xs">
                <p className="font-mono font-semibold text-slate-800">
                  {ev.action} <span className="font-normal text-slate-500">by {ev.actorRole}</span>
                </p>
                <p className="text-slate-600">
                  {ev.resourceType}: {ev.resourceId}
                </p>
              </div>
            ))}
            {(obs?.recentAuditEvents ?? []).length === 0 && (
              <p className="text-xs text-slate-500">No audit events recorded yet.</p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
