import { expect, test } from '@playwright/test';
import { trackErrors } from './helpers';

test.describe('mobile layout regressions', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('mind map top bar stays one compact row; view, theme and pages stay reachable', async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await page.goto('/mindmap');
    await page.getByRole('button', { name: 'New file' }).first().click();
    const rootTrigger = page.locator('[data-mm-root-title]');
    await expect(rootTrigger).toBeVisible();

    // The single-row mobile bar must not wrap into stacked rows over the canvas.
    const barHeight = await rootTrigger.evaluate(
      (element) => element.closest('.flex-nowrap')?.getBoundingClientRect().height ?? 0,
    );
    expect(barHeight).toBeGreaterThan(0);
    expect(barHeight).toBeLessThanOrEqual(52);
    const overflow = await page.evaluate(() => ({
      doc: document.documentElement.scrollWidth,
      win: window.innerWidth,
    }));
    expect(overflow.doc).toBeLessThanOrEqual(overflow.win);

    // View + theme live in the settings sheet on mobile rather than the bar.
    await page.locator('button[data-mm-settings]').click();
    const panel = page.locator('[role="dialog"][data-mm-settings]');
    await expect(panel).toBeVisible();
    await panel.getByRole('button', { name: 'Outline', exact: true }).click();
    await panel.getByRole('button', { name: 'Dark', exact: true }).click();
    await panel.getByRole('button', { name: 'Close', exact: true }).click();
    await expect(page.locator('.mm-outline-safe-top')).toBeVisible();
    await expect(page.locator('html')).toHaveClass(/dark/);

    await page.locator('button[data-mm-settings]').click();
    await panel.getByRole('button', { name: 'Canvas', exact: true }).click();
    await panel.getByRole('button', { name: 'Close', exact: true }).click();
    await expect(page.locator('.mm-outline-safe-top')).toHaveCount(0);

    // Root page navigation and "new root" remain available from the compact pill.
    await rootTrigger.click();
    await page.getByRole('menuitem', { name: 'New root page' }).click();
    await expect(rootTrigger).toContainText('2/2');
    expect(errors).toEqual([]);
  });

  test('spectrogram peak-hold switch knob stays centered on its track', async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto('/spectrogram');
    await page.getByRole('button', { name: 'Spectrogram settings' }).click();
    const toggle = page.getByRole('switch', { name: 'Peak hold' });
    await expect(toggle).toBeVisible();

    const snapshot = async () =>
      toggle.evaluate((element) => {
        const track = element.querySelector('span');
        const knob = track?.querySelector('span');
        if (!track || !knob) return null;
        const trackBox = track.getBoundingClientRect();
        const knobBox = knob.getBoundingClientRect();
        return {
          centerDelta: knobBox.top + knobBox.height / 2 - (trackBox.top + trackBox.height / 2),
          leftGap: knobBox.left - trackBox.left,
          rightGap: trackBox.right - knobBox.right,
        };
      });

    const enabled = await snapshot();
    expect(enabled).not.toBeNull();
    expect(Math.abs(enabled!.centerDelta)).toBeLessThanOrEqual(1);
    expect(enabled!.leftGap).toBeGreaterThanOrEqual(2);
    expect(enabled!.rightGap).toBeGreaterThanOrEqual(2);

    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-checked', 'false');
    await expect
      .poll(async () => Math.abs((await snapshot())?.centerDelta ?? 99))
      .toBeLessThanOrEqual(1);
    await expect.poll(async () => (await snapshot())?.leftGap ?? 99).toBeLessThan(enabled!.leftGap);
    const disabled = await snapshot();
    expect(disabled!.leftGap).toBeLessThan(enabled!.leftGap);
    expect(disabled!.rightGap).toBeGreaterThan(enabled!.rightGap);
    expect(errors).toEqual([]);
  });
});
