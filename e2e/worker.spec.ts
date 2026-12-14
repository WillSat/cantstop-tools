import { spawn, type ChildProcess } from 'node:child_process';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import process from 'node:process';
import { expect, test, type Page } from '@playwright/test';
import { createTempDir, writeSmallPng } from './fixtures';

/**
 * Worker / CSP verification against `wrangler dev`.
 *
 * Skipped by default so CI does not need to start a second server; run with:
 *
 *   RUN_WORKER_E2E=1 npx playwright test e2e/worker.spec.ts
 *
 * Covers the edge security header set, route metadata for English/Chinese,
 * canonical/robots behavior on loopback, asset-first caching for /assets and
 * /ai, the `/index.html` loopback behavior, service-worker shell install over
 * Worker HTTP, and real-browser CSP checks on calculator, LaTeX and image
 * conversion (no `securitypolicyviolation` events, no console errors).
 */

const RUN_WORKER = process.env.RUN_WORKER_E2E === '1';

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      server.close(() => resolve(port));
    });
  });
}

function rawRequest(
  port: number,
  requestPath: string,
  headers: Record<string, string> = {},
): Promise<{ status: number; headers: http.IncomingHttpHeaders; body: string }> {
  return new Promise((resolve, reject) => {
    const request = http.request(
      { host: '127.0.0.1', port, path: requestPath, method: 'GET', headers },
      (response) => {
        const chunks: Buffer[] = [];
        response.on('data', (chunk: Buffer) => chunks.push(chunk));
        response.on('end', () =>
          resolve({
            status: response.statusCode ?? 0,
            headers: response.headers,
            body: Buffer.concat(chunks).toString('utf8'),
          }),
        );
      },
    );
    request.on('error', reject);
    request.end();
  });
}

