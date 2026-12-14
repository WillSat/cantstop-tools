import { expect, test, type Locator, type Page } from '@playwright/test';
import { createTempDir, writePdfFixtures } from './fixtures';
import { gotoAndWaitForHeading, trackErrors } from './helpers';

interface ActiveInfo {
  tag: string;
  label: string;
  outlineStyle: string;
  outlineWidth: string;
  boxShadow: string;
  inDialog: boolean;
}

async function activeInfo(page: Page): Promise<ActiveInfo | null> {
  return page.evaluate(() => {
    const element = document.activeElement;
    if (!element) return null;
    const style = getComputedStyle(element);
    return {
      tag: element.tagName,
      label:
        element.getAttribute('aria-label') ||
        element.getAttribute('placeholder') ||
        (element.textContent ?? '').trim().slice(0, 40),
      outlineStyle: style.outlineStyle,
      outlineWidth: style.outlineWidth,
      boxShadow: style.boxShadow,
      inDialog: Boolean(element.closest('[role="dialog"]')),
    };
  });
}

function ringVisible(info: ActiveInfo | null): boolean {
  if (!info) return false;
  const outline = info.outlineStyle !== 'none' && parseFloat(info.outlineWidth) > 0;
  const shadow = Boolean(info.boxShadow) && info.boxShadow !== 'none';
  return outline || shadow;
}

/**
 * Press Tab from a clean start until a form control receives focus. This is a
 * real keyboard interaction, so `:focus-visible` applies (unlike programmatic
 * `.focus()`), which is what we need to verify for controls styled with
 * `outline-none`.
 */
async function tabToFormControl(page: Page): Promise<ActiveInfo | null> {
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  });
  for (let index = 0; index < 45; index += 1) {
    await page.keyboard.press('Tab');
    const info = await activeInfo(page);
    if (info && ['INPUT', 'TEXTAREA', 'SELECT'].includes(info.tag)) return info;
  }
  return null;
}

async function expectFocusTrap(page: Page, label: string): Promise<void> {
  const dialog = page.getByRole('dialog');
  await dialog.waitFor({ state: 'visible', timeout: 5_000 });
  await expect(dialog).toHaveAttribute('aria-modal', 'true');
  await page.waitForTimeout(200);
  const initial = await activeInfo(page);
  expect(initial?.inDialog, `${label}: initial focus inside dialog`).toBe(true);

  for (let index = 0; index < 10; index += 1) {
    await page.keyboard.press('Tab');
    const info = await activeInfo(page);
    expect(info?.inDialog, `${label}: Tab stays trapped`).toBe(true);
  }
  await page.keyboard.press('Shift+Tab');
  expect((await activeInfo(page))?.inDialog, `${label}: Shift+Tab stays trapped`).toBe(true);
}

function offlineMenuTrigger(page: Page): Locator {
  return page
    .locator('footer button[aria-haspopup="dialog"]')
    .filter({ hasText: /Offline|离线/ })
    .first();
}

