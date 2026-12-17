'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, LifeBuoy, Truck, User } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { useAuth } from '@/components/Providers';
import { apiRequest } from '@/lib/apiClient';
import type { OrderDto } from '@/lib/types';

const STATUS_STEPS = ['pending_payment', 'confirmed', 'picking', 'shipped', 'delivered'];

export default function OrdersAccountPage() {
  const { token, user, setBanner } = useAuth();
  const queryClient = useQueryClient();
  const [pendingAgentRun, setPendingAgentRun] = useState<{ id: string; summary: string } | null>(null);
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketMsg, setTicketMsg] = useState('');

  const ordersQuery = useQuery({
    queryKey: ['orders', user?.id],
    enabled: Boolean(token),
    queryFn: () => apiRequest<OrderDto[]>('/orders', { token }),
  });

  const captureOrderSandbox = useMutation({
    mutationFn: (orderId: string) => apiRequest(`/orders/${orderId}/capture-sandbox`, { method: 'POST', token }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      setBanner('Sandbox payment captured and stock committed.');
    },
    onError: (err: Error) => setBanner(err.message),
  });

  const createTicket = useMutation({
    mutationFn: () =>
      apiRequest('/support/tickets', {
        method: 'POST',
        token,
        body: JSON.stringify({
          subject: ticketSubject,
          message: ticketMsg,
          category: 'delivery',
          priority: 'medium',
        }),
      }),
    onSuccess: () => {
      setTicketSubject('');
      setTicketMsg('');
      setBanner('Support ticket created and queued for Support Agent.');
    },
    onError: (err: Error) => setBanner(err.message),
  });

  async function startAgentReturn(orderId: string, orderItemId: string) {
    if (!token) return;
    const res = await apiRequest<{ id: string; proposedAction: { summary: string } }>(
      '/ai/agent/return-assistant',
      {
        method: 'POST',
        token,
        body: JSON.stringify({
          orderId,
          orderItemId,
          reason: 'Customer requested return via order tracking portal',
          idempotencyKey: `agent-ui-${orderId}-${orderItemId}`,
        }),
      }
    );
    if (res.data) setPendingAgentRun({ id: res.data.id, summary: res.data.proposedAction.summary });
  }

  async function decideAgentReturn(approved: boolean) {
    if (!token || !pendingAgentRun) return;
    await apiRequest('/ai/agent/approve', {
      method: 'POST',
      token,
      body: JSON.stringify({ workflowRunId: pendingAgentRun.id, approved }),
    });
    setBanner(approved ? 'Agent return proposal approved & executed.' : 'Agent return proposal rejected.');
    setPendingAgentRun(null);
    queryClient.invalidateQueries({ queryKey: ['orders'] });
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900">Account &amp; Order Tracking</h1>
            <p className="text-xs text-slate-600">
              Track live order fulfillment stages, capture sandbox payments, or launch the Human-Approved AI Return Agent.
            </p>
          </div>
          {user && (
            <div className="flex items-center gap-2.5 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-xs shadow-xs">
              <User className="h-4 w-4 text-brand-600" />
              <div>
                <p className="font-bold text-slate-900">{user.fullName}</p>
                <p className="text-slate-500">
                  {user.email} • {user.role}
                </p>
              </div>
            </div>
          )}
        </div>

        {pendingAgentRun && (
          <div
            role="dialog"
            aria-label="Human approval required"
            className="rounded-2xl border border-amber-300 bg-amber-50 p-5 shadow-sm"
          >
            <h2 className="text-sm font-bold text-amber-950">Human Approval Required (Bounded Return Agent)</h2>
            <p className="mt-1 text-sm text-amber-900">{pendingAgentRun.summary}</p>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={() => decideAgentReturn(true)}
                className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                Approve &amp; Execute
              </button>
              <button
                type="button"
                onClick={() => decideAgentReturn(false)}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700"
              >
                Reject
              </button>
            </div>
          </div>
        )}

        {!token ? (
          <section className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xs">
            <Truck className="mx-auto h-8 w-8 text-slate-400" />
            <p className="mt-2 text-sm font-semibold text-slate-900">Sign in to view your account &amp; orders</p>
          </section>
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <section className="space-y-4 lg:col-span-8">
              {(ordersQuery.data?.data ?? []).length === 0 && (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
                  No orders found for this account yet.
                </div>
              )}
              {(ordersQuery.data?.data ?? []).map((order) => {
                const currentIdx = STATUS_STEPS.indexOf(order.status);
                return (
                  <article key={order.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                      <div>
                        <span className="font-mono text-sm font-bold text-slate-900">{order.id}</span>
                        <p className="text-[11px] text-slate-500">
                          Placed {new Date(order.createdAt).toLocaleString()}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold uppercase text-brand-700">
                          {order.status}
                        </span>
                        <span className="text-base font-extrabold text-slate-900">
                          ${(order.totalCents / 100).toFixed(2)}
                        </span>
                      </div>
                    </div>

                    {currentIdx >= 0 && (
                      <div className="mt-4 grid grid-cols-5 gap-1.5 text-center text-[10px] font-semibold">
                        {STATUS_STEPS.map((st, idx) => (
                          <div key={st}>
                            <div
                              className={`h-1.5 rounded-full ${
                                idx <= currentIdx ? 'bg-brand-600' : 'bg-slate-200'
                              }`}
                            />
                            <p className={`mt-1 capitalize ${idx <= currentIdx ? 'text-brand-700' : 'text-slate-400'}`}>
                              {st.replace('_', ' ')}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="mt-4 flex flex-wrap gap-2">
                      {order.status === 'pending_payment' &&
                        (user?.role === 'customer' || user?.role === 'admin') && (
                          <button
                            type="button"
                            onClick={() => captureOrderSandbox.mutate(order.id)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Confirm Sandbox Payment
                          </button>
                        )}
                      {order.items[0] && (order.status === 'delivered' || order.status === 'shipped') && (
                        <button
                          type="button"
                          onClick={() => startAgentReturn(order.id, order.items[0].id)}
                          className="rounded-xl border border-brand-600 px-3.5 py-2 text-xs font-semibold text-brand-700 hover:bg-brand-50"
                        >
                          Start AI Return Proposal (Human-Approved)
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </section>

            <aside className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-4 lg:self-start">
              <div className="flex items-center gap-2">
                <LifeBuoy className="h-5 w-5 text-brand-600" />
                <h2 className="text-sm font-bold text-slate-900">Need Help? Open Support Ticket</h2>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  createTicket.mutate();
                }}
                className="mt-3 space-y-3"
              >
                <input
                  required
                  minLength={4}
                  value={ticketSubject}
                  onChange={(e) => setTicketSubject(e.target.value)}
                  placeholder="Subject (e.g. Delivery address update)"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
                <textarea
                  required
                  minLength={8}
                  rows={3}
                  value={ticketMsg}
                  onChange={(e) => setTicketMsg(e.target.value)}
                  placeholder="Describe your issue..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  disabled={createTicket.isPending}
                  className="w-full rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  {createTicket.isPending ? 'Submitting...' : 'Submit Support Ticket'}
                </button>
              </form>
            </aside>
          </div>
        )}
      </div>
    </AppShell>
  );
}
