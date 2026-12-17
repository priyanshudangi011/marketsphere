import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MarketplaceWorkspace } from '../src/components/MarketplaceWorkspace';
import { Providers } from '../src/components/Providers';

describe('MarketSphere Storefront & AI Drawer UI', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders products from catalog API and opens AI assistant drawer', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          success: true,
          requestId: 'req-1',
          data: [
            {
              id: 'prd-1',
              title: 'Apex Tactile 75 Mechanical Keyboard',
              description: 'Hot-swappable 75% keyboard',
              category: 'Electronics',
              brand: 'Apex Gear',
              sellerName: 'Apex Gear Co.',
              minPriceCents: 14900,
              skus: [
                { id: 'sku-1', skuCode: 'APX-1', title: 'Charcoal', priceCents: 14900, availableStock: 5 },
              ],
            },
          ],
        }),
      })
    );

    render(
      <Providers>
        <MarketplaceWorkspace />
      </Providers>
    );

    await waitFor(() => {
      expect(screen.getByText('Apex Tactile 75 Mechanical Keyboard')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /AI Assistant/i }));
    expect(screen.getByRole('complementary', { name: /MarketSphere AI Assistant/i })).toBeInTheDocument();
  });

  it('displays safe error banner when catalog API fails without crashing UI', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 503,
        json: async () => ({
          success: false,
          requestId: 'req-err',
          error: { code: 'SERVICE_UNAVAILABLE', message: 'Backend temporarily unavailable.' },
        }),
      })
    );

    render(
      <Providers>
        <MarketplaceWorkspace />
      </Providers>
    );

    await waitFor(() => {
      expect(screen.getByText(/Backend temporarily unavailable/i)).toBeInTheDocument();
    });
  });

  it('switches across Orders, Seller, and Admin workspace tabs safely', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ success: true, requestId: 'req-tabs', data: [] }),
      })
    );

    render(
      <Providers>
        <MarketplaceWorkspace />
      </Providers>
    );

    fireEvent.click(screen.getByRole('button', { name: 'seller' }));
    expect(screen.getByText(/Seller Catalog, Inventory & Settlements/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'admin' }));
    expect(screen.getByText(/Admin Governance, Incident Kill-Switch & AI Observability/i)).toBeInTheDocument();
  });
});
