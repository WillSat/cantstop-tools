import { expect, test } from '@playwright/test';
import { gotoAndWaitForHeading } from './helpers';

// Solve from rendered pixels, independently of the generated answer keys.
// Sample the four cardinal sectors well away from any antialiased boundaries.
function readGap(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')!;
  const { width, height } = canvas;
  const data = ctx.getImageData(0, 0, width, height).data;
  const counts = [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
  ].map(([dx, dy]) => {
    let count = 0;
    for (let dist = 155; dist < 250; dist += 2)
      for (let w = -42; w <= 42; w += 2) {
        const x = width / 2 + dx * dist + dy * w,
          y = height / 2 + dy * dist + dx * w;
        const i = 4 * (y * width + x),
          r = data[i],
          g = data[i + 1],
          b = data[i + 2];
        const high = Math.max(r, g, b);
        if (high > 195 || (high > 100 && high - Math.min(r, g, b) >= 2)) count++;
      }
    return count;
  });
  // Ignore isolated antialiasing pixels. A visible ring has three filled sectors.
  const empty = counts.filter((c) => c < 200).length;
  if (empty === 4) return '看不出';
  if (empty !== 1) throw new Error('Ambiguous ring pixels ' + counts.join(', '));
  return ['上', '右', '下', '左'][counts.indexOf(Math.min(...counts))];
}
test('all rendered color plates, including faint rings, score correctly on mobile', async ({
  page,
}) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 375, height: 812 });
  await gotoAndWaitForHeading(page, '/zh/color-vision-test');
  const canvas = page.locator('canvas[role=img]');
  expect(await canvas.evaluate(readGap)).toBe('右');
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
  await page.setViewportSize({ width: 375, height: 812 });
  await button('暂停').click();
  await expect(canvas).toHaveCount(0);
  await button('继续').click();
  for (let i = 1; i <= 49; i++) {
    await expect(page.getByText(i + ' / 49', { exact: true })).toBeVisible();
    await page.waitForTimeout(300);
    await button(await canvas.evaluate(readGap)).click();
  }
  await expect(page.getByText('100%', { exact: true })).toHaveCount(4);
  await expect(page.getByText(/作答校验 · 4 \/ 4/)).toBeVisible();
  await page.getByText('色差与自适应复测明细').click();
  await expect(page.locator('tbody tr')).toHaveCount(7);
  expect(await page.evaluate(() => document.body.scrollWidth)).toBe(375);
  await button('重新测试').click();
  await expect(button('开始测试')).toBeVisible();
});
