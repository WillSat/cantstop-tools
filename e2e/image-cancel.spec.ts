import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { createTempDir, writeNoisePng } from './fixtures';
import { gotoAndWaitForHeading, trackErrors } from './helpers';

/**
 * Image conversion Stop/cancel E2E.
 *
 * Uses five large noisy PNGs encoded to AVIF so the batch stays in flight long
 * enough to click Stop deterministically. Covers:
 * - Stop cancels in-flight and queued jobs, returns them to `ready` (not error),
 * - no job is left stuck in `queued`/`converting`, and the restart completes,
 * - single-file cancel and restart also work.
 */
const LARGE_FILES = 5;

async function jobStatuses(page: Page): Promise<string[]> {
  return page
    .locator('[data-job-status]')
    .evaluateAll((els) => els.map((el) => el.getAttribute('data-job-status') ?? ''));
}

test.describe('image conversion cancellation', () => {
  test.describe.configure({ mode: 'serial' });
  test.setTimeout(180_000);

  let tempDir: string;
  let cleanup: () => void;
  let largeFiles: string[];

  test.beforeAll(() => {
    const temp = createTempDir('cantstop-cancel-');
    tempDir = temp.dir;
    cleanup = temp.cleanup;
    largeFiles = Array.from({ length: LARGE_FILES }, (_, index) => {
      const file = path.join(tempDir, `large-${index + 1}.png`);
      writeNoisePng(file, 1600, 1200, 1000 + index);
      return file;
    });
  });

  test.afterAll(() => {
    cleanup?.();
  });

  test('Stop cancels queued and in-flight jobs, then restart completes', async ({ page }) => {
    const errors = trackErrors(page);
    await gotoAndWaitForHeading(page, '/image?tab=convert');

    // AVIF encoding is slow enough to keep the batch active while Stop is clicked.
    const avif = page.getByRole('button', { name: /^AVIF/ });
    await avif.click();
    await expect(avif).toHaveAttribute('aria-pressed', 'true');

    const fileInput = page.locator('#image-panel-convert input[type="file"]');
    await fileInput.setInputFiles(largeFiles);
    await expect
      .poll(
        async () => {
          const states = await jobStatuses(page);
          return (
            states.length === LARGE_FILES && states.every((s) => s === 'ready' || s === 'done')
          );
        },
        { timeout: 30_000 },
      )
      .toBe(true);

    await page.getByRole('button', { name: `Convert ${LARGE_FILES} images` }).click();
    const stop = page.getByRole('button', { name: 'Stop conversion' });
    await stop.waitFor({ state: 'visible', timeout: 5_000 });
    await stop.click();

    // Jobs settle back to ready/done quickly; nothing may remain queued or error.
    await expect
      .poll(
        async () => {
          const states = await jobStatuses(page);
          if (states.length !== LARGE_FILES) return false;
          return states.every((state) => state === 'ready' || state === 'done');
        },
        { timeout: 15_000 },
      )
      .toBe(true);
    const afterStop = await jobStatuses(page);
    expect(afterStop).not.toContain('queued');
    expect(afterStop).not.toContain('converting');
    expect(afterStop).not.toContain('error');
    await expect(page.getByRole('button', { name: 'Stop conversion' })).toHaveCount(0);
    await expect(page.locator('[data-job-status="error"]')).toHaveCount(0);
    await expect.poll(async () => page.locator('body').innerText()).toMatch(/Conversion stopped/i);

    // Restart and let all five finish.
    await page.getByRole('button', { name: `Convert ${LARGE_FILES} images` }).click();
    await expect
      .poll(
        async () => {
          const states = await jobStatuses(page);
          return states.length === LARGE_FILES && states.every((s) => s === 'done');
        },
        { timeout: 150_000 },
      )
      .toBe(true);
    await expect(page.locator('[data-job-status="error"]')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Converted images' })).toBeVisible();

    // Clear and verify single-file cancel + restart on a fresh queue.
    await page.getByRole('button', { name: 'Clear list' }).click();
    await expect(page.locator('[data-job-status]')).toHaveCount(0);
    await fileInput.setInputFiles(largeFiles[0]);
    await expect
      .poll(
        async () => {
          const states = await jobStatuses(page);
          return states.length === 1 && states[0] === 'ready';
        },
        { timeout: 30_000 },
      )
      .toBe(true);

    await page.getByRole('button', { name: 'Convert 1 image' }).click();
    const stopSingle = page.getByRole('button', { name: 'Stop conversion' });
    await stopSingle.waitFor({ state: 'visible', timeout: 5_000 });
    await stopSingle.click();
    await expect
      .poll(
        async () => {
          const states = await jobStatuses(page);
          return states.length === 1 && (states[0] === 'ready' || states[0] === 'done');
        },
        { timeout: 15_000 },
      )
      .toBe(true);
    expect(await jobStatuses(page)).not.toContain('error');
    await expect(page.locator('[data-job-status="error"]')).toHaveCount(0);

    await page.getByRole('button', { name: 'Convert 1 image' }).click();
    await expect
      .poll(
        async () => {
          const states = await jobStatuses(page);
          return states.length === 1 && states[0] === 'done';
        },
        { timeout: 120_000 },
      )
      .toBe(true);

    expect(errors).toEqual([]);
  });
});
