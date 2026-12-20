import { readFileSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import { gotoAndWaitForHeading } from './helpers';

async function download(page: Page, name: string) {
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name, exact: true }).click(),
  ]);
  return readFileSync(await file.path());
}

test('chart exports preserve independent curve, stroke and palette choices', async ({ page }) => {
  await gotoAndWaitForHeading(page, '/zh/chart');
  await page.locator('textarea').fill('季度\t华东\t西部\n春\t12\t14\n夏\t24\t18\n秋\t17\t6');
  await page.getByLabel('华东 · 连线').selectOption('1');
  await page.getByLabel('西部 · 线型').selectOption('3');
  await page.getByRole('button', { name: '灰阶' }).click();
  const svg = (await download(page, '导出 SVG')).toString();
  expect(svg).toContain('stroke-dasharray="11 5 2 5"');
  expect(svg).toContain('#747474');
  expect(svg).toMatch(/d="M[\d. ]+C/);
  await page.getByRole('button', { name: '柱状图' }).click();
  expect((await download(page, '导出 PNG · 2×')).readUInt32BE(16)).toBe(1680);
  await page.getByRole('button', { name: '饼图' }).click();
  await page.getByLabel('数值列').selectOption('1');
  await expect(page.getByText('春 36.8%')).toBeVisible();
  await page.locator('textarea').fill('A,B\nx,-42');
  await expect(page.getByRole('alert')).toContainText('非负');
});

test('privacy export flattens masks and removes input metadata', async ({ page }) => {
  await gotoAndWaitForHeading(page, '/image-privacy');
  const data = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 320;
    c.height = 180;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 320, 180);
    ctx.fillStyle = '#ff0000';
    ctx.fillRect(120, 60, 80, 60);
    return c.toDataURL('image/jpeg').split(',')[1];
  });
  const jpg = Buffer.from(data, 'base64');
  const exif = Buffer.from('Exif\0\0II*\0\x08\0\0\0\0\0\0\0\0\0private-marker');
  const buffer = Buffer.concat([
    jpg.subarray(0, 2),
    Buffer.from([255, 225, 0, exif.length + 2]),
    exif,
    jpg.subarray(2),
  ]);
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'test.jpg', mimeType: 'image/jpeg', buffer });
  const canvas = page.getByLabel('Image editor');
  const draw = async (a: number, b: number) => {
    await canvas.scrollIntoViewIfNeeded();
    const box = (await canvas.boundingBox())!;
    await page.mouse.move(box.x + box.width * a, box.y + box.height * a);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * b, box.y + box.height * b, { steps: 4 });
    await page.mouse.up();
  };
  await expect(canvas).toBeVisible();
  const clean = await download(page, 'Remove metadata & export');
  expect(clean.includes('private-marker')).toBe(false);
  await draw(0.8, 0.2);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByRole('button', { name: 'Remove metadata & export' })).toBeVisible();
  await page.getByRole('button', { name: 'Redo' }).click();
  const png = await download(page, 'Export image');
  expect(png.includes('private-marker')).toBe(false);
  expect(png.includes('eXIf')).toBe(false);
  const pixel = await page.evaluate(async (base64) => {
    const img = new Image();
    img.src = 'data:image/png;base64,' + base64;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(img, 0, 0);
    return Array.from(ctx.getImageData(160, 90, 1, 1).data);
  }, png.toString('base64'));
  expect(pixel).toEqual([23, 23, 23, 255]);
  for (const effect of ['Pixelate', 'Blur']) {
    await page.getByRole('button', { name: effect, exact: true }).click();
    await draw(0.05, 0.4);
  }
  await expect(page.getByText(/3 areas/)).toBeVisible();
  await page.getByRole('button', { name: 'JPG', exact: true }).click();
  const result = await download(page, 'Export image');
  expect(result[0]).toBe(255);
  expect(result.includes('Exif')).toBe(false);
  expect(result.includes('private-marker')).toBe(false);
});

test('all twenty shade rounds have exactly one answer and a fresh replay', async ({ page }) => {
  await gotoAndWaitForHeading(page, '/color-test');
  await page.getByRole('button', { name: 'Practice' }).click();
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  for (let i = 0; i < 20; i++) {
    const tiles = page.getByRole('button', { name: /^Tile / });
    const colors = await tiles.evaluateAll((nodes) =>
      nodes.map((n) => getComputedStyle(n).backgroundColor),
    );
    const index = colors.findIndex((c) => colors.indexOf(c) === colors.lastIndexOf(c));
    expect(index).toBeGreaterThanOrEqual(0);
    if (!i) await tiles.nth((index + 1) % colors.length).click();
    await tiles.nth(index).click();
  }
  await expect(page.getByText('All rounds cleared')).toBeVisible();
  await expect(page.getByText('First try · 19 / 20')).toBeVisible();
  await page.getByRole('button', { name: 'Play again' }).click();
  await expect(page.getByText('0 / 20')).toBeVisible();
});

for (const fallback of [false, true]) {
  test('screen patterns switch and exit with window fallback ' + fallback, async ({ page }) => {
    if (fallback)
      await page.addInitScript(() =>
        Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }),
      );
    await gotoAndWaitForHeading(page, '/screen-test');
    await page.getByRole('button', { name: 'Start full screen' }).click();
    const toggle = page.getByRole('button', { name: 'Toggle controls' });
    await expect(toggle).toBeVisible();
    if (fallback) await expect(page.getByText('Window mode')).toBeVisible();
    await page.keyboard.press('ArrowRight');
    await expect(toggle.locator('span')).toHaveCSS('background-color', 'rgb(0, 0, 0)');
    const bounds = await toggle.boundingBox();
    expect(bounds).toMatchObject({ x: 0, y: 0, ...page.viewportSize() });
    await toggle.click();
    await expect(page.getByRole('button', { name: 'Exit' })).toBeHidden();
    await toggle.click();
    await page.getByRole('button', { name: 'Exit' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });
}

test('timed shade mode stops at the deadline', async ({ page }) => {
  await page.clock.install();
  await gotoAndWaitForHeading(page, '/zh/color-test');
  await page.getByRole('button', { name: '开始测试' }).click();
  await page.clock.fastForward(60500);
  await expect(page.getByText('时间到', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '色块 1', exact: true })).toBeDisabled();
});
