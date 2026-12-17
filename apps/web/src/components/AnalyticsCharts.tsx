'use client';

import React from 'react';

const PALETTE = ['#4f46e5', '#059669', '#0284c7', '#d97706', '#7c3aed', '#e11d48'];

export function CategoryRevenueChart({
  data,
  title = 'Revenue by Category',
}: {
  data: Array<{ category: string; revenueCents: number; units?: number }>;
  title?: string;
}) {
  const maxCents = Math.max(1, ...data.map((d) => d.revenueCents));

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <h3 className="text-sm font-bold text-slate-900">{title}</h3>
      {data.length === 0 ? (
        <p className="mt-4 text-xs text-slate-500">No completed order revenue recorded yet.</p>
      ) : (
        <div className="mt-4 space-y-3">
          {data.map((row, idx) => {
            const pct = Math.max(6, Math.round((row.revenueCents / maxCents) * 100));
            const color = PALETTE[idx % PALETTE.length];
            return (
              <div key={row.category} className="space-y-1 text-xs">
                <div className="flex items-center justify-between font-medium">
                  <span className="text-slate-700">{row.category}</span>
                  <span className="font-bold text-slate-900">
                    ${(row.revenueCents / 100).toFixed(2)}
                    {row.units !== undefined ? ` (${row.units} units)` : ''}
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{ width: `${pct}%`, backgroundColor: color }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function OrderStatusDonutChart({
  data,
  title = 'Order Status Distribution',
}: {
  data: Array<{ status: string; count: number }>;
  title?: string;
}) {
  const total = data.reduce((sum, d) => sum + d.count, 0);
  const radius = 42;
  const circumference = 2 * Math.PI * radius;

  let offsetAcc = 0;
  const segments = data.map((d, idx) => {
    const frac = total > 0 ? d.count / total : 0;
    const length = frac * circumference;
    const seg = {
      ...d,
      color: PALETTE[idx % PALETTE.length],
      dashArray: `${length} ${circumference - length}`,
      dashOffset: -offsetAcc,
    };
    offsetAcc += length;
    return seg;
  });

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <h3 className="text-sm font-bold text-slate-900">{title}</h3>
      {total === 0 ? (
        <p className="mt-4 text-xs text-slate-500">No orders available for distribution chart.</p>
      ) : (
        <div className="mt-4 flex flex-wrap items-center gap-6">
          <svg viewBox="0 0 120 120" className="h-32 w-32 shrink-0" role="img" aria-label={title}>
            <circle cx="60" cy="60" r={radius} fill="none" stroke="#e2e8f0" strokeWidth="16" />
            {segments.map((seg) => (
              <circle
                key={seg.status}
                cx="60"
                cy="60"
                r={radius}
                fill="none"
                stroke={seg.color}
                strokeWidth="16"
                strokeDasharray={seg.dashArray}
                strokeDashoffset={seg.dashOffset}
                transform="rotate(-90 60 60)"
              />
            ))}
            <text x="60" y="57" textAnchor="middle" className="fill-slate-900 text-base font-extrabold">
              {total}
            </text>
            <text x="60" y="72" textAnchor="middle" className="fill-slate-500 text-[9px] font-semibold">
              ORDERS
            </text>
          </svg>

          <div className="flex-1 space-y-2 text-xs">
            {segments.map((seg) => (
              <div key={seg.status} className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: seg.color }} />
                  <span className="capitalize text-slate-700">{seg.status.replace('_', ' ')}</span>
                </div>
                <span className="font-bold text-slate-900">{seg.count}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
