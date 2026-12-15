import { expect, test } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import { gotoAndWaitForHeading } from './helpers';

test('home categories scope keyboard search and the desktop header can switch tools', async ({
  page,
}) => {
  await gotoAndWaitForHeading(page, '/');
  const filter = page.getByLabel('Filter by category');
  await filter.selectOption('audio');
  await expect(page.locator('#tools section a')).toHaveCount(2);
  const search = page.getByRole('combobox', { name: 'Search tools' });
  await search.fill('pdf');
  await expect(page.getByText(/No tools match/)).toBeVisible();
  await filter.selectOption('');
  await search.fill('PDF');
  await search.press('Enter');
  await expect(page).toHaveURL(/\/pdf$/);
  // The URL can change while the previous route's search box is still mounted.
  await expect(page.getByRole('heading', { level: 1, name: 'PDF Toolkit' })).toBeVisible();
  await page.keyboard.press('/');
  await expect(search).toBeFocused();
  await search.fill('metronome');
  await search.press('Enter');
  await expect(page).toHaveURL(/\/metronome$/);
  const tempo = page.getByLabel('Beats per minute (BPM)');
  await expect(tempo).toHaveValue('120');
  await page.getByRole('button', { name: 'Increase value' }).click();
  await expect(tempo).toHaveValue('121');
});

test('timestamp unit override and cron field selection preserve editable input', async ({
  page,
}) => {
  await gotoAndWaitForHeading(page, '/timestamp');
  await page.getByLabel('Unix timestamp').fill('123');
  await page.getByLabel('Timestamp unit').selectOption('milliseconds');
  await expect(page.getByText('1970-01-01T00:00:00.123Z')).toBeVisible();
  await page.getByLabel('Timestamp unit').selectOption('seconds');
  await expect(page.getByText('1970-01-01T00:02:03.000Z')).toBeVisible();
  await gotoAndWaitForHeading(page, '/crontab');
  const expression = page.locator('#cron-expression');
  await expression.fill('0  9 * * 1-5');
  await page.getByRole('button', { name: 'Weekday 1-5' }).click();
  await expect(expression).toBeFocused();
  await page.keyboard.type('3');
  await expect(expression).toHaveValue('0  9 * * 3');
});

test('symbol code point search and regex result navigation', async ({ page }) => {
  await gotoAndWaitForHeading(page, '/symbols');
  await page.getByLabel('Search symbols').fill('U+2197');
  await expect(page.getByRole('button', { name: 'Copy ↗', exact: true })).toBeVisible();
  await expect(page.getByText('U+2197', { exact: true })).toBeVisible();
  await gotoAndWaitForHeading(page, '/regex');
  await page.getByLabel('Regular expression', { exact: true }).fill('[0-9]+');
  const editor = page.getByLabel('Test text', { exact: true });
  await editor.fill('ABC 12 DEF 345');
  await page.getByRole('button', { name: 'Locate match 2 in test text' }).click();
  await expect(editor).toBeFocused();
  await expect
    .poll(() =>
      editor.evaluate((el: HTMLTextAreaElement) =>
        el.value.slice(el.selectionStart, el.selectionEnd),
      ),
    )
    .toBe('345');
});

test('undoing PDF deletion restores the page sequence and selection', async ({ page }) => {
  const doc = await PDFDocument.create();
  doc.addPage([100, 200]);
  doc.addPage([200, 100]);
  await gotoAndWaitForHeading(page, '/pdf');
  await page
    .locator('#pdf-panel-pages input[type=file][accept*="pdf"]')
    .first()
    .setInputFiles({
      name: 'pages.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from(await doc.save()),
    });
  const second = page.getByLabel('Select page 2', { exact: true });
  await second.check();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(second).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo deletion' }).click();
  await expect(second).toBeChecked();
});

test('calculator keys share thin dividers at mobile and desktop widths', async ({ page }) => {
  await gotoAndWaitForHeading(page, '/calculator');
  const palette = page.getByRole('group', { name: 'Symbol palette' });
  for (const width of [320, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    const keys = await palette.evaluate((grid) =>
      Array.from(grid.children, (key) => key.getBoundingClientRect().toJSON()),
    );
    expect(keys).toHaveLength(25);
    for (const [index, key] of keys.entries()) {
      if (index % 5) expect(key.left - keys[index - 1].right).toBeCloseTo(1);
      if (index >= 5) expect(key.top - keys[index - 5].bottom).toBeCloseTo(1);
    }
  }
});
