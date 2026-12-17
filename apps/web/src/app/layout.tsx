import type { Metadata } from 'next';
import { Providers } from '@/components/Providers';
import './globals.css';

export const metadata: Metadata = {
  title: 'MarketSphere — Curated Multi-Vendor Tech & Lifestyle Commerce',
  description:
    'Commercial-grade multi-vendor marketplace with atomic inventory reservations, multi-role dashboards, and grounded AI shopping assistant.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-900">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
