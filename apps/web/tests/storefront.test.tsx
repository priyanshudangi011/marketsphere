import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MarketplaceWorkspace } from '../src/components/MarketplaceWorkspace';
import { Providers } from '../src/components/Providers';

vi.mock('next/navigation', () => ({
  usePathname: () => '/',
}));

describe('MarketSphere Commercial Storefront & AI Drawer UI', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders products, opens AI assistant drawer, and opens slide-over cart drawer', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          success: true,
          requestId: 'req-1',
          data: [
            {
              id: 'prd-keyb-1',
              sellerId: 'sel-apex-1',
              title: 'Apex Tactile 75 Mechanical Keyboard',
              slug: 'apex-tactile-75-keyboard',
              description: 'Hot-swappable 75% keyboard',
              category: 'Electronics',
              brand: 'Apex Gear',
              imageUrl: '/products/prd-keyb-1.svg',
              badge: 'Best Seller',
              attributes: { layout: '75%' },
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

    fireEvent.click(screen.getByRole('button', { name: /Open shopping cart/i }));
    expect(screen.getByRole('complementary', { name: /Shopping Cart Drawer/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Close shopping cart/i }));

    fireEvent.click(screen.getByRole('button', { name: /AI Assistant/i }));
    expect(screen.getByRole('complementary', { name: /MarketSphere AI Assistant/i })).toBeInTheDocument();
  });

  it('displays safe error alert when catalog API fails without crashing UI', async () => {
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

  it('renders dedicated links for all five role workspaces in navigation', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ success: true, requestId: 'req-nav', data: [] }),
      })
    );

    render(
      <Providers>
        <MarketplaceWorkspace />
      </Providers>
    );

    const nav = screen.getByRole('navigation', { name: /Primary navigation/i });
    expect(nav).toHaveTextContent('Storefront');
    expect(nav).toHaveTextContent('Orders');
    expect(nav).toHaveTextContent('Seller');
    expect(nav).toHaveTextContent('Warehouse');
    expect(nav).toHaveTextContent('Support');
    expect(nav).toHaveTextContent('Admin');
  });
});
