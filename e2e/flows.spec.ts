import fs from 'node:fs';
import { expect, test } from '@playwright/test';
import { gotoAndWaitForHeading, trackErrors } from './helpers';

async function readClipboard(page: import('@playwright/test').Page): Promise<string> {
  return page.evaluate(async () => {
    try {
      return await navigator.clipboard.readText();
    } catch {
      return '';
    }
  });
}

test.describe('interactive flows', () => {
  test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

  test('home search: "/" shortcut, listbox keyboard navigation and navigation', async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await gotoAndWaitForHeading(page, '/');

    await page.keyboard.press('/');
    const search = page.getByRole('combobox', { name: 'Search tools' });
    await expect(search).toBeFocused();

    await page.keyboard.type('chmod');
    const listbox = page.getByRole('listbox');
    await expect(listbox).toBeVisible();
    await expect(listbox.getByRole('option').first()).toContainText('Chmod');
    await expect(search).toHaveAttribute('aria-expanded', 'true');

    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/chmod$/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Chmod');

    // Arrow keys move the active option and Escape closes the popover.
    await gotoAndWaitForHeading(page, '/');
    await page.keyboard.press('/');
    await page.keyboard.type('text');
    await expect(listbox).toBeVisible();
    const selected = page.locator('[role="option"][aria-selected="true"]');
    const before = await selected.innerText();
    await page.keyboard.press('ArrowDown');
    await expect.poll(async () => selected.innerText()).not.toBe(before);
    await page.keyboard.press('Escape');
    await expect(listbox).toBeHidden();

    expect(errors).toEqual([]);
  });

  test('encoder: Base64 and SHA-256 text operations', async ({ page }) => {
    const errors = trackErrors(page);
    await gotoAndWaitForHeading(page, '/encoder');

    const textarea = page.getByLabel('Input text');
    const output = page.getByLabel('Output result');
    const runButton = page.locator('main button[aria-keyshortcuts]');

    await textarea.fill('hello');
    await runButton.click();
    await expect(output).toHaveValue('aGVsbG8=');

    await page.getByRole('button', { name: 'SHA-256', exact: true }).click();
    await runButton.click();
    await expect(output).toHaveValue(
      '2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824',
    );

    expect(errors).toEqual([]);
  });

  test('timestamp: parses Unix seconds and reports invalid dates accessibly', async ({ page }) => {
    const errors = trackErrors(page);
    await gotoAndWaitForHeading(page, '/timestamp');

    await page.getByLabel('Unix timestamp').fill('1700000000');
    await expect(page.getByText('2023-11-14T22:13:20.000Z')).toBeVisible();
    await expect(page.getByText('1700000000000').first()).toBeVisible();

    await page.getByRole('button', { name: 'Date string', exact: true }).click();
    await page.getByLabel('Date string').fill('not-a-date');
    const alert = page.getByRole('alert');
    await expect(alert).toBeVisible();
    await expect(alert).toContainText(/date|valid|格式|日期/i);

    expect(errors).toEqual([]);
  });

  test('calculator: lazy engine load, evaluation, equation solving and invalid input', async ({
    page,
  }) => {
    const errors = trackErrors(page);
    const requests: string[] = [];
    page.on('request', (request) => requests.push(request.url()));

    await page.goto('/calculator', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#latex-source');
    await page.waitForTimeout(800);
    expect(
      requests.filter((url) => /compute-engine/.test(url)),
      'compute-engine chunk must not be preloaded on route entry',
    ).toEqual([]);

    const source = page.locator('#latex-source');
    const result = page.locator('[aria-label="Calculator result"]');

    await source.fill('2+3*4');
    await page.getByRole('button', { name: 'Evaluate', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Copy value' })).toBeVisible({
      timeout: 30_000,
    });
    await page.getByRole('button', { name: 'Copy value' }).click();
    await expect.poll(() => readClipboard(page)).toBe('14');
    await expect(result).toContainText('Exact');
    expect(requests.some((url) => /compute-engine/.test(url))).toBe(true);

    await source.fill('x^2 - 5x + 6 = 0');
    await page.getByRole('button', { name: 'Solve equation', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Copy solutions' })).toBeVisible({
      timeout: 30_000,
    });
    await page.getByRole('button', { name: 'Copy solutions' }).click();
    await expect
      .poll(async () => {
        const text = await readClipboard(page);
        return /x\s*=\s*2/.test(text) && /x\s*=\s*3/.test(text);
      })
      .toBe(true);
    await expect(result).toContainText('2 roots');

    await source.fill('2 +');
    await page.getByRole('button', { name: 'Evaluate', exact: true }).click();
    const alert = result.getByRole('alert');
    await expect(alert).toBeVisible({ timeout: 30_000 });
    await expect(alert).toContainText('Invalid formula');

    expect(errors).toEqual([]);
  });

  test('latex: renders preview, sanitizes unsafe hrefs and exports safe SVG', async ({ page }) => {
    const errors = trackErrors(page);
    await gotoAndWaitForHeading(page, '/latex');

    const preview = page.locator('.checkerboard');
    await expect
      .poll(async () => preview.locator('svg').count(), { timeout: 30_000 })
      .toBeGreaterThan(0);
    await expect
      .poll(
        async () =>
          (
            await preview
              .locator('svg')
              .first()
              .evaluate((el) => el.outerHTML)
          ).length,
      )
      .toBeGreaterThan(300);
    const initialViewBox = await preview.locator('svg').first().getAttribute('viewBox');

    // Visual -> LaTeX source mode, then render a fraction.
    await page.getByRole('button', { name: 'LaTeX', exact: true }).click();
    const source = page.getByLabel('LaTeX source code');
    await source.fill('\\frac{1}{2}');
    await expect
      .poll(async () => preview.locator('svg').first().getAttribute('viewBox'))
      .not.toBe(initialViewBox);

    // Unsafe javascript: link must be stripped and never execute.
    await source.fill('\\href{javascript:window.__xss=1}{click}');
    await page.waitForTimeout(1200);
    const xssState = await page.evaluate(() => {
      const markup = document.querySelector('.checkerboard')?.innerHTML ?? '';
      return {
        xss: (window as Window & { __xss?: number }).__xss,
        markup,
        href: document.querySelector('.checkerboard a')?.getAttribute('href') ?? null,
      };
    });
    expect(xssState.xss).toBeUndefined();
    expect(xssState.markup).not.toMatch(/javascript:/i);
    expect(xssState.href).toBeNull();

    // Exported SVG must be clean too.
    // Pre-scroll the button into view: Playwright's automatic scroll during the
    // click can otherwise fire the menu's scroll-to-close listener right after
    // the menu opens (a test race, not an app bug).
    const downloadButton = page.getByRole('button', { name: 'Download', exact: true });
    await downloadButton.scrollIntoViewIfNeeded();
    await page.waitForTimeout(250);
    await downloadButton.click();
    const svgItem = page.getByRole('menuitem', { name: /SVG vector file/ });
    await svgItem.waitFor({ state: 'visible' });
    const [download] = await Promise.all([page.waitForEvent('download'), svgItem.click()]);
    const svgPath = await download.path();
    expect(svgPath).not.toBeNull();
    const svg = fs.readFileSync(svgPath as string, 'utf8');
    expect(svg).not.toMatch(/javascript:/i);
    expect(svg).not.toMatch(/<script|onload=|onerror=/i);

    // Safe https links survive sanitization.
    await source.fill('\\href{https://example.com}{safe}');
    await expect
      .poll(async () => page.locator('.checkerboard a').first().getAttribute('href'), {
        timeout: 15_000,
      })
      .toContain('https://example.com');

    expect(errors).toEqual([]);
  });

  test('color tool: HEX input updates formats and copy writes the value', async ({ page }) => {
    const errors = trackErrors(page);
    await gotoAndWaitForHeading(page, '/color');

    await page.getByLabel('HEX color value').fill('3366cc');
    await expect(page.getByText('#3366CC').first()).toBeVisible();
    await page.getByRole('button', { name: 'Copy HEX' }).click();
    await expect.poll(() => readClipboard(page)).toBe('#3366CC');

    const main = await page.locator('main').innerText();
    for (const label of ['RGB', 'HSL', 'HSV', 'CMYK', 'CIELAB', 'CIELCH', 'OKLCH']) {
      expect(main, `format ${label}`).toContain(label);
    }
    expect(errors).toEqual([]);
  });

  test('legacy redirect routes', async ({ page }) => {
    await page.goto('/image-converter', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/image\?tab=convert$/);
    await page.goto('/csv-json', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/data-converter$/);
  });

  test('/index.html redirects to the home route (en + zh)', async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto('/index.html?x=1', { waitUntil: 'domcontentloaded' });
    // The client redirect to the home route preserves the query string.
    await expect(page).toHaveURL(/\/\?x=1$/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('kept in the browser');

    await page.goto('/zh/index.html', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/zh$/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('留在浏览器里');
    expect(errors).toEqual([]);
  });

  test('mind map: create, edit, persist in IndexedDB across reload and reopen', async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await page.goto('/mindmap', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('h1', { timeout: 20_000 });

    await page
      .getByRole('button', { name: /New file/ })
      .first()
      .click();
    await page.locator('[data-mm-node]').first().waitFor({ state: 'visible', timeout: 15_000 });
    const nodeInput = page.getByLabel('Node text');
    await nodeInput.waitFor({ state: 'visible' });
    await nodeInput.fill('QA Persistence Node');
    await page.keyboard.press('Enter');
    const status = page.locator('[data-save-state]');
    await expect(status).toHaveAttribute('data-save-state', 'saved', { timeout: 15_000 });
    await expect(status).toHaveAttribute('title', 'Saved');
    await expect(status).toHaveText('Saved');
    expect(await status.evaluate((element) => element.clientWidth)).toBeLessThanOrEqual(16);

    const databases = await page.evaluate(async () => {
      if (!('indexedDB' in window) || !indexedDB.databases) return [];
      return (await indexedDB.databases()).map((db) => db.name ?? '').filter(Boolean);
    });
    expect(databases).toContain('cantstop-mindmap');

    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('h1', { timeout: 20_000 });
    await expect(page.getByText('QA Persistence Node').first()).toBeVisible({ timeout: 15_000 });

    await page.getByRole('button', { name: /Open QA Persistence Node/ }).click();
    const node = page.locator('[data-mm-node]').first();
    await node.waitFor({ state: 'visible', timeout: 15_000 });
    await expect(node).toContainText('QA Persistence Node');

    expect(errors).toEqual([]);
  });
});
