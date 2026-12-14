// @vitest-environment node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import worker, { isLocalHostname } from './worker';
import { buildLinkHeader, edgeHtmlUrls, escapeHtml } from './lib/edgeHtml';
import {
  BASE_SECURITY_HEADERS,
  CONTENT_SECURITY_POLICY,
  JSON_LD_SCRIPT_HASH,
  SECURITY_HEADERS,
} from './lib/security';
import { ABOUT_META, HOME_META, getRouteMeta } from './lib/tools';
import { SITE_ORIGIN } from './lib/site';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const INDEX_HTML = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

type AssetHandler = (request: Request) => Response | Promise<Response>;

function stubEnv(handler: AssetHandler) {
  const calls: Request[] = [];
  const env = {
    ASSETS: {
      fetch: async (request: Request) => {
        calls.push(request);
        return handler(request);
      },
    },
  };
  return { env, calls };
}

const HTML_HEADERS = {
  'Content-Type': 'text/html; charset=utf-8',
  'Cache-Control': 'public, max-age=0, must-revalidate',
  ETag: '"index-etag"',
  'Content-Length': String(Buffer.byteLength(INDEX_HTML)),
  'Content-Encoding': 'gzip',
} as const;

function indexHtmlResponse(extraHeaders: Record<string, string> = {}): Response {
  return new Response(INDEX_HTML, {
    status: 200,
    headers: { ...HTML_HEADERS, ...extraHeaders },
  });
}

function request(url: string, init?: RequestInit): Request {
  return new Request(url, init);
}

function expectSecurityHeaders(response: Response) {
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
    expect(response.headers.get(name), name).toBe(value);
  }
  expect(response.headers.get('content-security-policy')).toBe(CONTENT_SECURITY_POLICY);
}

function expectRedirectSecurityHeaders(response: Response) {
  for (const [name, value] of Object.entries(BASE_SECURITY_HEADERS)) {
    expect(response.headers.get(name), name).toBe(value);
  }
  // Redirects are bodyless; omitting CSP avoids UIR rewriting loopback Location.
  expect(response.headers.get('content-security-policy')).toBeNull();
}

function metaContent(html: string, attr: 'name' | 'property', key: string): string | null {
  for (const match of html.matchAll(/<meta\b(?:"[^"]*"|'[^']*'|[^'">])*>/gi)) {
    const tag = match[0];
    if (!new RegExp(`\\s${attr}\\s*=\\s*(?:"${key}"|'${key}')`, 'i').test(tag)) continue;
    return tag.match(/\scontent\s*=\s*"([^"]*)"/i)?.[1] ?? null;
  }
  return null;
}

function linkHref(html: string, id: string): string | null {
  for (const match of html.matchAll(/<link\b(?:"[^"]*"|'[^']*'|[^'">])*>/gi)) {
    const tag = match[0];
    if (!new RegExp(`\\sid\\s*=\\s*(?:"${id}"|'${id}')`, 'i').test(tag)) continue;
    return tag.match(/\shref\s*=\s*"([^"]*)"/i)?.[1] ?? null;
  }
  return null;
}

function titleText(html: string): string | null {
  return html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? null;
}

function htmlLang(html: string): string | null {
  return html.match(/<html\b[^>]*\slang\s*=\s*"([^"]*)"/i)?.[1] ?? null;
}

function jsonLdBlock(html: string): string {
  return html.match(/<script type="application\/ld\+json">[\s\S]*?<\/script>/)?.[0] ?? '';
}

