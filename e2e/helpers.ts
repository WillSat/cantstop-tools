import type { Page } from '@playwright/test';

/** Every registered tool route (kept in sync with `src/data/tools.json`; `tools.test.ts` checks the registry). */
export const TOOL_ROUTES = [
  '/mindmap',
  '/image',
  '/super-resolution',
  '/pdf',
  '/spectrogram',
  '/metronome',
  '/encoder',
  '/timestamp',
  '/symbols',
  '/regex',
  '/fancy-text',
  '/reaction-test',
  '/schulte-table',
  '/chmod',
  '/base-converter',
  '/data-converter',
  '/calculator',
  '/crontab',
  '/latex',
  '/world-clock',
  '/date-calculator',
  '/unicode-inspector',
  '/timer',
  '/random',
  '/color',
  '/chart',
  '/color-test',
  '/image-privacy',
  '/color-vision-test',
  '/screen-test',
] as const;

export const ALL_ROUTES = ['/', ...TOOL_ROUTES, '/about'] as const;

/** Home plus one deep tool route in Chinese, to cover the `/zh` basename. */
export const ZH_ROUTES = ['/zh', '/zh/calculator'] as const;

/**
 * Collect console errors and uncaught page errors. Call once per page before
 * navigating; assert the returned array is empty after the flow settles.
 */
export function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console.error: ${message.text()}`);
  });
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  return errors;
}

/** Navigate and wait until a visible `<h1>` confirms the lazy route rendered. */
export async function gotoAndWaitForHeading(page: Page, path: string): Promise<void> {
  await page.goto(path, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('h1', { state: 'visible', timeout: 20_000 });
}
