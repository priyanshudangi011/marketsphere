import { expect, test } from '@playwright/test';

test.describe('MarketSphere E2E User Journey', () => {
  test('customer discovers product, signs in, places order, and opens AI assistant', async ({ page }) => {
    await page.goto('/');

    await expect(page.getByText('MarketSphere')).toBeVisible();
    await expect(page.getByText('Apex Tactile 75 Mechanical Keyboard')).toBeVisible();

    await page.getByLabel('Quick demo sign in').selectOption('buyer.alex@marketsphere.test');
    await expect(page.getByText(/Alex Rivera/)).toBeVisible();

    await page.getByRole('button', { name: 'Add' }).first().click();
    await expect(page.getByText('Item added to cart.')).toBeVisible();

    await page.getByRole('button', { name: /Place Sandbox Order/i }).click();
    await expect(page.getByText(/placed and inventory reserved/i)).toBeVisible();

    await page.getByRole('button', { name: /AI Assistant/i }).click();
    await expect(page.getByRole('complementary', { name: /MarketSphere AI Assistant/i })).toBeVisible();
  });
});