function expectHtmlMeta(
  html: string,
  expected: { pathname: string; title: string; description: string; robots: string },
) {
  const { currentUrl, enUrl, zhUrl, language } = edgeHtmlUrls(expected.pathname);
  const zh = language === 'zh';
  const title = escapeHtml(expected.title);
  const description = escapeHtml(expected.description);

  expect(htmlLang(html)).toBe(zh ? 'zh-CN' : 'en');
  expect(titleText(html)).toBe(title);
  expect(metaContent(html, 'name', 'description')).toBe(description);
  expect(metaContent(html, 'property', 'og:title')).toBe(title);
  expect(metaContent(html, 'property', 'og:description')).toBe(description);
  expect(metaContent(html, 'name', 'twitter:title')).toBe(title);
  expect(metaContent(html, 'name', 'twitter:description')).toBe(description);
  expect(metaContent(html, 'property', 'og:url')).toBe(currentUrl);
  expect(metaContent(html, 'property', 'og:locale')).toBe(zh ? 'zh_CN' : 'en_US');
  expect(metaContent(html, 'property', 'og:locale:alternate')).toBe(zh ? 'en_US' : 'zh_CN');
  expect(metaContent(html, 'name', 'robots')).toBe(expected.robots);

  expect(linkHref(html, 'canonical-link')).toBe(currentUrl);
  expect(linkHref(html, 'hreflang-en')).toBe(enUrl);
  expect(linkHref(html, 'hreflang-zh')).toBe(zhUrl);
  expect(linkHref(html, 'hreflang-default')).toBe(enUrl);
}

describe('host handling', () => {
  it('identifies loopback hosts for HTTP dev exemption', () => {
    for (const host of ['localhost', 'LOCALHOST', 'app.localhost', '127.0.0.1', '::1', '[::1]']) {
      expect(isLocalHostname(host), host).toBe(true);
    }
    for (const host of ['cantstop.win', 'preview.cantstop.win', '127.0.0.2', 'example.com']) {
      expect(isLocalHostname(host), host).toBe(false);
    }
  });

  it('redirects non-loopback HTTP requests to HTTPS with security headers', async () => {
    const { env, calls } = stubEnv(() => new Response('unexpected'));
    const response = await worker.fetch(request('http://cantstop.win/calculator?q=1'), env);
    expect(response.status).toBe(301);
    expect(response.body).toBeNull();
    expect(response.headers.get('location')).toBe('https://cantstop.win/calculator?q=1');
    expect(response.headers.get('cache-control')).toBe('public, max-age=3600');
    expectSecurityHeaders(response);
    expect(calls).toHaveLength(0);
  });

  it('redirects non-canonical HTTP hosts too', async () => {
    const { env } = stubEnv(() => new Response('unexpected'));
    const response = await worker.fetch(request('http://preview.example.com/path'), env);
    expect(response.status).toBe(301);
    expect(response.headers.get('location')).toBe('https://preview.example.com/path');
    expectSecurityHeaders(response);
  });

  it('exempts localhost, 127.0.0.1 and [::1] from the HTTPS redirect', async () => {
    for (const origin of ['http://localhost:8787', 'http://127.0.0.1:8787', 'http://[::1]:8787']) {
      const { env, calls } = stubEnv(() => indexHtmlResponse());
      const response = await worker.fetch(request(`${origin}/calculator`), env);
      expect(response.status, origin).toBe(200);
      expect(calls, origin).toHaveLength(1);
      expect(response.headers.get('location'), origin).toBeNull();
      expectSecurityHeaders(response);
    }
  });

  it('redirects direct shell URLs to their canonical root route', async () => {
    for (const [source, target] of [
      ['https://cantstop.win/index.html?ref=nav', 'https://cantstop.win/?ref=nav'],
      ['https://cantstop.win/zh/index.html', 'https://cantstop.win/zh'],
    ] as const) {
      const { env, calls } = stubEnv(() => new Response('unexpected'));
      const response = await worker.fetch(request(source), env);
      expect(response.status, source).toBe(301);
      expect(response.headers.get('location'), source).toBe(target);
      expect(response.body, source).toBeNull();
      expectRedirectSecurityHeaders(response);
      expect(calls, source).toHaveLength(0);
    }
  });

  it('serves the shell at /index.html on loopback for SW precaching', async () => {
    for (const source of [
      'http://localhost:8787/index.html',
      'http://127.0.0.1:8787/zh/index.html?q=1',
    ]) {
      const { env, calls } = stubEnv(() => indexHtmlResponse());
      const response = await worker.fetch(request(source), env);
      expect(response.status, source).toBe(200);
      expect(response.headers.get('location'), source).toBeNull();
      expect(calls, source).toHaveLength(1);
      expectSecurityHeaders(response);
      const html = await response.text();
      // Canonical URLs still normalize the direct shell path.
      const pathname = new URL(source).pathname;
      expect(linkHref(html, 'canonical-link')).toBe(edgeHtmlUrls(pathname).currentUrl);
    }
  });
});

