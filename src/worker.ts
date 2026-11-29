import { SITE_ORIGIN, canonicalUrl, isIndexableHost, isIndexablePath } from './lib/site';

interface Env {
  ASSETS: {
    fetch(request: Request): Promise<Response>;
  };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const indexableHost = isIndexableHost(url.hostname);

    // robots.txt is host-scoped. The canonical host allows crawling and points
    // at the sitemap; every other host (previews, subdomains) is disallowed.
    if (url.pathname === '/robots.txt') {
      const body = indexableHost
        ? `User-agent: *\nAllow: /\n\nSitemap: ${SITE_ORIGIN}/sitemap.xml\n`
        : 'User-agent: *\nDisallow: /\n';
      return new Response(body, {
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          'Cache-Control': 'public, max-age=300',
        },
      });
    }

    // Subdomains do not expose their own sitemap.
    if (url.pathname === '/sitemap.xml' && !indexableHost) {
      return new Response(
        '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"></urlset>',
        {
          headers: {
            'Content-Type': 'application/xml; charset=utf-8',
            'Cache-Control': 'public, max-age=300',
            'X-Robots-Tag': 'noindex, nofollow, noarchive',
          },
        },
      );
    }

    const response = await env.ASSETS.fetch(request);
    const headers = new Headers(response.headers);
    const contentType = headers.get('content-type') ?? '';

    const isHtml = contentType.includes('text/html');
    if (isHtml) {
      headers.set('Link', `<${canonicalUrl(url.pathname)}>; rel="canonical"`);
    }

    if (!indexableHost) {
      headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
    } else if (isHtml) {
      headers.set(
        'X-Robots-Tag',
        isIndexablePath(url.pathname) ? 'index, follow' : 'noindex, nofollow',
      );
    }

    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  },
};
