import { expect, test, type Page } from '@playwright/test';

/** Collect browser-side errors so a smoke test fails on runtime/console problems. */
function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console.error: ${message.text()}`);
  });
  page.on('pageerror', (error) => {
    errors.push(`pageerror: ${error.message}`);
  });
  return errors;
}

test.describe('smoke', () => {
  test('home page renders in English without console errors', async ({ page }) => {
    const errors = trackErrors(page);

    await page.goto('/');
    await expect(page).toHaveTitle(/Cantstop Tools/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    const heading = page.getByRole('heading', { level: 1 });
    await expect(heading).toBeVisible();
    await expect(heading).toContainText('kept in the browser');
    await expect(page.locator('main')).toBeVisible();
    await page.waitForLoadState('networkidle');

    expect(errors).toEqual([]);
  });

  test('a tool route renders directly from a deep link', async ({ page }) => {
    const errors = trackErrors(page);

    await page.goto('/chmod');
    await expect(page).toHaveTitle(/Chmod/);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.waitForLoadState('networkidle');

    expect(errors).toEqual([]);
  });
});