describe('host-scoped robots.txt and sitemap.xml', () => {
  it('allows crawling on the canonical host and disallows elsewhere', async () => {
    const { env, calls } = stubEnv(() => new Response('unexpected'));

    const canonical = await worker.fetch(request(`${SITE_ORIGIN}/robots.txt`), env);
    expect(canonical.status).toBe(200);
    expect(canonical.headers.get('content-type')).toBe('text/plain; charset=utf-8');
    expect(canonical.headers.get('cache-control')).toBe('public, max-age=300');
    expect(canonical.headers.get('x-robots-tag')).toBeNull();
    expect(await canonical.text()).toBe(
      `User-agent: *\nAllow: /\n\nSitemap: ${SITE_ORIGIN}/sitemap.xml\n`,
    );
    expectSecurityHeaders(canonical);

    for (const url of [
      'https://preview.cantstop.win/robots.txt',
      'http://localhost:8787/robots.txt',
    ]) {
      const response = await worker.fetch(request(url), env);
      expect(response.status, url).toBe(200);
      expect(await response.text(), url).toBe('User-agent: *\nDisallow: /\n');
      expect(response.headers.get('x-robots-tag'), url).toBeNull();
      expectSecurityHeaders(response);
    }

    expect(calls).toHaveLength(0);
  });

  it('returns an empty sitemap on non-canonical hosts with cache and robots headers', async () => {
    const { env, calls } = stubEnv(() => new Response('unexpected'));
    const response = await worker.fetch(request('https://preview.cantstop.win/sitemap.xml'), env);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('application/xml; charset=utf-8');
    expect(response.headers.get('cache-control')).toBe('public, max-age=300');
    expect(response.headers.get('x-robots-tag')).toBe('noindex, nofollow, noarchive');
    expect(await response.text()).toBe(
      '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"></urlset>',
    );
    expectSecurityHeaders(response);
    expect(calls).toHaveLength(0);
  });

  it('passes the canonical-host sitemap through to ASSETS, preserving cache headers', async () => {
    const sitemap = `<?xml version="1.0" encoding="UTF-8"?><urlset></urlset>`;
    const { env, calls } = stubEnv(
      () =>
        new Response(sitemap, {
          status: 200,
          headers: {
            'Content-Type': 'application/xml; charset=utf-8',
            'Cache-Control': 'public, max-age=600',
            ETag: '"sitemap-etag"',
          },
        }),
    );
    const response = await worker.fetch(request(`${SITE_ORIGIN}/sitemap.xml`), env);
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('public, max-age=600');
    expect(response.headers.get('etag')).toBe('"sitemap-etag"');
    expect(response.headers.get('x-robots-tag')).toBeNull();
    expect(await response.text()).toBe(sitemap);
    expectSecurityHeaders(response);
    expect(calls).toHaveLength(1);
  });

  it('handles HEAD for synthetic and pass-through metadata responses', async () => {
    const { env, calls } = stubEnv(
      () =>
        new Response('<urlset/>', {
          status: 200,
          headers: { 'Content-Type': 'application/xml', 'Cache-Control': 'private, max-age=0' },
        }),
    );

    const robots = await worker.fetch(
      request(`${SITE_ORIGIN}/robots.txt`, { method: 'HEAD' }),
      env,
    );
    expect(robots.status).toBe(200);
    expect(robots.body).toBeNull();
    expect(robots.headers.get('content-type')).toBe('text/plain; charset=utf-8');
    expectSecurityHeaders(robots);

    const sitemapHead = await worker.fetch(
      request('https://preview.cantstop.win/sitemap.xml', { method: 'HEAD' }),
      env,
    );
    expect(sitemapHead.status).toBe(200);
    expect(sitemapHead.body).toBeNull();
    expect(sitemapHead.headers.get('x-robots-tag')).toBe('noindex, nofollow, noarchive');
    expectSecurityHeaders(sitemapHead);

    const canonicalSitemapHead = await worker.fetch(
      request(`${SITE_ORIGIN}/sitemap.xml`, { method: 'HEAD' }),
      env,
    );
    expect(canonicalSitemapHead.status).toBe(200);
    expect(canonicalSitemapHead.body).toBeNull();
    expect(canonicalSitemapHead.headers.get('cache-control')).toBe('private, max-age=0');
    expect(calls).toHaveLength(1);
  });
});

