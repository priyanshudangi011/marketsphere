import { expect, test } from '@playwright/test';

test.describe('MarketSphere 5-Role Commercial E2E Suite', () => {
  test('1. Customer discovers 32-item catalog, visits product detail, uses cart drawer, 3-step checkout, orders & AI assistant', async ({
    page,
  }) => {
    await page.goto('/');

    await expect(page.getByText('Precision Hardware, Studio Audio & Smart Living.')).toBeVisible();
    await expect(page.getByText('32 products')).toBeVisible();

    // Filter & navigate to dedicated Product Detail page
    await page.getByLabel('Search marketplace catalog').fill('Tactile 75');
    await expect(page.getByRole('heading', { name: 'Apex Tactile 75 Mechanical Keyboard' })).toBeVisible();

    // Sign in as Customer
    await page.getByLabel('Quick demo sign in').selectOption('buyer.alex@marketsphere.test');
    await expect(page.getByText('Alex Rivera')).toBeVisible();

    // Open product detail page
    await page.getByRole('link', { name: 'Apex Tactile 75 Mechanical Keyboard' }).first().click();
    await expect(page.getByRole('heading', { name: 'Apex Tactile 75 Mechanical Keyboard' })).toBeVisible();
    await expect(page.getByText('Verified Customer Reviews')).toBeVisible();

    // Add to Cart -> Cart Drawer opens
    await page.getByRole('button', { name: /Add to Cart & Reserve at Checkout/i }).click();
    await expect(page.getByRole('complementary', { name: /Shopping Cart Drawer/i })).toBeVisible();

    // Proceed to Multi-Step Checkout
    await page.getByRole('link', { name: /Proceed to Multi-Step Checkout/i }).click();
    await expect(page.getByRole('heading', { name: 'Multi-Step Atomic Checkout' })).toBeVisible();
    await page.getByRole('button', { name: /Continue to Promo & Review/i }).click();
    await page.getByRole('button', { name: /Continue to Payment/i }).click();
    await page.getByRole('button', { name: /Authorize & Place Order/i }).click();
    await expect(page.getByText('Order Reserved & Created!')).toBeVisible();

    // Track Order & Capture Sandbox Payment
    await page.getByRole('link', { name: /Track & Confirm Sandbox Payment/i }).click();
    await expect(page.getByRole('heading', { name: /Account & Order Tracking/i })).toBeVisible();
    await page.getByRole('button', { name: /Confirm Sandbox Payment/i }).first().click();
    await expect(page.getByText('Sandbox payment captured and stock committed.')).toBeVisible();

    // Open AI Assistant Drawer
    await page.getByRole('button', { name: /AI Assistant/i }).click();
    await expect(page.getByRole('complementary', { name: /MarketSphere AI Assistant/i })).toBeVisible();
  });

  test('2. Seller accesses dedicated analytics charts, settlements, inventory & FastAPI pricing', async ({
    page,
  }) => {
    await page.goto('/seller');
    await page.getByLabel('Quick demo sign in').selectOption('seller.apex@marketsphere.test');

    await expect(page.getByRole('heading', { name: /Seller Analytics & Catalog Hub/i })).toBeVisible();
    await expect(page.getByText('Seller Revenue by Category')).toBeVisible();
    await expect(page.getByText('Seller Order Pipeline')).toBeVisible();
    await expect(page.getByText(/Settlement Summary/i)).toBeVisible();

    await page.getByRole('button', { name: /Calculate via FastAPI/i }).click();
    await expect(page.getByText(/Engine Source:/i)).toBeVisible();
  });

  test('3. Warehouse Operator accesses warehouse balances, restock & fulfillment queue', async ({ page }) => {
    await page.goto('/warehouse');
    await page.getByLabel('Quick demo sign in').selectOption('warehouse@marketsphere.test');

    await expect(page.getByRole('heading', { name: /Warehouse Inventory & Fulfillment/i })).toBeVisible();
    await expect(page.getByText('Multi-Warehouse Stock Ledger')).toBeVisible();
    await expect(page.getByRole('button', { name: /Expire Stale Reservations/i })).toBeVisible();
  });

  test('4. Support Agent accesses support tickets & return/refund queue', async ({ page }) => {
    await page.goto('/support');
    await page.getByLabel('Quick demo sign in').selectOption('support@marketsphere.test');

    await expect(page.getByRole('heading', { name: /Support Tickets, Returns & Refunds/i })).toBeVisible();
    await expect(page.getByText(/Customer & Seller Support Queue/i)).toBeVisible();
    await expect(page.getByText('tkt-9001')).toBeVisible();
  });

  test('5. Admin accesses GMV analytics, seller governance & AI observability controls', async ({ page }) => {
    await page.goto('/admin');
    await page.getByLabel('Quick demo sign in').selectOption('admin@marketsphere.test');

    await expect(page.getByRole('heading', { name: /Administrator Governance & AI Operations/i })).toBeVisible();
    await expect(page.getByText('Platform GMV by Category')).toBeVisible();
    await expect(page.getByText('AI Observability & Incident Controls')).toBeVisible();
    await expect(page.getByText('Nova Craft Studio')).toBeVisible();
  });
});
