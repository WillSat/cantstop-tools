import { existsSync } from 'node:fs';
import { defineConfig, devices } from '@playwright/test';

/**
 * Playwright configuration for end-to-end tests against the production build.
 *
 * The tests run against `vite preview` on http://127.0.0.1:4173, so `dist/`
 * must exist before Playwright starts. `npm run test:e2e` builds first via the
 * `pretest:e2e` hook; in CI the workflow runs `npm run build` explicitly and
 * then `npx playwright test`.
 *
 * Browser selection:
 * - CI (or any non-macOS machine): Playwright's bundled Chromium, installed
 *   with `npx playwright install --with-deps chromium`.
 * - Local macOS with Google Chrome installed: reuses the system Chrome
 *   (`channel: 'chrome'`) so no browser download is needed.
 * - Set `PLAYWRIGHT_CHANNEL=chrome` or `PLAYWRIGHT_CHANNEL=chromium` to force
 *   one or the other (e.g. to reproduce CI locally).
 */
const LOCAL_CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

function resolveChannel(): 'chrome' | undefined {
  const forced = process.env.PLAYWRIGHT_CHANNEL?.trim().toLowerCase();
  if (forced === 'chrome') return 'chrome';
  if (forced === 'chromium' || forced === 'bundled') return undefined;
  if (!process.env.CI && process.platform === 'darwin' && existsSync(LOCAL_CHROME_PATH)) {
    return 'chrome';
  }
  return undefined;
}

const channel = resolveChannel();
const baseURL = 'http://127.0.0.1:4173';
const isCI = Boolean(process.env.CI);

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  workers: isCI ? 2 : undefined,
  reporter: isCI
    ? [['github'], ['html', { open: 'never' }]]
    : [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        ...(channel ? { channel } : {}),
      },
    },
  ],
  webServer: {
    // --bypass-lock lets the preview server start even when another Vite
    // preview/dev process for this project is already running locally (Vite 8
    // otherwise rejects a second preview process for the same project).
    command: 'npm run preview -- --port 4173 --strictPort --host 127.0.0.1 --bypass-lock',
    url: baseURL,
    reuseExistingServer: !isCI,
    timeout: 120_000,
  },
});