describe('HTML edge rewriting', () => {
  it('injects English route meta for tool routes', async () => {
    const meta = getRouteMeta('/calculator')!;
    const { env } = stubEnv(() => indexHtmlResponse());
    const response = await worker.fetch(request(`${SITE_ORIGIN}/calculator`), env);
    expect(response.status).toBe(200);
    expectSecurityHeaders(response);
    expect(response.headers.get('content-type')).toBe('text/html; charset=utf-8');
    expect(response.headers.get('cache-control')).toBe('public, max-age=0, must-revalidate');
    expect(response.headers.get('content-language')).toBe('en');
    expect(response.headers.get('link')).toBe(buildLinkHeader(edgeHtmlUrls('/calculator')));
    expect(response.headers.get('x-robots-tag')).toBe('index, follow');
    // Rewritten body: stale validators/length/encoding are removed.
    expect(response.headers.get('etag')).toBeNull();
    expect(response.headers.get('content-length')).toBeNull();
    expect(response.headers.get('content-encoding')).toBeNull();

    const html = await response.text();
    expectHtmlMeta(html, {
      pathname: '/calculator',
      title: meta.title[0],
      description: meta.description[0],
      robots: 'index, follow',
    });
    // Scripts and JSON-LD are untouched.
    expect(jsonLdBlock(html)).toBe(jsonLdBlock(INDEX_HTML));
    expect(html).toContain('<script src="/scripts/boot.js"></script>');
    expect(html).toContain('<script src="/scripts/head.js"></script>');
    expect(JSON_LD_SCRIPT_HASH).toMatch(/^sha256-/);
  });

  it('injects Chinese route meta for /zh tool routes', async () => {
    const meta = getRouteMeta('/super-resolution')!;
    const { env } = stubEnv(() => indexHtmlResponse());
    const response = await worker.fetch(request(`${SITE_ORIGIN}/zh/super-resolution`), env);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-language')).toBe('zh-CN');
    expect(response.headers.get('x-robots-tag')).toBe('index, follow');
    expectSecurityHeaders(response);

    const html = await response.text();
    expectHtmlMeta(html, {
      pathname: '/zh/super-resolution',
      title: meta.title[1],
      description: meta.description[1],
      robots: 'index, follow',
    });
    expect(meta.description[1]).toContain('自托管');
    expect(html).not.toContain(escapeHtml(HOME_META.description[1]));
  });

  it('uses home meta for / and /zh and handles /calculator/', async () => {
    const { env } = stubEnv(() => indexHtmlResponse());

    const enHome = await worker.fetch(request(`${SITE_ORIGIN}/`), env);
    const enHomeHtml = await enHome.text();
    expectHtmlMeta(enHomeHtml, {
      pathname: '/',
      title: HOME_META.title[0],
      description: HOME_META.description[0],
      robots: 'index, follow',
    });

    const zhHome = await worker.fetch(request(`${SITE_ORIGIN}/zh`), env);
    const zhHomeHtml = await zhHome.text();
    expectHtmlMeta(zhHomeHtml, {
      pathname: '/zh',
      title: HOME_META.title[1],
      description: HOME_META.description[1],
      robots: 'index, follow',
    });
    expect(zhHome.headers.get('x-robots-tag')).toBe('index, follow');

    const trailing = await worker.fetch(request(`${SITE_ORIGIN}/calculator/`), env);
    const trailingHtml = await trailing.text();
    const meta = getRouteMeta('/calculator')!;
    expectHtmlMeta(trailingHtml, {
      pathname: '/calculator',
      title: meta.title[0],
      description: meta.description[0],
      robots: 'index, follow',
    });
    expect(linkHref(trailingHtml, 'canonical-link')).toBe(`${SITE_ORIGIN}/calculator`);
  });

  it('uses about meta for /about', async () => {
    const { env } = stubEnv(() => indexHtmlResponse());
    const response = await worker.fetch(request(`${SITE_ORIGIN}/about`), env);
    const html = await response.text();
    expectHtmlMeta(html, {
      pathname: '/about',
      title: ABOUT_META.title[0],
      description: ABOUT_META.description[0],
      robots: 'index, follow',
    });
  });

  it('falls back to localized home meta and noindex for unknown routes', async () => {
    const { env } = stubEnv(() => indexHtmlResponse());

    const en = await worker.fetch(request(`${SITE_ORIGIN}/definitely-not-a-route`), env);
    expect(en.status).toBe(200);
    expect(en.headers.get('x-robots-tag')).toBe('noindex, nofollow');
    const enHtml = await en.text();
    expectHtmlMeta(enHtml, {
      pathname: '/definitely-not-a-route',
      title: HOME_META.title[0],
      description: HOME_META.description[0],
      robots: 'noindex, nofollow',
    });

    const zh = await worker.fetch(request(`${SITE_ORIGIN}/zh/definitely-not-a-route`), env);
    expect(zh.headers.get('x-robots-tag')).toBe('noindex, nofollow');
    const zhHtml = await zh.text();
    expectHtmlMeta(zhHtml, {
      pathname: '/zh/definitely-not-a-route',
      title: HOME_META.title[1],
      description: HOME_META.description[1],
      robots: 'noindex, nofollow',
    });
  });

  it('marks non-canonical hosts noindex at the edge while keeping canonical URLs', async () => {
    const meta = getRouteMeta('/calculator')!;
    const { env } = stubEnv(() => indexHtmlResponse());
    const response = await worker.fetch(request('https://preview.cantstop.win/calculator'), env);
    expect(response.headers.get('x-robots-tag')).toBe('noindex, nofollow, noarchive');
    expectSecurityHeaders(response);
    const html = await response.text();
    expect(metaContent(html, 'name', 'robots')).toBe('noindex, nofollow, noarchive');
    expect(linkHref(html, 'canonical-link')).toBe(`${SITE_ORIGIN}/calculator`);
    expect(titleText(html)).toBe(escapeHtml(meta.title[0]));
  });

  it('preserves an explicit HTML cache-control from ASSETS and supplies a safe default when absent', async () => {
    const custom = stubEnv(() => indexHtmlResponse({ 'Cache-Control': 'no-store' }));
    const customResponse = await worker.fetch(request(`${SITE_ORIGIN}/`), custom.env);
    expect(customResponse.headers.get('cache-control')).toBe('no-store');

    const bare = stubEnv(
      () =>
        new Response(INDEX_HTML, {
          status: 200,
          headers: { 'Content-Type': 'text/html; charset=utf-8' },
        }),
    );
    const bareResponse = await worker.fetch(request(`${SITE_ORIGIN}/calculator`), bare.env);
    expect(bareResponse.headers.get('cache-control')).toBe('public, max-age=0, must-revalidate');
  });
});

