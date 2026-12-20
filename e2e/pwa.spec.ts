import { expect, test, type Locator, type Page } from '@playwright/test';
import { gotoAndWaitForHeading, trackErrors } from './helpers';

/**
 * PWA / offline lifecycle against the production preview server.
 *
 * Runs serially in a single browser context because the service worker and
 * Cache Storage state are per-context. Covers:
 * - SW registration + shell precache; Offline menu state, focus trap and restore,
 * - offline reload of `/`, direct `/index.html`, a previously visited tool, and
 *   `/zh/index.html` -> `/zh`,
 * - clearing the offline cache while offline (reconnect warning, app not cached,
 *   AI model cache removed, `cantstop:cache-cleared` event),
 * - reconnect + reload rebuilding the shell, and clearing while online.
 */

const OFFLINE_MENU_BUTTON = 'footer button[aria-haspopup="dialog"]';

interface ShellState {
  keys: string[];
  shellKey: string | null;
  total: number;
  hasIndex: boolean;
  assets: number;
  ready: boolean;
}

async function shellState(page: Page): Promise<ShellState> {
  return page.evaluate(async () => {
    const keys = await caches.keys();
    const shellKey = keys.find((key) => key.startsWith('cantstop-shell-')) ?? null;
    if (!shellKey) {
      return { keys, shellKey: null, total: 0, hasIndex: false, assets: 0, ready: false };
    }
    const cache = await caches.open(shellKey);
    const requests = await cache.keys();
    const hasIndex = Boolean((await cache.match('/index.html')) || (await cache.match('/')));
    const assets = requests.filter((request) =>
      new URL(request.url).pathname.startsWith('/assets/'),
    ).length;
    return {
      keys,
      shellKey,
      total: requests.length,
      hasIndex,
      assets,
      ready: hasIndex && assets > 0,
    };
  });
}

async function openOfflineMenu(page: Page): Promise<{ trigger: Locator; dialog: Locator }> {
  const trigger = page
    .locator(OFFLINE_MENU_BUTTON)
    .filter({ hasText: /Offline|离线/ })
    .first();
  await trigger.click();
  const dialog = page.getByRole('dialog');
  await dialog.waitFor({ state: 'visible', timeout: 5_000 });
  return { trigger, dialog };
}

