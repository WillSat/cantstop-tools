import { expect, test } from '@playwright/test';
import { gotoAndWaitForHeading } from './helpers';

test('mind map library shares tool navigation and theme with the editor', async ({ page }) => {
  await gotoAndWaitForHeading(page, '/mindmap');
  const header = page.getByRole('banner');
  await expect(header.getByRole('link', { name: 'Back to home' })).toHaveAttribute('href', '/');
  await header.getByRole('button', { name: 'Dark theme' }).click();
  await page.getByRole('button', { name: 'New file' }).click();
  const back = page.getByRole('button', { name: 'Back to files' });
  await expect(back).toBeVisible();
  await expect(header).toHaveCount(0);
  await expect(page.locator('html')).toHaveClass(/dark/);
  await back.click();
  await expect(header.getByRole('button', { name: 'Dark theme' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );

  await header.getByRole('button', { name: '中文' }).click();
  await expect(page).toHaveURL(/\/zh\/mindmap$/);
  await expect(header.getByRole('link', { name: '返回首页' })).toHaveAttribute('href', '/zh');
  const search = header.getByRole('combobox', { name: '搜索工具' });
  await expect(search).toBeVisible();
  await page.keyboard.press('/');
  await expect(search).toBeFocused();
  await search.fill('PDF');
  await search.press('Enter');
  await expect(page).toHaveURL(/\/zh\/pdf$/);
});

test('mind map library keeps file actions separate from opening a map', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await gotoAndWaitForHeading(page, '/mindmap');
  const header = page.getByRole('banner');
  await expect(header.getByRole('link', { name: 'Home', exact: true })).toBeVisible();
  await expect(header.getByRole('combobox', { name: 'Theme' })).toBeVisible();
  const backup = page.getByRole('main').getByRole('button', { name: 'Back up all' });
  await expect(backup).toHaveCount(0);
  const create = page.getByRole('button', { name: 'New file' });
  await expect(create).toHaveCount(1);

  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import JSON' }).click();
  await (
    await picker
  ).setFiles({
    name: 'notes.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({
        app: 'cantstop-mindmap',
        version: 1,
        name: 'Notes',
        savedAt: new Date().toISOString(),
        nodes: ['Research', 'Outline', 'References', 'Review'].map((text, index) => ({
          id: String(index),
          rootId: String(index),
          parentId: null,
          text,
          theme: index,
          x: 0,
          y: index * 300,
        })),
      }),
    ),
  });

  const card = page.getByRole('article');
  await expect(card.getByRole('heading')).toHaveText('Notes');
  await expect(backup).toBeInViewport();
  const backupDownload = page.waitForEvent('download');
  await backup.click();
  expect((await backupDownload).suggestedFilename()).toMatch(/^mind-map-backup-.*\.json$/);
  await expect(card.getByText('Research')).toBeVisible();
  await expect(card.getByText('+1')).toBeVisible();
  const more = card.getByRole('button', { name: /More actions/ });
  const rename = card.getByRole('button', { name: 'Rename' });
  const remove = card.getByRole('button', { name: 'Delete' });
  await card.getByRole('button', { name: 'Lock file', exact: true }).click();
  const unlock = card.getByRole('button', { name: 'Unlock file' });
  await expect(unlock).toBeVisible();
  await more.click();
  await expect(rename).toBeDisabled();
  await expect(remove).toBeDisabled();
  const download = page.waitForEvent('download');
  await card.getByRole('button', { name: 'Export JSON' }).click();
  expect((await download).suggestedFilename()).toMatch(/\.json$/);

  await unlock.click();
  await expect(unlock).toHaveCount(0);
  await more.press('Enter');
  await page.keyboard.press('Tab');
  await expect(rename).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(more).toBeFocused();
  await more.click();
  await rename.click();
  const input = card.getByRole('textbox', { name: 'File name' });
  await input.fill('New notes');
  await input.press('Enter');
  await expect(card.getByRole('heading')).toHaveText('New notes');

  await more.click();
  await remove.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('New notes');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(more).toBeFocused();
  await more.click();
  await remove.click();
  await dialog.getByRole('button', { name: 'Delete file' }).click();
  await expect(card).toHaveCount(0);
  await expect(create).toBeVisible();
});