describe('HEAD, 304, 204 and empty-body handling', () => {
  it('returns null body for HEAD HTML without rewriting or deleting validators', async () => {
    const { env } = stubEnv(
      () =>
        new Response(INDEX_HTML, {
          status: 200,
          headers: {
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'public, max-age=0, must-revalidate',
            ETag: '"index-etag"',
            'Content-Length': String(Buffer.byteLength(INDEX_HTML)),
          },
        }),
    );
    const response = await worker.fetch(
      request(`${SITE_ORIGIN}/calculator`, { method: 'HEAD' }),
      env,
    );
    expect(response.status).toBe(200);
    expect(response.body).toBeNull();
    expect(response.headers.get('etag')).toBe('"index-etag"');
    expect(response.headers.get('content-length')).toBe(String(Buffer.byteLength(INDEX_HTML)));
    expect(response.headers.get('link')).toBe(buildLinkHeader(edgeHtmlUrls('/calculator')));
    expect(response.headers.get('content-language')).toBe('en');
    expect(response.headers.get('x-robots-tag')).toBe('index, follow');
    expectSecurityHeaders(response);
    expect(await response.text()).toBe('');
  });

  it('passes 304 responses through with status, null body and validators preserved', async () => {
    const { env } = stubEnv(
      () =>
        new Response(null, {
          status: 304,
          headers: {
            'Content-Type': 'text/html; charset=utf-8',
            ETag: '"index-etag"',
            'Cache-Control': 'public, max-age=0, must-revalidate',
          },
        }),
    );
    const response = await worker.fetch(request(`${SITE_ORIGIN}/calculator`), env);
    expect(response.status).toBe(304);
    expect(response.body).toBeNull();
    expect(response.headers.get('etag')).toBe('"index-etag"');
    expect(response.headers.get('cache-control')).toBe('public, max-age=0, must-revalidate');
    expect(response.headers.get('link')).toBe(buildLinkHeader(edgeHtmlUrls('/calculator')));
    expectSecurityHeaders(response);
    expect(await response.text()).toBe('');
  });

  it('passes 304 without content-type through untouched', async () => {
    const { env } = stubEnv(
      () => new Response(null, { status: 304, headers: { ETag: '"js-etag"' } }),
    );
    const response = await worker.fetch(request(`${SITE_ORIGIN}/assets/app.js`), env);
    expect(response.status).toBe(304);
    expect(response.body).toBeNull();
    expect(response.headers.get('etag')).toBe('"js-etag"');
    expect(response.headers.get('link')).toBeNull();
    expect(response.headers.get('x-robots-tag')).toBeNull();
    expectSecurityHeaders(response);
  });

  it('passes 204 responses through with a null body', async () => {
    const { env } = stubEnv(
      () => new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } }),
    );
    const response = await worker.fetch(request(`${SITE_ORIGIN}/favicon.ico`), env);
    expect(response.status).toBe(204);
    expect(response.body).toBeNull();
    expect(response.headers.get('cache-control')).toBe('no-store');
    expectSecurityHeaders(response);

    const preview = await worker.fetch(request('https://preview.cantstop.win/favicon.ico'), env);
    expect(preview.status).toBe(204);
    expect(preview.body).toBeNull();
    expect(preview.headers.get('x-robots-tag')).toBe('noindex, nofollow, noarchive');
  });

  it('leaves a 200 HTML response with a null body rewritten only in headers', async () => {
    const { env } = stubEnv(
      () =>
        new Response(null, {
          status: 200,
          headers: { 'Content-Type': 'text/html; charset=utf-8', ETag: '"empty"' },
        }),
    );
    const response = await worker.fetch(request(`${SITE_ORIGIN}/calculator`), env);
    expect(response.status).toBe(200);
    expect(response.body).toBeNull();
    expect(response.headers.get('etag')).toBe('"empty"');
    expect(response.headers.get('link')).toBe(buildLinkHeader(edgeHtmlUrls('/calculator')));
    expect(response.headers.get('x-robots-tag')).toBe('index, follow');
    expectSecurityHeaders(response);
  });

  it('handles an empty-string HTML body without throwing', async () => {
    const { env } = stubEnv(
      () =>
        new Response('', {
          status: 200,
          headers: { 'Content-Type': 'text/html; charset=utf-8', ETag: '"empty-body"' },
        }),
    );
    const response = await worker.fetch(request(`${SITE_ORIGIN}/`), env);
    expect(response.status).toBe(200);
    expect(await response.text()).toBe('');
    expect(response.headers.get('etag')).toBeNull();
    expect(response.headers.get('cache-control')).toBe('public, max-age=0, must-revalidate');
    expect(response.headers.get('link')).toBe(buildLinkHeader(edgeHtmlUrls('/')));
    expectSecurityHeaders(response);
  });
});