async function waitForServer(port: number, timeoutMs = 30_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/robots.txt`);
      if (response.ok) return;
    } catch {
      // Not listening yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`wrangler dev did not start on port ${port} in time`);
}

async function stopServer(child: ChildProcess): Promise<void> {
  if (child.pid) {
    try {
      process.kill(-child.pid, 'SIGTERM');
    } catch {
      child.kill('SIGTERM');
    }
  }
  await new Promise<void>((resolve) => {
    const timer = setTimeout(() => {
      if (child.pid) {
        try {
          process.kill(-child.pid, 'SIGKILL');
        } catch {
          child.kill('SIGKILL');
        }
      }
      resolve();
    }, 5_000);
    child.once('exit', () => {
      clearTimeout(timer);
      resolve();
    });
  });
}

async function collectA11y(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const store = window as Window & { __cspViolations?: unknown[] };
    store.__cspViolations = [];
    document.addEventListener('securitypolicyviolation', (event) => {
      store.__cspViolations?.push({
        violatedDirective: event.violatedDirective,
        blockedURI: event.blockedURI,
      });
    });
  });
}

test.describe('Worker security headers and CSP', () => {
  test.skip(!RUN_WORKER, 'Set RUN_WORKER_E2E=1 to run wrangler dev Worker checks.');
  test.describe.configure({ mode: 'serial' });
  test.setTimeout(180_000);

  let port: number;
  let child: ChildProcess;
  let tempCleanup: (() => void) | undefined;

  test.beforeAll(async () => {
    port = await freePort();
    const wranglerBin = path.join(process.cwd(), 'node_modules', 'wrangler', 'bin', 'wrangler.js');
    child = spawn(
      process.execPath,
      [
        wranglerBin,
        'dev',
        '--port',
        String(port),
        '--ip',
        '127.0.0.1',
        '--show-interactive-dev-session=false',
      ],
      {
        cwd: process.cwd(),
        env: { ...process.env, WRANGLER_SEND_METRICS: 'false' },
        stdio: 'ignore',
        detached: true,
      },
    );
    await waitForServer(port);
  });

  test.afterAll(async () => {
    if (child) await stopServer(child);
    tempCleanup?.();
  });

  test('security headers, route metadata, robots/sitemap and asset caching', async () => {
    const base = `http://127.0.0.1:${port}`;
    const calc = await fetch(`${base}/calculator`);
    expect(calc.status).toBe(200);
    const csp = calc.headers.get('content-security-policy') ?? '';
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("'wasm-unsafe-eval'");
    expect(csp).toContain("font-src 'self' data:");
    expect(csp).toContain("worker-src 'self' blob:");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(calc.headers.get('x-frame-options')).toBe('DENY');
    expect(calc.headers.get('x-content-type-options')).toBe('nosniff');
    expect(calc.headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin');
    expect(calc.headers.get('permissions-policy')).toBe(
      'camera=(), microphone=(self), geolocation=()',
    );
    expect(calc.headers.get('strict-transport-security')).toContain('max-age=31536000');
    expect(calc.headers.get('cross-origin-resource-policy')).toBe('same-origin');
    expect(calc.headers.get('content-language')).toBe('en');
    expect(calc.headers.get('x-robots-tag')).toBe('noindex, nofollow, noarchive');
    expect(calc.headers.get('link')).toContain(
      '<https://cantstop.win/calculator>; rel="canonical"',
    );
    expect(calc.headers.get('link')).toContain('hreflang="zh-CN"');

    const calcHtml = await calc.text();
    expect(calcHtml).toContain('<title>Advanced Calculator · Cantstop Tools</title>');
    expect(calcHtml).toContain('<html lang="en"');
    expect(calcHtml).toContain('rel="canonical" href="https://cantstop.win/calculator"');
    expect(calcHtml).toContain('hreflang="zh-CN" href="https://cantstop.win/zh/calculator"');
    expect(calcHtml).not.toContain('__DSH');

    const zh = await fetch(`${base}/zh/calculator`);
    expect(zh.status).toBe(200);
    expect(zh.headers.get('content-language')).toBe('zh-CN');
    const zhHtml = await zh.text();
    expect(zhHtml).toContain('<html lang="zh-CN"');
    expect(zhHtml).toContain('高级计算');
    expect(zhHtml).toContain('rel="canonical" href="https://cantstop.win/zh/calculator"');

    // Loopback /index.html serves the shell (no 301) with canonical pointing at `/`.
    const index = await rawRequest(port, '/index.html?x=1');
    expect(index.status).toBe(200);
    expect(index.body).toContain('Cantstop Tools');
    expect(String(index.headers.link)).toContain('<https://cantstop.win/>; rel="canonical"');
    expect(String(index.headers.link)).toContain(
      '<https://cantstop.win/zh>; rel="alternate"; hreflang="zh-CN"',
    );
    const zhIndex = await rawRequest(port, '/zh/index.html');
    expect(zhIndex.status).toBe(200);
    expect(String(zhIndex.headers.link)).toContain('<https://cantstop.win/zh>; rel="canonical"');

    // Non-loopback HTTP requests redirect to HTTPS (Host header, query preserved).
    const canonicalHost = await rawRequest(port, '/calculator?q=1', { Host: 'cantstop.win' });
    expect(canonicalHost.status).toBe(301);
    // `wrangler dev`'s local HTTP proxy rewrites the absolute Location scheme to
    // its own local protocol; the Worker itself emits https (covered by
    // src/worker.test.ts). Assert the canonical host and preserved query here.
    expect(canonicalHost.headers.location).toMatch(/^https?:\/\/cantstop\.win\/calculator\?q=1$/);
    expect(canonicalHost.headers['strict-transport-security']).toContain('max-age=31536000');

    // robots.txt / sitemap.xml are host-scoped on loopback.
    const robots = await fetch(`${base}/robots.txt`);
    expect(robots.status).toBe(200);
    expect(await robots.text()).toBe('User-agent: *\nDisallow: /\n');
    const sitemap = await fetch(`${base}/sitemap.xml`);
    expect(sitemap.status).toBe(200);
    expect(sitemap.headers.get('x-robots-tag')).toBe('noindex, nofollow, noarchive');
    expect(await sitemap.text()).toContain('<urlset');

    // Asset-first paths: immutable caching + noindex, no Worker CSP.
    const home = await fetch(`${base}/`);
    const indexHtml = await home.text();
    const entry = /\/assets\/index-[A-Za-z0-9_-]+\.js/.exec(indexHtml)?.[0] ?? '';
    expect(entry).not.toBe('');
    const asset = await fetch(`${base}${entry}`);
    expect(asset.status).toBe(200);
    expect(asset.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
    expect(asset.headers.get('x-robots-tag')).toBe('noindex, nofollow, noarchive');
    expect(asset.headers.get('content-security-policy')).toBeNull();

    const modelManifest = await fetch(`${base}/ai/models/manifest.json`);
    expect(modelManifest.status).toBe(200);
    expect(modelManifest.headers.get('cache-control')).toBe('public, max-age=0, must-revalidate');
    const ortManifest = await fetch(`${base}/ai/ort/1.31.1/manifest.json`);
    expect(ortManifest.status).toBe(200);
    expect(ortManifest.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');

    const sw = await fetch(`${base}/sw.js`);
    expect(sw.status).toBe(200);
    expect(sw.headers.get('cache-control')).toBe('no-cache, no-store, must-revalidate');
    expect(sw.headers.get('service-worker-allowed')).toBe('/');
    expect(sw.headers.get('content-security-policy')).toContain("worker-src 'self' blob:");
  });

  test('real browser: CSP clean on key pages, SW shell install over Worker HTTP', async ({
    page,
    context,
  }) => {
    const base = `http://127.0.0.1:${port}`;
    const temp = createTempDir('cantstop-worker-');
    tempCleanup = temp.cleanup;
    const imagePath = path.join(temp.dir, 'worker-sample.png');
    writeSmallPng(imagePath, 96, 96);

    await collectA11y(page);
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') consoleErrors.push(message.text());
    });
    page.on('pageerror', (error) => pageErrors.push(error.message));

    // SW shell install over plain HTTP wrangler dev.
    await page.goto(`${base}/`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('h1');
    await page.waitForFunction(() => Boolean(navigator.serviceWorker?.controller), null, {
      timeout: 30_000,
    });
    await expect
      .poll(
        async () =>
          page.evaluate(async () => {
            const keys = await caches.keys();
            const shellKey = keys.find((key) => key.startsWith('cantstop-shell-'));
            if (!shellKey) return false;
            const cache = await caches.open(shellKey);
            return Boolean(
              ((await cache.match('/index.html')) || (await cache.match('/'))) &&
              (await cache.keys()).some((request) =>
                new URL(request.url).pathname.startsWith('/assets/'),
              ),
            );
          }),
        { timeout: 30_000 },
      )
      .toBe(true);

    // Calculator + LaTeX (MathLive fonts/models) under CSP.
    await page.goto(`${base}/calculator`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#latex-source');
    await page.fill('#latex-source', '2+3*4');
    await page.getByRole('button', { name: 'Evaluate', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Copy value' })).toBeVisible({
      timeout: 30_000,
    });
    await page.goto(`${base}/latex`, { waitUntil: 'domcontentloaded' });
    await expect
      .poll(async () => page.locator('.checkerboard svg').count(), { timeout: 30_000 })
      .toBeGreaterThan(0);

    // Image conversion worker under CSP (`worker-src 'self' blob:`).
    await page.goto(`${base}/image?tab=convert`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#image-panel-convert input[type="file"]');
    await page.locator('#image-panel-convert input[type="file"]').setInputFiles(imagePath);
    await expect
      .poll(
        async () =>
          page
            .locator('[data-job-status]')
            .evaluateAll((els) => els.map((el) => el.getAttribute('data-job-status'))),
        { timeout: 20_000 },
      )
      .toEqual(['ready']);
    await page.getByRole('button', { name: 'Convert 1 image' }).click();
    await expect
      .poll(
        async () =>
          page
            .locator('[data-job-status]')
            .evaluateAll((els) => els.map((el) => el.getAttribute('data-job-status'))),
        { timeout: 60_000 },
      )
      .toEqual(['done']);

    // Loopback `/index.html` stays 200 for the SW, and the client redirects it
    // to `/` offline as well as online.
    await page.goto(`${base}/index.html`, { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('kept in the browser');
    await context.setOffline(true);
    await page.evaluate(() => window.dispatchEvent(new Event('offline')));
    await page.goto(`${base}/index.html`, { waitUntil: 'domcontentloaded', timeout: 30_000 });
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('kept in the browser');
    await context.setOffline(false);

    const violations = await page.evaluate(
      () => (window as Window & { __cspViolations?: unknown[] }).__cspViolations ?? [],
    );
    expect(violations).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });
});
