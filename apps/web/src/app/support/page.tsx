'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, LifeBuoy, RotateCcw } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { useAuth } from '@/components/Providers';
import { apiRequest } from '@/lib/apiClient';
import type { SupportTicketDto } from '@/lib/types';

interface ReturnListItem {
  id: string;
  orderId: string;
  reason: string;
  status: string;
  refundAmountCents: number;
}

export default function SupportDashboardPage() {
  const { token, user, setBanner } = useAuth();
  const queryClient = useQueryClient();
  const [resolutionNotes, setResolutionNotes] = useState<Record<string, string>>({});

  const authorized = Boolean(token && (user?.role === 'support_agent' || user?.role === 'admin'));

  const ticketsQuery = useQuery({
    queryKey: ['support-tickets', user?.id],
    enabled: authorized,
    queryFn: () => apiRequest<SupportTicketDto[]>('/support/tickets', { token }),
  });

  const returnsQuery = useQuery({
    queryKey: ['support-returns', user?.id],
    enabled: authorized,
    queryFn: () => apiRequest<ReturnListItem[]>('/returns', { token }),
  });

  const resolveTicketMutation = useMutation({
    mutationFn: ({ id, status, resolutionNote }: { id: string; status: 'in_progress' | 'resolved'; resolutionNote: string }) =>
      apiRequest(`/support/tickets/${id}/resolve`, {
        method: 'POST',
        token,
        body: JSON.stringify({ status, resolutionNote }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['support-tickets'] });
      setBanner('Support ticket updated.');
    },
    onError: (err: Error) => setBanner(err.message),
  });

  const returnDecisionMutation = useMutation({
    mutationFn: ({ id, approve }: { id: string; approve: boolean }) =>
      apiRequest(`/returns/${id}/decide`, {
        method: 'POST',
        token,
        body: JSON.stringify({ approve, idempotencyKey: `support-refund-${id}` }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['support-returns'] });
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      setBanner('Return & refund decision recorded idempotently.');
    },
    onError: (err: Error) => setBanner(err.message),
  });

  const tickets = ticketsQuery.data?.data ?? [];
  const returns = returnsQuery.data?.data ?? [];

  return (
    <AppShell>
      <div className="space-y-6">
        <div>
          <div className="flex items-center gap-2">
            <LifeBuoy className="h-6 w-6 text-brand-600" />
            <h1 className="text-2xl font-extrabold text-slate-900">Support Tickets, Returns &amp; Refunds</h1>
          </div>
          <p className="mt-1 text-xs text-slate-600">
            Resolve customer &amp; seller inquiries and approve idempotent sandbox refunds.
          </p>
        </div>

        {!authorized ? (
          <section className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xs">
            <p className="text-sm font-semibold text-slate-900">
              Select <strong>Support Agent</strong> or <strong>Admin</strong> in Demo Sign In above to manage tickets and refunds.
            </p>
          </section>
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-7">
              <h2 className="text-sm font-bold text-slate-900">Customer &amp; Seller Support Queue ({tickets.length})</h2>
              <div className="mt-4 space-y-3">
                {tickets.map((t) => (
                  <article key={t.id} className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono font-bold text-slate-900">{t.id}</span>
                      <div className="flex items-center gap-1.5">
                        <span className="rounded-full bg-white px-2.5 py-0.5 font-semibold uppercase text-slate-700">
                          {t.priority}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 font-semibold uppercase ${
                            t.status === 'resolved'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {t.status}
                        </span>
                      </div>
                    </div>
                    <h3 className="mt-2 text-sm font-bold text-slate-900">{t.subject}</h3>
                    <p className="mt-1 text-slate-600">{t.message}</p>
                    <p className="mt-1 text-[11px] text-slate-500">
                      From: {t.userEmail} {t.orderId ? `• Order: ${t.orderId}` : ''}
                    </p>

                    {t.status !== 'resolved' ? (
                      <div className="mt-3 flex flex-wrap gap-2">
                        <input
                          type="text"
                          value={resolutionNotes[t.id] ?? ''}
                          onChange={(e) => setResolutionNotes((prev) => ({ ...prev, [t.id]: e.target.value }))}
                          placeholder="Resolution note..."
                          className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            resolveTicketMutation.mutate({
                              id: t.id,
                              status: 'resolved',
                              resolutionNote: resolutionNotes[t.id]?.trim() || 'Resolved by Support Agent.',
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-700"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" /> Resolve Ticket
                        </button>
                      </div>
                    ) : (
                      t.resolutionNote && (
                        <p className="mt-2 rounded bg-emerald-50 px-2.5 py-1.5 text-emerald-900">
                          Resolution: {t.resolutionNote}
                        </p>
                      )
                    )}
                  </article>
                ))}
              </div>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-5 lg:self-start">
              <div className="flex items-center gap-2">
                <RotateCcw className="h-4 w-4 text-brand-600" />
                <h2 className="text-sm font-bold text-slate-900">Return &amp; Refund Queue ({returns.length})</h2>
              </div>
              <div className="mt-4 space-y-3">
                {returns.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No return requests yet. Customers can trigger an AI Return Proposal from the Orders page.
                  </p>
                ) : (
                  returns.map((ret) => (
                    <div key={ret.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-bold text-slate-900">{ret.id}</span>
                        <span className="rounded-full bg-white px-2 py-0.5 font-semibold uppercase text-slate-700">
                          {ret.status}
                        </span>
                      </div>
                      <p className="mt-1 text-slate-700">
                        Order {ret.orderId} • <strong>${(ret.refundAmountCents / 100).toFixed(2)}</strong>
                      </p>
                      <p className="mt-0.5 text-slate-600">{ret.reason}</p>
                      {ret.status === 'requested' && (
                        <div className="mt-3 flex gap-2">
                          <button
                            type="button"
                            onClick={() => returnDecisionMutation.mutate({ id: ret.id, approve: true })}
                            className="rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-700"
                          >
                            Approve Refund
                          </button>
                          <button
                            type="button"
                            onClick={() => returnDecisionMutation.mutate({ id: ret.id, approve: false })}
                            className="rounded-lg border border-rose-300 bg-white px-3 py-1.5 font-semibold text-rose-700 hover:bg-rose-50"
                          >
                            Reject
                          </button>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        )}
      </div>
    </AppShell>
  );
}
