import { expect, test } from '@playwright/test';
import { gotoAndWaitForHeading } from './helpers';

test('a large Chinese file converts locally and failed uploads clear previous output', async ({
  page,
}) => {
  await gotoAndWaitForHeading(page, '/data-converter');
  const upload = page.locator('main input[type=file]');
  const output = page.getByLabel('Converted output');
  const content = '中'.repeat(700000);
  const worker = page.waitForEvent('worker', (w) => w.url().includes('data.worker'));
  await upload.setInputFiles({
    name: 'example.properties',
    mimeType: 'text/plain',
    buffer: Buffer.from('title=' + content),
  });
  await worker;
  await expect(page.getByRole('button', { name: 'Copy output' })).toBeEnabled();
  expect(
    await output.evaluate((el: HTMLTextAreaElement) => JSON.parse(el.value).title.length),
  ).toBe(content.length);
  await upload.setInputFiles({
    name: 'oversized.txt',
    mimeType: 'text/plain',
    buffer: Buffer.alloc(2000001, 97),
  });
  await expect(page.getByRole('alert')).toContainText('File is too large');
  await expect(output).toHaveValue('');
  await expect(page.getByRole('button', { name: 'Download output' })).toBeDisabled();
});

test('switching input modes preserves milliseconds and rejects invalid zoned dates', async ({
  page,
}) => {
  await gotoAndWaitForHeading(page, '/timestamp');
  await page.getByLabel('Unix timestamp').fill('1700000000123');
  const dateMode = page.getByRole('button', { name: 'Date string', exact: true });
  await dateMode.click();
  await expect(page.getByLabel('Date string')).toHaveValue(/\.123/);
  await page.getByRole('button', { name: 'Timestamp', exact: true }).click();
  await expect(page.getByLabel('Unix timestamp')).toHaveValue('1700000000123');
  await dateMode.click();
  await page.getByLabel('Date string').fill('2025-02-29T12:00:00Z');
  await expect(page.getByRole('alert')).toBeVisible();
});

test.describe('mobile tools', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('keyboard selection stays visible and IME confirmation does not navigate', async ({
    page,
  }) => {
    await gotoAndWaitForHeading(page, '/zh');
    await expect(page.locator('#tools section a').nth(3)).toBeInViewport({ ratio: 1 });
    const search = page.getByRole('combobox', { name: '搜索工具' });
    await search.fill('a');
    await search.dispatchEvent('keydown', { key: 'Enter', isComposing: true });
    await expect(page).toHaveURL(/\/zh\/?$/);
    const active = page.getByRole('listbox').getByRole('option', { selected: true });
    for (let i = 0; i < 10; i++) await search.press('ArrowDown');
    await expect(active).toHaveAttribute('id', 'tool-search-option-10');
    await expect(active).toBeInViewport({ ratio: 0.99 });
    await search.fill('图片压缩');
    await expect(active).toContainText('图片工作台');
    await search.press('Enter');
    await expect(page).toHaveURL(/\/zh\/image$/);
  });

  test('image mode only offers Base64 encoding after decoding text', async ({ page }) => {
    await gotoAndWaitForHeading(page, '/encoder');
    const run = page.locator('main button[aria-keyshortcuts]');
    await page.getByLabel('Input text').fill('aGVsbG8=');
    await expect(run).toBeInViewport({ ratio: 1 });
    await page.getByRole('button', { name: 'Decode', exact: true }).click();
    await page.getByRole('button', { name: 'Image', exact: true }).click();
    await expect(run).toHaveText('Encode');
    await page
      .locator('main input[type=file]')
      .first()
      .setInputFiles({
        name: 'test.png',
        mimeType: 'image/png',
        buffer: await page.screenshot(),
      });
    await run.click();
    await expect(page.getByLabel('Output result')).toHaveValue(/^data:image\/png;base64,/);
    await page.getByRole('button', { name: 'Text', exact: true }).click();
    await expect(run).toHaveText('Decode');
  });

  test('calculator source is expandable without discarding edits', async ({ page }) => {
    await gotoAndWaitForHeading(page, '/calculator');
    const toggle = page.getByRole('button', { name: 'LaTeX source', exact: true });
    const source = page.locator('#latex-source');
    await expect(source).toBeHidden();
    await toggle.click();
    await source.fill('2+2');
    await toggle.click();
    await expect(page.getByRole('button', { name: 'Evaluate', exact: true })).toBeEnabled();
    await toggle.click();
    await expect(source).toHaveValue('2+2');
  });
});