test.describe('accessibility and keyboard behavior', () => {
  test('keyboard focus rings stay visible on inputs styled with outline-none', async ({ page }) => {
    const routes = [
      '/encoder',
      '/timestamp',
      '/calculator',
      '/color',
      '/regex',
      '/base-converter',
      '/data-converter',
      '/chmod',
      '/crontab',
    ];
    for (const route of routes) {
      await gotoAndWaitForHeading(page, route);
      const info = await tabToFormControl(page);
      expect(info, `${route}: found a form control`).not.toBeNull();
      expect(info?.tag, `${route}: focused a form control`).toMatch(/^(INPUT|TEXTAREA|SELECT)$/);
      expect(ringVisible(info), `${route}: focus ring visible (${JSON.stringify(info)})`).toBe(
        true,
      );
    }

    // Home search is focused by a keyboard shortcut; it must show a ring too.
    await gotoAndWaitForHeading(page, '/');
    await page.keyboard.press('/');
    const searchInfo = await activeInfo(page);
    expect(searchInfo?.label).toBe('Search tools');
    expect(ringVisible(searchInfo), `home search ring (${JSON.stringify(searchInfo)})`).toBe(true);
  });

  test('Tip and Offline dialogs trap focus and restore it on Escape', async ({ page }) => {
    const errors = trackErrors(page);
    await gotoAndWaitForHeading(page, '/');

    const tipTrigger = page.getByRole('button', { name: /Tip the author/ });
    await tipTrigger.click();
    await expectFocusTrap(page, 'TipDialog');
    await page.keyboard.press('Escape');
    await page.getByRole('dialog').waitFor({ state: 'hidden', timeout: 3_000 });
    await expect(tipTrigger).toBeFocused();

    const offlineTrigger = offlineMenuTrigger(page);
    await offlineTrigger.click();
    await expectFocusTrap(page, 'OfflineMenu');
    await page.keyboard.press('Escape');
    await page.getByRole('dialog').waitFor({ state: 'hidden', timeout: 3_000 });
    await expect(offlineTrigger).toBeFocused();

    expect(errors).toEqual([]);
  });

  test('PDF password dialog: focus, trap, wrong-password alert, unlock and Escape', async ({
    page,
  }) => {
    const errors = trackErrors(page);
    const temp = createTempDir('cantstop-pdf-');
    try {
      const { lockedPdf } = writePdfFixtures(temp.dir);
      await gotoAndWaitForHeading(page, '/pdf');
      const pagesInput = page.locator('#pdf-panel-pages input[type="file"][accept*="pdf"]').first();

      await pagesInput.setInputFiles(lockedPdf);
      await expectFocusTrap(page, 'PdfPasswordDialog');
      await expect(page.locator('#pdf-password')).toBeFocused();

      await page.locator('#pdf-password').fill('wrong-password');
      await page.getByRole('button', { name: 'Unlock', exact: true }).click();
      const alert = page.getByRole('dialog').getByRole('alert');
      await expect(alert).toBeVisible({ timeout: 8_000 });
      await expect(alert).toContainText(/password/i);

      await page.locator('#pdf-password').fill('secret123');
      await page.getByRole('button', { name: 'Unlock', exact: true }).click();
      await page.getByRole('dialog').waitFor({ state: 'hidden', timeout: 15_000 });
      await expect(page.locator('main')).toContainText('Locked QA PDF');
      await expect(page.locator('main')).toContainText('locked.pdf');

      // Open the dialog again (locked file), then close with Escape.
      await page.getByRole('button', { name: /Choose another PDF/ }).click();
      await pagesInput.setInputFiles(lockedPdf);
      const dialog = page.getByRole('dialog');
      await dialog.waitFor({ state: 'visible', timeout: 8_000 });
      await page.waitForTimeout(150);
      await page.keyboard.press('Escape');
      await dialog.waitFor({ state: 'hidden', timeout: 3_000 });

      expect(errors).toEqual([]);
    } finally {
      temp.cleanup();
    }
  });

  test('tabs support arrow-key navigation in Image Studio and PDF Toolkit', async ({ page }) => {
    const errors = trackErrors(page);

    await gotoAndWaitForHeading(page, '/image');
    await page.getByRole('tab', { name: 'Crop', exact: true }).focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('tab', { name: 'Collage', exact: true })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expect(page.locator('#image-tab-collage')).toBeFocused();

    await gotoAndWaitForHeading(page, '/pdf');
    await page.getByRole('tab', { name: 'Pages & metadata', exact: true }).focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('tab', { name: 'Images', exact: true })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expect(page.locator('#pdf-tab-images')).toBeFocused();

    expect(errors).toEqual([]);
  });

  test('reaction test: Space/Enter work, including early press and signal response', async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await page.goto('/reaction-test', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('h1');

    await page.getByRole('button', { name: '3', exact: true }).click();
    await page.getByRole('button', { name: 'Start', exact: true }).click();

    // Pressing Space before the signal is a false start, and the round restarts.
    await page.locator('[data-phase="waiting"]').waitFor({ state: 'visible', timeout: 6_000 });
    await page.keyboard.press('Space');
    await page.locator('[data-phase="early"]').waitFor({ state: 'visible', timeout: 3_000 });
    await expect(page.locator('main')).toContainText('Too early');

    // Round 1: Enter responds to the signal.
    await page.locator('[data-phase="waiting"]').waitFor({ state: 'visible', timeout: 10_000 });
    await page.locator('[data-phase="signal"]').waitFor({ state: 'visible', timeout: 10_000 });
    await page.keyboard.press('Enter');
    const firstResult = page.locator('[data-phase="result"]');
    await firstResult.waitFor({ state: 'visible', timeout: 4_000 });
    await expect(firstResult).toContainText(/\d+\s*ms/);

    // Rounds 2 and 3: Space responds to the signal.
    for (let round = 2; round <= 3; round += 1) {
      await page.locator('[data-phase="waiting"]').waitFor({ state: 'visible', timeout: 10_000 });
      await page.locator('[data-phase="signal"]').waitFor({ state: 'visible', timeout: 10_000 });
      await page.keyboard.press('Space');
      await page.locator('[data-phase="result"]').waitFor({ state: 'visible', timeout: 4_000 });
    }

    await page.locator('[data-phase="summary"]').waitFor({ state: 'visible', timeout: 10_000 });
    await expect(page.locator('[data-testid="round-slots"] > *')).toHaveCount(3);
    const summary = await page.locator('main').innerText();
    expect(summary).toMatch(/Fastest/i);
    expect(summary).toMatch(/Average/i);
    expect(summary).toMatch(/Slowest/i);
    expect(summary).toMatch(/Finished\. Average \d+ milliseconds\./);

    expect(errors).toEqual([]);
  });
});
