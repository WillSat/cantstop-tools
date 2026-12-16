import { expect, test } from '@playwright/test';
import { gotoAndWaitForHeading, trackErrors } from './helpers';

test('mind map layout preferences, outward branch controls and editing survive a page change', async ({
  page,
}) => {
  const errors = trackErrors(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await gotoAndWaitForHeading(page, '/mindmap');
  const nodes = [{ id: 'root', rootId: 'root', parentId: null as string | null, text: 'Research' }];
  for (let i = 0; i < 10; i++) {
    const branch = 'b' + i;
    nodes.push({ id: branch, rootId: 'root', parentId: 'root', text: 'Section ' + i });
    for (let j = 0; j < 10; j++) {
      nodes.push({ id: branch + '-' + j, rootId: 'root', parentId: branch, text: 'Item ' + j });
    }
  }
  await page.locator('input[type=file]').setInputFiles({
    name: 'research.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({
        app: 'cantstop-mindmap',
        version: 1,
        savedAt: new Date().toISOString(),
        name: 'Research',
        nodes,
      }),
    ),
  });
  await page.getByRole('button', { name: 'Open Research' }).click();
  const node = (id: string) => page.locator(`[data-mm-node-id="${id}"]`);
  const left = node('b9');
  const enter = left.getByRole('button', { name: 'Enter this branch' });
  await expect(enter).toBeVisible();
  const x = async (id: string) => node(id).evaluate((n) => n.getBoundingClientRect().left);
  expect(await x('b9')).toBeLessThan(await x('root'));
  for (const [id, side] of [
    ['b9', 'left'],
    ['b0', 'right'],
  ] as const) {
    const card = (await node(id).boundingBox())!;
    const button = (await node(id)
      .getByRole('button', { name: 'Enter this branch' })
      .boundingBox())!;
    const inset =
      side === 'left' ? button.x - card.x : card.x + card.width - button.x - button.width;
    expect(inset).toBeGreaterThanOrEqual(0);
    expect(inset).toBeLessThan(3);
    expect(button.height).toBeGreaterThan(card.height * 0.9);
  }
  const desktopRoot = await x('root');
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() => x('root')).toBeLessThan(390);
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect.poll(() => x('root')).toBeCloseTo(desktopRoot, 0);
  await enter.click();
  await expect(page.locator('[data-mm-breadcrumb-root]')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Back to subpage' })).toHaveCount(0);
  await node('b9-9').dblclick();
  const field = page.getByLabel('Node text');
  await field.fill('Edited note');
  await field.press('Enter');
  await expect(node('b9-9')).toContainText('Edited note');
  await page.locator('[data-mm-breadcrumb-root]').click();
  await expect(enter).toBeVisible();
  const settings = page.locator('button[data-mm-settings]');
  await settings.click();
  const layout = page.getByRole('group', { name: 'Branch layout' });
  await layout.getByRole('button', { name: 'Right' }).click();
  await expect(layout.getByRole('button', { name: 'Right' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  expect(await x('b9')).toBeGreaterThan(await x('root'));
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await page.getByRole('button', { name: 'Back to files' }).click();
  await page.getByRole('button', { name: 'Open Research' }).click();
  expect(await x('b9')).toBeGreaterThan(await x('root'));
  await settings.click();
  await layout.getByRole('button', { name: 'Both sides' }).click();
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await enter.click();
  await expect(node('b9-9')).toContainText('Edited note');
  expect(errors).toEqual([]);
});
