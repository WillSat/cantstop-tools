import { expect, test } from '@playwright/test';

test('settings can collapse and reopen without erasing paused spectral history', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/spectrogram');
  const settings = page.getByRole('button', { name: 'Spectrogram settings' });
  const min = page.getByRole('spinbutton', { name: /Min frequency/ });
  await min.fill('120');
  await min.press('Enter');
  await expect(min).toHaveValue('120');
  await page.getByRole('button', { name: 'Restore defaults' }).click();
  await expect(min).toHaveValue('10');
  await page.getByRole('button', { name: /Play test sweep/ }).click();
  const canvas = page.locator('canvas');
  const hasTrace = () =>
    canvas.evaluate((el: HTMLCanvasElement) => {
      const ctx = el.getContext('2d')!;
      const { data } = ctx.getImageData(
        0,
        Math.floor(el.height * 0.51),
        el.width,
        Math.floor(el.height * 0.4),
      );
      for (let i = 0; i < data.length; i += 4)
        if (data[i] > 100 && data[i] > 2 * data[i + 1]) return true;
      return false;
    });
  await expect.poll(hasTrace).toBe(true);
  await page.getByRole('button', { name: 'Pause playback' }).click();
  const width = (await canvas.boundingBox())!.width;
  await settings.click();
  await expect.poll(async () => (await canvas.boundingBox())!.width).toBeGreaterThan(width);
  await expect.poll(hasTrace).toBe(true);
  await settings.click();
  await expect.poll(async () => (await canvas.boundingBox())!.width).toBe(width);
  await expect.poll(hasTrace).toBe(true);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save screenshot as PNG' }).click();
  expect((await download).suggestedFilename()).toMatch(/^spectrogram-.*\.png$/);
  await page.setViewportSize({ width: 320, height: 640 });
  await settings.click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(settings).toBeFocused();
  await expect(page.getByRole('button', { name: 'Play audio' })).toBeVisible();
});

test('a 1 kHz microphone signal is measured and its track is released on stop', async ({
  page,
}) => {
  await page.goto('/spectrogram');
  await page.evaluate(() => {
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
      value: async () => {
        const context = new AudioContext();
        const oscillator = context.createOscillator();
        const output = context.createMediaStreamDestination();
        oscillator.frequency.value = 1000;
        oscillator.connect(output);
        oscillator.start();
        Object.assign(window, { testMic: output.stream });
        return output.stream;
      },
    });
  });
  await page.getByRole('button', { name: 'Turn on microphone' }).click();
  const frequency = page.locator('dl dd').first().locator('span').first();
  await expect
    .poll(async () => Math.abs(Number(await frequency.textContent()) - 1000))
    .toBeLessThan(10);
  await page.getByRole('button', { name: 'Turn off microphone' }).click();
  await expect(page.getByText('Frozen', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save screenshot as PNG' })).toBeEnabled();
  await page.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(frequency).toHaveText('—');
  expect(
    await page.evaluate(
      () => (window as unknown as Window & { testMic: MediaStream }).testMic.active,
    ),
  ).toBe(false);
});
