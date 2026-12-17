'use client';

import React, { useRef, useState } from 'react';
import { Bot, CheckCircle2, RotateCcw, Send, ShieldAlert, Sparkles, Square, ThumbsDown, ThumbsUp, X } from 'lucide-react';
import { useAuth } from '@/components/Providers';
import { apiRequest, streamAiQuery } from '@/lib/apiClient';

interface Citation {
  id: string;
  sourceType: string;
  sourceId: string;
  score: number;
  snippet: string;
}

interface ChatTurn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  correlationId?: string;
  citations?: Citation[];
  degraded?: boolean;
  feedbackSent?: 'up' | 'down';
}

const QUICK_PROMPTS = [
  'What is the 30-day return policy?',
  'Compare wireless keyboards in stock',
  'Tell me about Lumen ANC headphones',
];

export function AiAssistantDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { token, user } = useAuth();
  const [input, setInput] = useState('');
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [streaming, setStreaming] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [correctionText, setCorrectionText] = useState('');
  const abortRef = useRef<AbortController | null>(null);

  if (!open) return null;

  async function submitQuery(query: string) {
    if (!query.trim() || !token) return;
    setErrorMsg(null);
    const cleaned = query.trim();
    setInput('');

    const userTurnId = `u-${Date.now()}`;
    const assistantTurnId = `a-${Date.now()}`;
    setTurns((prev) => [
      ...prev,
      { id: userTurnId, role: 'user', text: cleaned },
      { id: assistantTurnId, role: 'assistant', text: '' },
    ]);

    const controller = new AbortController();
    abortRef.current = controller;
    setStreaming(true);

    try {
      await streamAiQuery({
        query: cleaned,
        token,
        signal: controller.signal,
        onToken: (chunk) => {
          setTurns((prev) =>
            prev.map((t) => (t.id === assistantTurnId ? { ...t, text: t.text + chunk } : t))
          );
        },
        onDone: (meta) => {
          setTurns((prev) =>
            prev.map((t) =>
              t.id === assistantTurnId
                ? { ...t, correlationId: meta.correlationId, citations: meta.citations, degraded: meta.degraded }
                : t
            )
          );
        },
      });
    } catch (err) {
      if ((err as Error).name === 'AbortError') {
        setTurns((prev) =>
          prev.map((t) => (t.id === assistantTurnId ? { ...t, text: t.text + ' [Cancelled]' } : t))
        );
      } else {
        setErrorMsg((err as Error).message || 'AI assistant unavailable. Standard catalog & order tools remain active.');
      }
    } finally {
      setStreaming(false);
      abortRef.current = null;
    }
  }

  function handleAsk(e: React.FormEvent) {
    e.preventDefault();
    void submitQuery(input);
  }

  function handleCancel() {
    abortRef.current?.abort();
  }

  async function sendFeedback(correlationId: string, turnId: string, helpful: boolean) {
    if (!token) return;
    await apiRequest('/ai/feedback', {
      method: 'POST',
      token,
      body: JSON.stringify({
        correlationId,
        helpful,
        correction: !helpful && correctionText.trim() ? correctionText.trim() : undefined,
      }),
    });
    setTurns((prev) =>
      prev.map((t) => (t.id === turnId ? { ...t, feedbackSent: helpful ? 'up' : 'down' } : t))
    );
    setCorrectionText('');
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/30 backdrop-blur-xs">
      <aside
        aria-label="MarketSphere AI Assistant"
        className="flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-2xl animate-fade-in"
      >
        <div className="flex items-center justify-between border-b border-slate-200 bg-gradient-to-r from-brand-900 to-brand-700 px-5 py-4 text-white">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15">
              <Bot className="h-5 w-5 text-white" />
            </div>
            <div>
              <h2 className="text-sm font-bold">MarketSphere AI Shopping Assistant</h2>
              <p className="text-xs text-indigo-100">
                {user ? `Scoped to ${user.role} (${user.email})` : 'Sign in to ask grounded questions'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            {turns.length > 0 && (
              <button
                type="button"
                onClick={() => setTurns([])}
                aria-label="Clear conversation"
                className="rounded-lg p-1.5 text-indigo-100 hover:bg-white/15"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close AI Assistant"
              className="rounded-lg p-1.5 text-indigo-100 hover:bg-white/15"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          {turns.length === 0 && (
            <div className="space-y-3">
              <div className="rounded-xl border border-indigo-100 bg-indigo-50/70 p-4 text-xs text-slate-700">
                <p className="flex items-center gap-1.5 font-semibold text-indigo-950">
                  <Sparkles className="h-3.5 w-3.5 text-brand-600" />
                  Grounded Retrieval &amp; Role Isolation Active
                </p>
                <p className="mt-1 leading-relaxed">
                  Ask about any of our 32 products, return policies, or order guidance. Every answer cites verified catalog/policy records and blocks prompt injection.
                </p>
              </div>
              {token && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Suggested Questions</p>
                  <div className="flex flex-wrap gap-2">
                    {QUICK_PROMPTS.map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => void submitQuery(q)}
                        className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:border-brand-600 hover:text-brand-700"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {turns.map((turn) => (
            <div
              key={turn.id}
              className={`rounded-2xl p-3.5 text-sm ${
                turn.role === 'user'
                  ? 'ml-10 bg-brand-600 text-white shadow-xs'
                  : 'mr-4 border border-slate-200 bg-slate-50 text-slate-800'
              }`}
            >
              <p className="whitespace-pre-wrap leading-relaxed">{turn.text || (streaming ? 'Thinking...' : '')}</p>

              {turn.degraded && (
                <p className="mt-2 flex items-center gap-1 text-xs text-amber-700">
                  <ShieldAlert className="h-3.5 w-3.5" /> Deterministic fallback active (upstream LLM unavailable)
                </p>
              )}

              {turn.citations && turn.citations.length > 0 && (
                <div className="mt-2.5 border-t border-slate-200 pt-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Verified Sources</p>
                  <ul className="mt-1 space-y-1">
                    {turn.citations.map((c) => (
                      <li key={c.id} className="rounded-lg bg-white px-2.5 py-1.5 text-xs text-slate-600 shadow-xs">
                        <span className="font-mono font-semibold text-slate-800">{c.id}</span> ({c.score}) — {c.snippet}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {turn.role === 'assistant' && turn.correlationId && (
                <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-slate-200 pt-2 text-xs text-slate-500">
                  <span>Helpful?</span>
                  <button
                    type="button"
                    aria-label="Mark helpful"
                    disabled={Boolean(turn.feedbackSent)}
                    onClick={() => sendFeedback(turn.correlationId!, turn.id, true)}
                    className="rounded p-1 hover:bg-slate-200 disabled:opacity-40"
                  >
                    <ThumbsUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Mark unhelpful"
                    disabled={Boolean(turn.feedbackSent)}
                    onClick={() => sendFeedback(turn.correlationId!, turn.id, false)}
                    className="rounded p-1 hover:bg-slate-200 disabled:opacity-40"
                  >
                    <ThumbsDown className="h-3.5 w-3.5" />
                  </button>
                  {turn.feedbackSent && (
                    <span className="flex items-center gap-1 text-emerald-700">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Feedback recorded
                    </span>
                  )}
                </div>
              )}
            </div>
          ))}

          {errorMsg && (
            <div role="alert" className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
              {errorMsg}
            </div>
          )}
        </div>

        <form onSubmit={handleAsk} className="border-t border-slate-200 bg-slate-50 p-3.5">
          <div className="mb-2">
            <input
              type="text"
              value={correctionText}
              onChange={(e) => setCorrectionText(e.target.value)}
              placeholder="Optional correction note before thumbs-down..."
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700"
            />
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={!token || streaming}
              placeholder={token ? 'Ask about products, stock, return policy...' : 'Sign in first to chat'}
              className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
            />
            {streaming ? (
              <button
                type="button"
                onClick={handleCancel}
                aria-label="Cancel response"
                className="inline-flex items-center gap-1 rounded-xl bg-rose-600 px-3 py-2 text-sm font-medium text-white hover:bg-rose-700"
              >
                <Square className="h-4 w-4" /> Stop
              </button>
            ) : (
              <button
                type="submit"
                disabled={!token || !input.trim()}
                aria-label="Send AI prompt"
                className="inline-flex items-center gap-1 rounded-xl bg-brand-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
              </button>
            )}
          </div>
        </form>
      </aside>
    </div>
  );
}
