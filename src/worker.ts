import {
  SITE_ORIGIN,
  canonicalUrl,
  isIndexableHost,
  isIndexablePath,
  languageFromPath,
  localizedPath,
  stripLanguagePrefix,
} from './lib/site';

interface Env {
  ASSETS: {
    fetch(request: Request): Promise<Response>;
  };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    // Always serve the canonical HTTPS origin. Cloudflare's Always Use HTTPS
    // setting is preferred at the zone level, but this keeps HTTP from
    // returning a duplicate 200 page if that setting is ever disabled.
    if (url.protocol === 'http:') {
      url.protocol = 'https:';
      return Response.redirect(url.toString(), 301);
    }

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
    const language = languageFromPath(url.pathname);
    const logicalPath = stripLanguagePrefix(url.pathname);

    if (isHtml) {
      headers.set('Link', `<${canonicalUrl(url.pathname)}>; rel="canonical"`);
      headers.append(
        'Link',
        `<${canonicalUrl(localizedPath(logicalPath, 'en'))}>; rel="alternate"; hreflang="en"`,
      );
      headers.append(
        'Link',
        `<${canonicalUrl(localizedPath(logicalPath, 'zh'))}>; rel="alternate"; hreflang="zh-CN"`,
      );
      headers.append(
        'Link',
        `<${canonicalUrl(localizedPath(logicalPath, 'en'))}>; rel="alternate"; hreflang="x-default"`,
      );
      headers.set('Content-Language', language === 'zh' ? 'zh-CN' : 'en');
    }

    if (!indexableHost) {
      headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
    } else if (isHtml) {
      headers.set(
        'X-Robots-Tag',
        isIndexablePath(url.pathname) ? 'index, follow' : 'noindex, nofollow',
      );
    }

    // The SPA shell is shared by both languages. Patch the static head at the
    // edge so crawlers that do not execute JavaScript still receive the right
    // language, canonical URL, hreflang alternates and a localized fallback
    // title/description. Route-specific copy is filled in after hydration.
    let body: BodyInit | null = response.body;
    if (isHtml) {
      const enUrl = canonicalUrl(localizedPath(logicalPath, 'en'));
      const zhUrl = canonicalUrl(localizedPath(logicalPath, 'zh'));
      const currentUrl = canonicalUrl(url.pathname);
      let html = await response.text();

      if (language === 'zh') {
        html = html.replace('<html lang="en">', '<html lang="zh-CN">');
      }

      html = html
        .replace(
          /(<link rel="canonical" href=")[^"]*(" id="canonical-link")/,
          `$1${currentUrl}$2`,
        )
        .replace(
          /(<link rel="alternate" hreflang="en" href=")[^"]*(" id="hreflang-en")/,
          `$1${enUrl}$2`,
        )
        .replace(
          /(<link rel="alternate" hreflang="zh-CN" href=")[^"]*(" id="hreflang-zh")/,
          `$1${zhUrl}$2`,
        )
        .replace(
          /(<link rel="alternate" hreflang="x-default" href=")[^"]*(" id="hreflang-default")/,
          `$1${enUrl}$2`,
        )
        .replace(
          /(<meta property="og:url" content=")[^"]*(")/,
          `$1${currentUrl}$2`,
        );

      if (language === 'zh') {
        const fallbackTitle = 'Cantstop Tools · 浏览器本地工具箱';
        const fallbackDescription =
          '浏览器本地工具箱：图片、PDF、音频、文本、时间、编码、计算与人类测试。无需上传，所有处理都在本地完成。';
        html = html
          .replace(/<title>[^<]*<\/title>/, `<title>${fallbackTitle}</title>`)
          .replace(
            /(<meta\s+name="description"\s+content=")[^"]*(")/s,
            `$1${fallbackDescription}$2`,
          )
          .replace(
            /(<meta property="og:title" content=")[^"]*(")/,
            `$1${fallbackTitle}$2`,
          )
          .replace(
            /(<meta\s+property="og:description"\s+content=")[^"]*(")/s,
            `$1${fallbackDescription}$2`,
          )
          .replace(
            /(<meta name="twitter:title" content=")[^"]*(")/,
            `$1${fallbackTitle}$2`,
          )
          .replace(
            /(<meta\s+name="twitter:description"\s+content=")[^"]*(")/s,
            `$1${fallbackDescription}$2`,
          )
          .replace(
            /(<meta property="og:locale" content=")[^"]*(")/,
            '$1zh_CN$2',
          )
          .replace(
            /(<meta property="og:locale:alternate" content=")[^"]*(")/,
            '$1en_US$2',
          );
      }

      body = html;
      headers.delete('Content-Length');
      headers.delete('Content-Encoding');
      headers.delete('ETag');
    }

    return new Response(body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  },
};
