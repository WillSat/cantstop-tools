/*
 * Cantstop Tools boot script.
 *
 * Must stay a classic, parser-blocking script at the top of <head>: it runs
 * before the page paints so a stored Chinese preference can redirect to /zh
 * without flashing the English UI, and so the document language is correct
 * for the first paint.
 *
 * This file is intentionally tiny, dependency-free and ES5-compatible.
 * CSP: covered by script-src 'self' (no inline script).
 */
(function () {
  try {
    var path = location.pathname;
    var isZh = path === '/zh' || path.indexOf('/zh/') === 0;
    var stored = localStorage.getItem('cantstop-language');
    if (!isZh && stored === 'zh') {
      location.replace('/zh' + (path === '/' ? '' : path) + location.search + location.hash);
      return;
    }
    if (isZh) localStorage.setItem('cantstop-language', 'zh');
    document.documentElement.lang = isZh ? 'zh-CN' : 'en';
  } catch (e) {
    /* Storage or navigation can be unavailable (private mode, embedded views). */
  }
})();