test.describe('PWA offline lifecycle', () => {
  test.describe.configure({ mode: 'serial' });
  test.setTimeout(180_000);

  test('offline shell, direct /index.html, cache clear/rebuild and focus handling', async ({
    page,
    context,
  }) => {
    const errors = trackErrors(page);

    await gotoAndWaitForHeading(page, '/');
    await page.waitForFunction(() => Boolean(navigator.serviceWorker?.controller), null, {
      timeout: 30_000,
    });
    await expect.poll(async () => (await shellState(page)).ready, { timeout: 30_000 }).toBe(true);
    const initialShell = await shellState(page);
    expect(initialShell.hasIndex).toBe(true);
    expect(initialShell.assets).toBeGreaterThan(0);
    // Local preview serves /index.html directly, while production redirects it.
    // Both must cache the unredirected root response for offline navigation.
    const shellSource = await page.evaluate(async () => {
      const response = await caches.match('/index.html');
      return { url: response?.url, redirected: response?.redirected };
    });
    expect(shellSource).toEqual({ url: new URL('/', page.url()).href, redirected: false });

    // Menu state + dialog focus trap and focus restoration.
    const { trigger, dialog } = await openOfflineMenu(page);
    await expect(dialog).toHaveAttribute('aria-modal', 'true');
    await expect(dialog).toContainText(/Offline & install/);
    await expect(dialog).toContainText(/app cached/);
    await page.waitForTimeout(200);
    const initialFocusInside = await page.evaluate(() => {
      const open = document.querySelector('[role="dialog"]');
      return Boolean(open && open.contains(document.activeElement));
    });
    expect(initialFocusInside).toBe(true);
    let trapped = true;
    for (let index = 0; index < 10; index += 1) {
      await page.keyboard.press('Tab');
      const inside = await page.evaluate(() => {
        const open = document.querySelector('[role="dialog"]');
        return Boolean(open && open.contains(document.activeElement));
      });
      if (!inside) {
        trapped = false;
        break;
      }
    }
    expect(trapped).toBe(true);
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden', timeout: 3_000 });
    await expect(trigger).toBeFocused();

    // Visit a tool online so its lazy chunk is warm-cached for offline use.
    await gotoAndWaitForHeading(page, '/calculator');
    await page.waitForTimeout(900);
    await gotoAndWaitForHeading(page, '/');
    await page.waitForTimeout(300);

    // Offline: reload home, then open /index.html directly.
    await context.setOffline(true);
    await page.evaluate(() => window.dispatchEvent(new Event('offline')));
    await page.reload({ waitUntil: 'domcontentloaded', timeout: 30_000 });
    await expect(page.getByRole('heading', { level: 1 })).toContainText('kept in the browser');
    await page.goto('/index.html?x=1', { waitUntil: 'domcontentloaded', timeout: 30_000 });
    // The client redirect to the home route preserves the query string.
    await expect(page).toHaveURL(/\/\?x=1$/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('kept in the browser');

    // Previously visited tool works offline from the runtime cache.
    await page.goto('/calculator', { waitUntil: 'domcontentloaded', timeout: 30_000 });
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Advanced Calculator', {
      timeout: 15_000,
    });

    // Seed an AI-model cache and a cache-cleared listener before opening the menu offline.
    await gotoAndWaitForHeading(page, '/');
    await page.evaluate(async () => {
      const store = window as Window & { __clearedEvents?: unknown[] };
      store.__clearedEvents = [];
      window.addEventListener('cantstop:cache-cleared', (event) => {
        store.__clearedEvents?.push((event as CustomEvent).detail);
      });
      const cache = await caches.open('cantstop-ai-models-v2');
      await cache.put('/ai/models/fake-test', new Response('fake-model-bytes'));
    });

    const offlineMenu = await openOfflineMenu(page);
    await expect(offlineMenu.dialog).toContainText(/Offline/);
    await expect(offlineMenu.dialog).toContainText(/app cached/);
    await expect(offlineMenu.dialog).toContainText('AI models', { timeout: 10_000 });

    // Clear while offline: first click arms confirmation, second clears.
    const clearButton = offlineMenu.dialog.getByRole('button', { name: /Clear offline cache/ });
    await clearButton.click();
    await expect(
      offlineMenu.dialog.getByRole('button', { name: /Click again to clear cache/ }),
    ).toBeVisible();
    await offlineMenu.dialog.getByRole('button', { name: /Click again to clear cache/ }).click();

    await expect(offlineMenu.dialog).toContainText(/Reconnect/, { timeout: 15_000 });
    await expect(offlineMenu.dialog).toContainText(/app not cached/);
    await expect(offlineMenu.dialog).toContainText(/Reconnect to the network/);

    const afterOfflineClear = await page.evaluate(async () => {
      const keys = (await caches.keys()).filter((key) => key.startsWith('cantstop-'));
      const store = window as Window & { __clearedEvents?: unknown[] };
      return { keys, clearedEvents: store.__clearedEvents ?? [] };
    });
    expect(afterOfflineClear.keys).toEqual([]);
    expect(afterOfflineClear.clearedEvents.length).toBeGreaterThanOrEqual(1);
    await expect(clearButton).toBeDisabled();
    await page.keyboard.press('Escape');
    await offlineMenu.dialog.waitFor({ state: 'hidden', timeout: 3_000 });

    // Reconnect + reload: the shell is rebuilt and cached again.
    await context.setOffline(false);
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await page.reload({ waitUntil: 'domcontentloaded', timeout: 30_000 });
    await page.waitForSelector('h1');
    await expect.poll(async () => (await shellState(page)).ready, { timeout: 30_000 }).toBe(true);
    const onlineMenu = await openOfflineMenu(page);
    await expect(onlineMenu.dialog).toContainText(/app cached/);
    await expect(onlineMenu.dialog).toContainText(/Online/);

    // Clear while online: shell is rebuilt immediately.
    await onlineMenu.dialog.getByRole('button', { name: /Clear offline cache/ }).click();
    await onlineMenu.dialog.getByRole('button', { name: /Click again to clear cache/ }).click();
    // Wait for the post-clear status + enabled button before pressing Escape:
    // the dialog intentionally ignores Escape while `clearing` is true, and the
    // generic help copy also contains "cached again" before the clear starts.
    await expect(onlineMenu.dialog).toContainText(
      /Offline cache cleared and the app shell was cached again/,
      { timeout: 30_000 },
    );
    await expect(
      onlineMenu.dialog.getByRole('button', { name: /Clear offline cache/ }),
    ).toBeEnabled({ timeout: 30_000 });
    await expect.poll(async () => (await shellState(page)).ready, { timeout: 30_000 }).toBe(true);
    await expect(onlineMenu.dialog).toContainText(/app cached/);
    await page.keyboard.press('Escape');
    await onlineMenu.dialog.waitFor({ state: 'hidden', timeout: 3_000 });

    // Chinese shell: online redirect /zh/index.html -> /zh, then offline direct navigation.
    await gotoAndWaitForHeading(page, '/zh/index.html');
    await expect(page).toHaveURL(/\/zh$/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('留在浏览器里');
    await expect.poll(async () => (await shellState(page)).ready, { timeout: 30_000 }).toBe(true);
    await context.setOffline(true);
    await page.evaluate(() => window.dispatchEvent(new Event('offline')));
    await page.goto('/zh/index.html', { waitUntil: 'domcontentloaded', timeout: 30_000 });
    await expect(page).toHaveURL(/\/zh$/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('留在浏览器里');
    await context.setOffline(false);

    expect(errors).toEqual([]);
  });
});
