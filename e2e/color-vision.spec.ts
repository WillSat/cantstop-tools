import { expect, test } from '@playwright/test';
import { gotoAndWaitForHeading } from './helpers';

// Solve from rendered pixels, independently of the generated answer keys.
// Compare chromaticity at interior probes with that of the outer field.
// Bright neutral dots belong to the practice and high contrast plates.
function readPlate(canvas: HTMLCanvasElement, digit: boolean) {
  const ctx = canvas.getContext('2d')!;
  const { width, height } = canvas;
  const data = ctx.getImageData(0, 0, width, height).data;
  function sample(cx: number, cy: number) {
    let rg = 0,
      bg = 0,
      n = 0,
      bright = 0;
    for (let x = cx - 24; x <= cx + 24; x++)
      for (let y = cy - 24; y <= cy + 24; y++) {
        const i = 4 * ((y + height / 2) * width + x + width / 2);
        const r = data[i],
          g = data[i + 1],
          b = data[i + 2];
        if (g < 95) continue;
        rg += r - g;
        bg += b - g;
        if (r > 200 && g > 200 && b > 200) bright++;
        n++;
      }
    return { rg: rg / n, bg: bg / n, bright: bright / n };
  }
  const field = [sample(320, 0), sample(-320, 0), sample(0, 320), sample(0, -320)].reduce(
    (acc, v) => ({ rg: acc.rg + v.rg / 4, bg: acc.bg + v.bg / 4 }),
    { rg: 0, bg: 0 },
  );
  const contrast = Math.max(0.93, Math.hypot(field.rg, field.bg) * 0.7);
  const filled = (x: number, y: number) => {
    const p = sample(x, y);
    return p.bright > 0.45 || Math.hypot(p.rg - field.rg, p.bg - field.bg) > contrast;
  };
  if (digit) {
    if (filled(0, -110)) return '1';
    const mask = [
      [0, -216],
      [131, -108],
      [131, 108],
      [0, 216],
      [-131, 108],
      [-131, -108],
      [0, 0],
    ]
      .map(([x, y]) => Number(filled(x, y)))
      .join('');
    if (mask === '0000000') return '看不出';
    const result = [
      '1111110',
      '',
      '1101101',
      '1111001',
      '0110011',
      '1011011',
      '1011111',
      '1110000',
      '1111111',
      '1111011',
    ].indexOf(mask);
    if (result < 0) throw new Error('Digit mask ' + mask);
    return String(result);
  }
  const sectors = [
    [0, -200],
    [200, 0],
    [0, 200],
    [-200, 0],
  ].map(([x, y]) => filled(x, y));
  if (!sectors.some(Boolean)) return '看不出';
  if (sectors.filter(Boolean).length !== 3) throw new Error('Ring sectors ' + sectors);
  return ['上', '右', '下', '左'][sectors.indexOf(false)];
}
test('all rendered color plates, including faint rings, score correctly on mobile', async ({
  page,
}) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 375, height: 812 });
  await gotoAndWaitForHeading(page, '/zh/color-vision-test');
  const canvas = page.locator('canvas[role=img]');
  expect(await canvas.evaluate(readPlate, false)).toBe('右');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await page.setViewportSize({ width: 320, height: 568 });
  await button('开始测试').click();
  const [up, left, center, right, down] = await Promise.all(
    ['上', '左', '看不出', '右', '下'].map((name) =>
      button(name).evaluate((node) => {
        const box = node.getBoundingClientRect();
        return { x: box.x + box.width / 2, y: box.y + box.height / 2, bottom: box.bottom };
      }),
    ),
  );
  expect(up.x).toBe(center.x);
  expect(down.x).toBe(center.x);
  expect(left.y).toBe(center.y);
  expect(right.y).toBe(center.y);
  expect(up.y).toBeLessThan(center.y);
  expect(down.y).toBeGreaterThan(center.y);
  expect(left.x).toBeLessThan(center.x);
  expect(right.x).toBeGreaterThan(center.x);
  await expect(button('下')).toBeInViewport({ ratio: 1 });
  await expect(canvas).toBeInViewport({ ratio: 1 });
  const first = await canvas.evaluate(readPlate, false);
  await button(first).click();
  await expect(button('0')).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('group', { name: '选择数字' }).locator('svg')).toHaveCount(10);
  await page.keyboard.press('Backspace');
  await expect(button('上')).toBeVisible();
  expect(await canvas.evaluate(readPlate, false)).toBe(first);
  await page.setViewportSize({ width: 375, height: 812 });
  await button('暂停').click();
  await expect(canvas).toHaveCount(0);
  await button('继续').click();
  for (let i = 0; i < 42; i++) {
    await page.waitForTimeout(375);
    const digit = await page.getByRole('group', { name: '选择数字' }).isVisible();
    const answer = await canvas.evaluate(readPlate, digit);
    if (digit && answer !== '看不出') await page.keyboard.press(answer);
    else await button(answer).click();
  }
  await expect(page.getByText('100%', { exact: true })).toBeVisible();
  await expect(page.getByText('≥180%', { exact: true })).toHaveCount(3);
  await expect(page.getByText(/作答校验 · 4 \/ 4/)).toBeVisible();
  await page.getByText('色差阈值与复测明细').click();
  await expect(page.locator('tbody tr')).toHaveCount(3);
  expect(await page.evaluate(() => document.body.scrollWidth)).toBe(375);
  await button('重新测试').click();
  await expect(button('开始测试')).toBeVisible();
});

test('misses trigger a quality warning and can be reviewed in high contrast', async ({ page }) => {
  test.setTimeout(60000);
  await page.setViewportSize({ width: 320, height: 568 });
  await gotoAndWaitForHeading(page, '/color-vision-test');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await button('Start test').click();
  for (let i = 0; i < 42; i++) {
    await page.waitForTimeout(310);
    await button('Cannot see').click();
  }
  await expect(page.getByText('0%', { exact: true })).toBeVisible();
  await expect(page.getByRole('alert').filter({ hasText: 'unreliable' })).toBeVisible();
  await page.getByText(/Review missed plates/).click();
  await button('Next').click();
  await button('Next').click();
  const canvas = page.locator('canvas[role=img]');
  const original = await canvas.evaluate(
    (element: HTMLCanvasElement) => element.toDataURL().length,
  );
  await button('Show in high contrast').click();
  expect(
    await canvas.evaluate((element: HTMLCanvasElement) => element.toDataURL().length),
  ).not.toBe(original);
  await button('Original colors').click();
  expect(await canvas.evaluate((element: HTMLCanvasElement) => element.toDataURL().length)).toBe(
    original,
  );
  await page.getByText('Compare confusion colors').click();
  await page.getByRole('slider').press('End');
  await expect(page.getByRole('slider')).toHaveValue('100');
  expect(await page.evaluate(() => document.body.scrollWidth)).toBe(320);
});
