/*
 * Cantstop Tools head script.
 *
 * Must stay a classic, parser-blocking script at the end of <head>, after the
 * static meta/link tags and before the body paints:
 *  1. keeps canonical / hreflang / og:url / og:locale in sync with the URL
 *     (the Worker does the same at the edge for non-JS crawlers),
 *  2. marks non-canonical hosts noindex in the document meta (the Worker also
 *     sends X-Robots-Tag),
 *  3. restores the saved theme and theme-color before first paint to avoid a
 *     flash of the wrong theme.
 *
 * It deliberately does NOT rewrite <title> or <meta name="description">:
 * the Worker injects route-specific copy for both languages, and React's
 * usePageMeta takes over after hydration. Overwriting them here would replace
 * route meta with generic fallback copy.
 *
 * This file is intentionally tiny, dependency-free and ES5-compatible.
 * CSP: covered by script-src 'self' (no inline script).
 */
(function () {
  try {
    var origin = 'https://cantstop.win';
    var path = location.pathname;
    var isZh = path === '/zh' || path.indexOf('/zh/') === 0;
    var logical = isZh ? path.slice(3) || '/' : path;
    logical = logical === '/' ? '/' : logical.replace(/\/+$/, '');
    if (logical === '/index.html') logical = '/';
    var enUrl = origin + (logical === '/' ? '/' : logical);
    var zhUrl = origin + '/zh' + (logical === '/' ? '' : logical);
    var currentUrl = isZh ? zhUrl : enUrl;

    document.documentElement.lang = isZh ? 'zh-CN' : 'en';

    function setHref(id, href) {
      var element = document.getElementById(id);
      if (element) element.setAttribute('href', href);
    }
    setHref('canonical-link', currentUrl);
    setHref('hreflang-en', enUrl);
    setHref('hreflang-zh', zhUrl);
    setHref('hreflang-default', enUrl);

    var ogUrl = document.querySelector('meta[property="og:url"]');
    if (ogUrl) ogUrl.setAttribute('content', currentUrl);
    var ogLocale = document.querySelector('meta[property="og:locale"]');
    if (ogLocale) ogLocale.setAttribute('content', isZh ? 'zh_CN' : 'en_US');
    var ogLocaleAlt = document.querySelector('meta[property="og:locale:alternate"]');
    if (ogLocaleAlt) ogLocaleAlt.setAttribute('content', isZh ? 'en_US' : 'zh_CN');

    if (location.hostname !== 'cantstop.win') {
      var robots = document.getElementById('robots-meta');
      if (robots) robots.setAttribute('content', 'noindex, nofollow');
    }
  } catch (e) {
    /* URL or DOM APIs can be unavailable in embedded views. */
  }

  try {
    var stored = localStorage.getItem('cantstop-theme-mode');
    var explicit = stored === 'light' || stored === 'dark';
    var dark =
      stored === 'dark' || (!explicit && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.classList.toggle('dark', dark);
    document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
    var themeColor = document.querySelector('meta[name="theme-color"]');
    if (themeColor) themeColor.setAttribute('content', dark ? '#0e0f0d' : '#f5f2ea');
  } catch (e) {
    /* Storage or matchMedia can be unavailable; the React theme hook retries. */
  }
})();
