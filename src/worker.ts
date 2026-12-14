import {
  buildLinkHeader,
  contentLanguage,
  edgeHtmlUrls,
  edgeRobotsPolicy,
  transformHtml,
} from './lib/edgeHtml';
import {
  applySecurityHeaders,
  createBaseSecurityHeaders,
  createSecurityHeaders,
} from './lib/security';
import { SITE_ORIGIN, isIndexableHost, languageFromPath, stripLanguagePrefix } from './lib/site';
import { HOME_META, getRouteMeta } from './lib/tools';

interface Env {
  ASSETS: {
    fetch(request: Request): Promise<Response>;
  };
}

/** Loopback hosts keep HTTP in local development (`wrangler dev`, tests). */
const LOCAL_HOSTNAMES = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

export function isLocalHostname(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return LOCAL_HOSTNAMES.has(host) || host.endsWith('.localhost');
}

/** 204/205/304 and 1xx responses must not carry a body. */
function statusAllowsBody(status: number): boolean {
  return !(status === 204 || status === 205 || status === 304 || (status >= 100 && status < 200));
}

const ROBOTS_INDEXABLE = `User-agent: *\nAllow: /\n\nSitemap: ${SITE_ORIGIN}/sitemap.xml\n`;
const ROBOTS_DISALLOW = 'User-agent: *\nDisallow: /\n';
const SITEMAP_EMPTY =
  '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"></urlset>';

function syntheticTextResponse(
  body: string,
  options: {
    isHead: boolean;
    contentType: string;
    cacheControl: string;
    extraHeaders?: HeadersInit;
    status?: number;
  },
): Response {
  return new Response(options.isHead ? null : body, {
    status: options.status ?? 200,
    headers: createSecurityHeaders({
      'Content-Type': options.contentType,
      'Cache-Control': options.cacheControl,
      ...options.extraHeaders,
    }),
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    // Always serve the canonical HTTPS origin. Cloudflare's Always Use HTTPS
    // setting is preferred at the zone level, but this keeps HTTP from
    // returning a duplicate 200 page if that setting is ever disabled.
    // Loopback hosts are exempt so `wrangler dev` and local previews work over
    // plain HTTP.
    if (url.protocol === 'http:' && !isLocalHostname(url.hostname)) {
      const target = new URL(url.toString());
      target.protocol = 'https:';
      return new Response(null, {
        status: 301,
        headers: createSecurityHeaders({
          Location: target.toString(),
          'Cache-Control': 'public, max-age=3600',
        }),
      });
    }

    // The SPA shell is reachable at /index.html (and /zh/index.html), but its
    // canonical route is the clean root. Redirect rather than serving a
    // duplicate canonical URL or letting the client router show a 404.
    //
    // Loopback previews keep serving the shell directly: the page's CSP
    // `upgrade-insecure-requests` would otherwise rewrite a 301's loopback
    // Location to https, breaking same-origin `/index.html` fetches and
    // service-worker precaching over plain HTTP. The client router redirects
    // `/index.html` to `/` there instead.
    if (
      !isLocalHostname(url.hostname) &&
      (url.pathname === '/index.html' || url.pathname === '/zh/index.html')
    ) {
      const target = new URL(url.toString());
      target.pathname = url.pathname === '/zh/index.html' ? '/zh' : '/';
      return new Response(null, {
        status: 301,
        // No CSP here: `upgrade-insecure-requests` on a redirect would make
        // browsers upgrade the loopback Location during local previews and
        // break same-origin shell fetches (e.g. SW install).
        headers: createBaseSecurityHeaders({
          Location: target.toString(),
          'Cache-Control': 'public, max-age=3600',
        }),
      });
    }

    const indexableHost = isIndexableHost(url.hostname);
    const isHead = request.method === 'HEAD';

    // robots.txt is host-scoped. The canonical host allows crawling and points
    // at the sitemap; every other host (previews, subdomains, localhost) is
    // disallowed.
    if (url.pathname === '/robots.txt' && (request.method === 'GET' || isHead)) {
      return syntheticTextResponse(indexableHost ? ROBOTS_INDEXABLE : ROBOTS_DISALLOW, {
        isHead,
        contentType: 'text/plain; charset=utf-8',
        cacheControl: 'public, max-age=300',
      });
    }

    // Subdomains and preview hosts do not expose their own sitemap.
    if (url.pathname === '/sitemap.xml' && !indexableHost && (request.method === 'GET' || isHead)) {
      return syntheticTextResponse(SITEMAP_EMPTY, {
        isHead,
        contentType: 'application/xml; charset=utf-8',
        cacheControl: 'public, max-age=300',
        extraHeaders: { 'X-Robots-Tag': 'noindex, nofollow, noarchive' },
      });
    }

    const response = await env.ASSETS.fetch(request);
    const headers = new Headers(response.headers);
    applySecurityHeaders(headers);

    const contentType = (headers.get('content-type') ?? '').toLowerCase();
    const isHtml = contentType.includes('text/html');
    const language = languageFromPath(url.pathname);
    const logicalPath = stripLanguagePrefix(url.pathname);
    const urls = edgeHtmlUrls(url.pathname);
    const robots = edgeRobotsPolicy(url.hostname, url.pathname, isHtml);

    // Every response follows the host/path robots policy (X-Robots-Tag is not
    // limited to HTML: preview hosts mark JS/CSS/JSON noindex as well).
    if (robots.header) {
      headers.set('X-Robots-Tag', robots.header);
    }

    if (isHtml) {
      headers.set('Link', buildLinkHeader(urls));
      headers.set('Content-Language', contentLanguage(language));
    }

    // Only GET 200 HTML is rewritten. HEAD, 304, 204, redirects and every
    // non-HTML response pass their status/body through untouched (no .text()
    // call, no body on 304/HEAD).
    const canRewrite =
      request.method === 'GET' && response.status === 200 && isHtml && response.body !== null;

    if (canRewrite) {
      const original = await response.text();
      const html = transformHtml(original, {
        pathname: url.pathname,
        meta: getRouteMeta(logicalPath) ?? HOME_META,
        robots: robots.meta,
      });

      // The body changed: stale validators/lengths/encodings no longer apply.
      headers.delete('Content-Length');
      headers.delete('Content-Encoding');
      headers.delete('ETag');
      // Never let HTML be cached as a long-lived immutable asset; host-scoped
      // robots/canonical/meta output depends on the request hostname and path.
      if (!headers.has('Cache-Control')) {
        headers.set('Cache-Control', 'public, max-age=0, must-revalidate');
      }

      return new Response(html, {
        status: response.status,
        statusText: response.statusText,
        headers,
      });
    }

    const body = isHead || !statusAllowsBody(response.status) ? null : response.body;
    return new Response(body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  },
};
