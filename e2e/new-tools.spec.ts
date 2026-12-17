import { expect, test } from '@playwright/test';
import { gotoAndWaitForHeading } from './helpers';

test('world clock converts meetings and remembers added cities', async ({ page }) => {
  await gotoAndWaitForHeading(page, '/world-clock');
  await page.getByLabel('Reference time zone').selectOption('Asia/Shanghai');
  await page.getByLabel('Meeting date and time').fill('2026-01-02T01:30');
  await expect(page.getByText('12:30:00', { exact: true })).toBeVisible();
  await page.getByLabel('Time zone to add').selectOption('Asia/Dubai');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByText('21:30:00', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Dubai' })).toBeVisible();
});

test('date calculator shifts from Friday over the weekend', async ({ page }) => {
  await gotoAndWaitForHeading(page, '/zh/date-calculator');
  await page.getByLabel('起始日期').fill('2026-01-02');
  await page.getByLabel('结束日期').fill('2026-01-05');
  await expect(page.getByText('1 个工作日 · 2 个周末日')).toBeVisible();
  await page.getByRole('button', { name: '日期加减' }).click();
  await page.getByLabel('数量').fill('1');
  await page.getByLabel('单位').selectOption('workdays');
  await expect(page.getByText('2026-01-05', { exact: true })).toBeVisible();
});

test('Unicode inspector filters zero width characters across pages', async ({ page }) => {
  await gotoAndWaitForHeading(page, '/unicode-inspector');
  await page.locator('#inspect').fill('a'.repeat(51) + '\u200b😀');
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page.getByText('U+1F600')).toBeVisible();
  await page.getByRole('checkbox', { name: 'Invisible only' }).check();
  await expect(page.getByText('U+200B')).toBeVisible();
  await expect(page.getByText('U+1F600')).toHaveCount(0);
});

test('timer, laps and full screen work independently', async ({ page }) => {
  await gotoAndWaitForHeading(page, '/timer');
  await page.getByLabel('Minutes').fill('0');
  await page.getByLabel('Seconds').fill('1');
  const timer = page.getByRole('region', { name: 'Countdown 1' });
  const watch = page.getByRole('region', { name: 'Stopwatch 2' });
  await timer.getByRole('button', { name: 'Start' }).click();
  await watch.getByRole('button', { name: 'Start' }).click();
  await watch.getByRole('button', { name: 'Lap' }).click();
  await expect(watch.getByText('Split')).toBeVisible();
  await expect(timer.getByText('Time’s up!')).toBeVisible();
  await watch.getByRole('button', { name: 'Full screen' }).click();
  await page.getByRole('button', { name: 'Exit full screen' }).click();
  await watch.getByRole('button', { name: 'Pause' }).click();
  await expect(watch.getByRole('button', { name: 'Resume' })).toBeVisible();
  await page.getByRole('button', { name: 'Add timer' }).click();
  await expect(page.getByRole('timer')).toHaveCount(3);
});

test('draws and teams use unique entries', async ({ page }) => {
  await gotoAndWaitForHeading(page, '/random');
  await page.getByLabel('Maximum').fill('1');
  await page.getByRole('button', { name: 'Generate', exact: true }).click();
  const result = page.locator('main section [role=status]');
  await expect(result).toHaveText('1');
  await page.getByRole('button', { name: 'Draw', exact: true }).click();
  await page.getByPlaceholder('One name per line').fill('Alice\nBob\nAlice\n');
  await page.getByLabel('Winners').fill('2');
  await page.getByRole('button', { name: 'Draw names' }).click();
  await expect(result).toContainText('Alice');
  await expect(result).toContainText('Bob');
  await page.getByRole('button', { name: 'Groups', exact: true }).click();
  await page.getByRole('button', { name: 'Make groups' }).click();
  await expect(result.locator('p')).toHaveCount(2);
});