describe('non-HTML pass-through', () => {
  it('preserves asset bodies, cache headers and validators; adds security headers only', async () => {
    const { env, calls } = stubEnv(
      () =>
        new Response('console.log("ok");', {
          status: 200,
          headers: {
            'Content-Type': 'text/javascript; charset=utf-8',
            'Cache-Control': 'public, max-age=31536000, immutable',
            ETag: '"js-etag"',
          },
        }),
    );
    const response = await worker.fetch(request(`${SITE_ORIGIN}/assets/app-abc123.js`), env);
    expect(response.status).toBe(200);
    expect(await response.text()).toBe('console.log("ok");');
    expect(response.headers.get('content-type')).toBe('text/javascript; charset=utf-8');
    expect(response.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
    expect(response.headers.get('etag')).toBe('"js-etag"');
    expect(response.headers.get('link')).toBeNull();
    expect(response.headers.get('content-language')).toBeNull();
    expect(response.headers.get('x-robots-tag')).toBeNull();
    expectSecurityHeaders(response);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe(`${SITE_ORIGIN}/assets/app-abc123.js`);
  });

  it('applies host robots policy to non-HTML responses on preview hosts', async () => {
    const { env } = stubEnv(
      () =>
        new Response('{"ok":true}', {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
    );
    const response = await worker.fetch(
      request('https://preview.cantstop.win/ai/models/manifest.json'),
      env,
    );
    expect(response.status).toBe(200);
    expect(response.headers.get('x-robots-tag')).toBe('noindex, nofollow, noarchive');
    expect(await response.text()).toBe('{"ok":true}');
    expectSecurityHeaders(response);
  });

  it('preserves non-200 statuses and bodies', async () => {
    for (const status of [400, 404, 500]) {
      const { env } = stubEnv(
        () =>
          new Response('error body', {
            status,
            headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
          }),
      );
      const response = await worker.fetch(request(`${SITE_ORIGIN}/missing`), env);
      expect(response.status, String(status)).toBe(status);
      expect(await response.text(), String(status)).toBe('error body');
      expect(response.headers.get('cache-control'), String(status)).toBe('no-store');
      expectSecurityHeaders(response);
    }
  });

  it('leaves non-GET requests to ASSETS without HTML rewriting', async () => {
    const { env, calls } = stubEnv(
      () =>
        new Response('{"ok":true}', {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
    );
    const response = await worker.fetch(
      request(`${SITE_ORIGIN}/api`, { method: 'POST', body: '{}' }),
      env,
    );
    expect(response.status).toBe(200);
    expect(response.headers.get('x-robots-tag')).toBeNull();
    expect(await response.text()).toBe('{"ok":true}');
    expect(calls).toHaveLength(1);
    expect(calls[0].method).toBe('POST');
  });
});
