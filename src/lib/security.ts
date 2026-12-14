/**
 * Edge security policy shared by the Worker (all responses), the CSP
 * verification script and tests.
 *
 * ── Content-Security-Policy notes ────────────────────────────────────────────
 * The app is fully self-hosted: no CDN, no remote fonts, no third-party API.
 * The only network destinations are same-origin (`connect-src 'self'`), which
 * covers:
 *   - hashed Vite chunks under /assets/*,
 *   - the self-hosted ONNX Runtime Web bundle under /ai/ort/1.31.1/* imported
 *     dynamically from the super-resolution worker,
 *   - self-hosted model chunks under /ai/models/* (revisioned paths).
 *
 * `'wasm-unsafe-eval'` (not `'unsafe-eval'`) is required to compile the ONNX
 * Runtime WebAssembly module. Workers are bundled by Vite as same-origin
 * modules, and ORT may spawn blob workers, hence `worker-src 'self' blob:`.
 * `img-src data: blob:` covers canvas thumbnails / object URLs; `media-src
 * 'self' blob:` covers local audio previews; `style-src 'unsafe-inline'` is
 * required by React inline style attributes and MathLive's shadow DOM
 * styles; `'unsafe-inline'` is deliberately NOT allowed for scripts.
 *
 * `font-src 'self' data:`: every app font is self-hosted under /assets/*, but
 * MathLive's bundled stylesheet loads `KaTeX_Size3-Regular.woff2` (needed for
 * large delimiters) and Vite inlines that small font as a `data:font/woff2`
 * URL. Verified in real Chrome against the built app: `font-src 'self'`
 * triggered a CSP violation and blocked that font on /calculator and /latex,
 * so `data:` is allowed for fonts (same-document bytes only; no remote
 * origins). This is also compatible with pdf.js's data-URI font path. All
 * network origins remain restricted to 'self'.
 *
 * Inline scripts in index.html:
 *   - boot.js / head.js are external self-hosted classic scripts ('self'),
 *   - the remaining inline script is the JSON-LD data block. Chrome does not
 *     enforce script-src on non-executable data blocks (verified in Chrome
 *     against a page with `script-src 'self'` and a JSON-LD block: no
 *     `securitypolicyviolation` event fires, while an executable inline script
 *     is blocked). Some CSP implementations and future browsers may still
 *     check data blocks, so its exact SHA-256 is listed in script-src. The
 *     hash is computed over the raw text content between <script ...> and
 *     </script> in index.html and is verified by `scripts/verify-csp.mjs` and
 *     `src/lib/security.test.ts`; update it if the JSON-LD block is edited.
 *
 * `upgrade-insecure-requests` is safe for local development: browsers treat
 * http://localhost, http://127.0.0.1 and http://[::1] as potentially
 * trustworthy origins and do not upgrade their same-origin requests (verified
 * in Chrome against an HTTP localhost page).
 *
 * HSTS omits `preload`: preload is a long-lived commitment requiring every
 * current and future subdomain to be HTTPS-only, which is not guaranteed for
 * this project. `includeSubDomains` and a one-year max-age are kept.
 */

/** SHA-256 of the inline JSON-LD script body in index.html (base64). */
export const JSON_LD_SCRIPT_HASH = 'sha256-odBgAxUqxPuT+DMhdpC/QkC5q94qc4tNbzzEV6uxw0A=';

export const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  `script-src 'self' 'wasm-unsafe-eval' '${JSON_LD_SCRIPT_HASH}'`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "media-src 'self' blob:",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "frame-src 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  'upgrade-insecure-requests',
].join('; ');

/**
 * Headers applied to every response the Worker returns (including synthetic
 * robots/sitemap/redirect responses) and to Worker-rewritten ASSETS responses.
 */
/** Baseline headers shared by full responses and bodyless redirects. */
export const BASE_SECURITY_HEADERS: Readonly<Record<string, string>> = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  // The spectrogram tool needs getUserMedia. Allow only this origin; camera and
  // geolocation stay blocked.
  'Permissions-Policy': 'camera=(), microphone=(self), geolocation=()',
  'X-Frame-Options': 'DENY',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'Cross-Origin-Resource-Policy': 'same-origin',
};

/**
 * Full security header set. CSP is omitted from 301 redirects (see
 * `createBaseSecurityHeaders`): `upgrade-insecure-requests` in a CSP on a
 * redirect is applied to the Location by browsers, which breaks same-origin
 * `/index.html` fetches (including service-worker shell installs) when a
 * loopback preview is served over plain HTTP.
 */
export const SECURITY_HEADERS: Readonly<Record<string, string>> = {
  'Content-Security-Policy': CONTENT_SECURITY_POLICY,
  ...BASE_SECURITY_HEADERS,
};

/** Set the non-CSP baseline headers (suitable for redirects and bodies). */
export function applyBaseSecurityHeaders(headers: Headers): Headers {
  for (const [name, value] of Object.entries(BASE_SECURITY_HEADERS)) {
    headers.set(name, value);
  }
  return headers;
}

/** Set the security headers on an existing Headers object (mutates and returns it). */
export function applySecurityHeaders(headers: Headers): Headers {
  headers.set('Content-Security-Policy', CONTENT_SECURITY_POLICY);
  return applyBaseSecurityHeaders(headers);
}

/** Build a fresh Headers object containing the security headers plus extras. */
export function createSecurityHeaders(extra?: HeadersInit): Headers {
  const headers = new Headers(extra);
  return applySecurityHeaders(headers);
}

/**
 * Build headers for a bodyless redirect: baseline security headers without
 * CSP, so `upgrade-insecure-requests` cannot rewrite a loopback redirect's
 * Location. CSP has no effect on a redirect body, which is empty.
 */
export function createBaseSecurityHeaders(extra?: HeadersInit): Headers {
  const headers = new Headers(extra);
  return applyBaseSecurityHeaders(headers);
}
