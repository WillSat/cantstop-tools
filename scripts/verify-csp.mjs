#!/usr/bin/env node
/**
 * Verify that the Content-Security-Policy, the externalized shell scripts, the
 * static shell meta tags and the edge caching rules stay in sync.
 *
 * Checks (source mode):
 *   1. Every inline <script> in index.html is allowed by script-src in the CSP
 *      (via its exact SHA-256 hash) and script-src has no 'unsafe-inline' /
 *      'unsafe-eval'. The CSP is parsed from src/lib/security.ts.
 *   2. JSON_LD_SCRIPT_HASH equals the hash of the inline JSON-LD block.
 *   3. Every external <script src> is self-hosted and exists (public/ or repo).
 *   4. index.html contains the static tags the Worker transform updates
 *      (title, description, robots, canonical, hreflang, og/twitter, locales).
 *   5. public/_headers keeps the required cache rules, does not duplicate CSP,
 *      and the /ai/models/manifest.json exception comes after /ai/*.
 *   6. wrangler.jsonc routes Worker-first only for what needs it
 *      (run_worker_first includes /*, !/assets/*, !/ai/*).
 *
 * With --dist, the same checks run against dist/index.html, dist/_headers and
 * dist/scripts/* (run after `npm run build`; dist is gitignored).
 *
 * Usage:
 *   node scripts/verify-csp.mjs           # verify source
 *   node scripts/verify-csp.mjs --dist    # verify build output too
 *   node scripts/verify-csp.mjs --print-hash  # print inline script hashes
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = new Set(process.argv.slice(2));
const checkDist = args.has('--dist');
const printHash = args.has('--print-hash');

const errors = [];
const notes = [];

function fail(message) {
  errors.push(message);
}

function read(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

function exists(relPath) {
  return fs.existsSync(path.join(ROOT, relPath));
}

function sha256Base64(value) {
  return `sha256-${crypto.createHash('sha256').update(value, 'utf8').digest('base64')}`;
}

/** Parse the CSP and hash constants from src/lib/security.ts (plain source, no TS runtime). */
function readCspFromSource() {
  const source = read('src/lib/security.ts');
  const hashMatch = source.match(/JSON_LD_SCRIPT_HASH\s*=\s*'([^']+)'/);
  if (!hashMatch) throw new Error('could not find JSON_LD_SCRIPT_HASH in src/lib/security.ts');
  const hash = hashMatch[1];

  const arrayMatch = source.match(
    /CONTENT_SECURITY_POLICY\s*=\s*\[([\s\S]*?)\]\s*\.join\(';\s*'\)/,
  );
  if (!arrayMatch) throw new Error('could not find CONTENT_SECURITY_POLICY in src/lib/security.ts');

  const literals = [];
  const literalRe = /'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g;
  for (const match of arrayMatch[1].matchAll(literalRe)) {
    const raw = match[1] ?? match[2] ?? match[3] ?? '';
    const unescaped = raw.replace(/\\(['"`\\])/g, '$1');
    literals.push(unescaped.replace(/\$\{JSON_LD_SCRIPT_HASH\}/g, hash));
  }
  const csp = literals.join('; ');
  return { hash, csp };
}

function parseDirectives(csp) {
  const directives = new Map();
  for (const part of csp.split(';')) {
    const tokens = part.trim().split(/\s+/).filter(Boolean);
    if (!tokens.length) continue;
    directives.set(tokens[0].toLowerCase(), tokens.slice(1));
  }
  return directives;
}

function parseScripts(html) {
  const scripts = [];
  const scriptRe = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let match;
  while ((match = scriptRe.exec(html))) {
    const attrs = match[1];
    const src =
      (attrs.match(/\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)')/i) || []).slice(1).find(Boolean) ?? null;
    const type =
      (attrs.match(/\btype\s*=\s*(?:"([^"]*)"|'([^']*)')/i) || []).slice(1).find(Boolean) ?? null;
    scripts.push({ src, type, content: match[2] });
  }
  return scripts;
}

function isExternalUrl(src) {
  return /^(?:[a-z][a-z0-9+.-]*:)?\/\//i.test(src) || /^(?:https?|data|blob):/i.test(src);
}

const REQUIRED_STATIC_MARKERS = [
  ['<title>', /<title\b[^>]*>[\s\S]*?<\/title>/i],
  ['meta name="description"', /<meta\b[^>]*\bname\s*=\s*["']description["'][^>]*>/i],
  ['meta name="robots" id="robots-meta"', /<meta\b[^>]*\bid\s*=\s*["']robots-meta["'][^>]*>/i],
  ['link id="canonical-link"', /<link\b[^>]*\bid\s*=\s*["']canonical-link["'][^>]*>/i],
  ['link id="hreflang-en"', /<link\b[^>]*\bid\s*=\s*["']hreflang-en["'][^>]*>/i],
  ['link id="hreflang-zh"', /<link\b[^>]*\bid\s*=\s*["']hreflang-zh["'][^>]*>/i],
  ['link id="hreflang-default"', /<link\b[^>]*\bid\s*=\s*["']hreflang-default["'][^>]*>/i],
  ['meta property="og:title"', /<meta\b[^>]*\bproperty\s*=\s*["']og:title["'][^>]*>/i],
  ['meta property="og:description"', /<meta\b[^>]*\bproperty\s*=\s*["']og:description["'][^>]*>/i],
  ['meta property="og:url"', /<meta\b[^>]*\bproperty\s*=\s*["']og:url["'][^>]*>/i],
  ['meta property="og:locale"', /<meta\b[^>]*\bproperty\s*=\s*["']og:locale["'][^>]*>/i],
  [
    'meta property="og:locale:alternate"',
    /<meta\b[^>]*\bproperty\s*=\s*["']og:locale:alternate["'][^>]*>/i,
  ],
  ['meta name="twitter:title"', /<meta\b[^>]*\bname\s*=\s*["']twitter:title["'][^>]*>/i],
  [
    'meta name="twitter:description"',
    /<meta\b[^>]*\bname\s*=\s*["']twitter:description["'][^>]*>/i,
  ],
];

function checkHtml(html, label, { distMode }) {
  const scripts = parseScripts(html);
  const inline = scripts.filter((script) => !script.src);
  const external = scripts.filter((script) => script.src);

  for (const script of inline) {
    const hash = sha256Base64(script.content);
    const typeLabel = script.type ?? 'classic';
    notes.push(`${label}: inline script (${typeLabel}) ${hash}`);
    if (printHash) {
      console.log(`${typeLabel}\t${hash}`);
    }
  }

  const { hash: configuredHash, csp } = readCspFromSource();
  const directives = parseDirectives(csp);
  const scriptSrc = directives.get('script-src') ?? [];

  if (!directives.has('default-src')) fail(`${label}: CSP is missing default-src`);
  if (!scriptSrc.includes("'self'")) fail(`${label}: script-src must include 'self'`);
  if (!scriptSrc.includes("'wasm-unsafe-eval'")) {
    fail(`${label}: script-src must include 'wasm-unsafe-eval' for ONNX Runtime WebAssembly`);
  }
  if (scriptSrc.includes("'unsafe-inline'")) {
    fail(`${label}: script-src must not contain 'unsafe-inline'`);
  }
  if (scriptSrc.includes("'unsafe-eval'")) {
    fail(`${label}: script-src must not contain 'unsafe-eval'`);
  }
  for (const directive of [
    'style-src',
    'img-src',
    'font-src',
    'connect-src',
    'media-src',
    'worker-src',
    'manifest-src',
    'frame-src',
    'object-src',
    'base-uri',
    'form-action',
    'frame-ancestors',
  ]) {
    if (!directives.has(directive)) fail(`${label}: CSP is missing ${directive}`);
  }
  const workerSrc = directives.get('worker-src') ?? [];
  if (!workerSrc.includes("'self'") || !workerSrc.includes('blob:')) {
    fail(`${label}: worker-src must include 'self' and blob:`);
  }
  const imgSrc = directives.get('img-src') ?? [];
  if (!imgSrc.includes('data:') || !imgSrc.includes('blob:')) {
    fail(`${label}: img-src must include 'self', data: and blob:`);
  }
  const fontSrc = directives.get('font-src') ?? [];
  if (!fontSrc.includes("'self'") || !fontSrc.includes('data:')) {
    // data: is required for MathLive's Vite-inlined KaTeX_Size3 font.
    fail(`${label}: font-src must include 'self' and data:`);
  }
  if (directives.get('frame-ancestors')?.[0] !== "'none'") {
    fail(`${label}: frame-ancestors must be 'none'`);
  }

  const allowedHashes = new Set(
    scriptSrc.filter((token) => token.startsWith("'sha256-")).map((token) => token.slice(1, -1)),
  );
  let jsonLdHash = null;
  for (const script of inline) {
    const hash = sha256Base64(script.content);
    if (script.type === 'application/ld+json') jsonLdHash = hash;
    if (!allowedHashes.has(hash)) {
      fail(
        `${label}: inline script (${script.type ?? 'classic'}) hash ${hash} is not allowed by CSP script-src. ` +
          `Externalize it or add the hash to JSON_LD_SCRIPT_HASH / CONTENT_SECURITY_POLICY.`,
      );
    }
  }
  if (jsonLdHash && jsonLdHash !== configuredHash) {
    fail(
      `${label}: JSON_LD_SCRIPT_HASH (${configuredHash}) does not match the inline JSON-LD block (${jsonLdHash}). ` +
        `Run \`node scripts/verify-csp.mjs --print-hash\` and update src/lib/security.ts.`,
    );
  }
  if (!jsonLdHash) notes.push(`${label}: no inline JSON-LD block found`);

  for (const script of external) {
    if (isExternalUrl(script.src)) {
      fail(
        `${label}: external script "${script.src}" is not allowed (CSP script-src is 'self' only)`,
      );
      continue;
    }
    if (script.src.startsWith('/assets/')) {
      if (distMode) {
        if (!exists(path.join('dist', script.src.slice(1)))) {
          fail(`${label}: built script ${script.src} is missing from dist/`);
        }
      } else {
        notes.push(`${label}: ${script.src} is generated by Vite (checked in --dist mode)`);
      }
      continue;
    }
    if (script.src.startsWith('/src/')) {
      const rel = script.src.slice(1);
      if (distMode) {
        fail(`${label}: dev entry ${script.src} was not rewritten by Vite in dist/index.html`);
      } else if (!exists(rel)) {
        fail(`${label}: script ${script.src} does not exist`);
      }
      continue;
    }
    const publicRel = path.join(distMode ? 'dist' : 'public', script.src.replace(/^\//, ''));
    if (!exists(publicRel)) {
      fail(
        `${label}: external script ${script.src} is missing (${distMode ? 'dist' : 'public'}/${script.src.replace(/^\//, '')})`,
      );
    }
  }

  for (const [name, pattern] of REQUIRED_STATIC_MARKERS) {
    if (!pattern.test(html))
      fail(`${label}: static shell is missing ${name} (Worker edge transform needs it)`);
  }
  if (!/<script[^>]*\bsrc\s*=\s*["']\/scripts\/boot\.js["']/i.test(html)) {
    fail(`${label}: missing parser-blocking /scripts/boot.js in <head>`);
  }
  if (!/<script[^>]*\bsrc\s*=\s*["']\/scripts\/head\.js["']/i.test(html)) {
    fail(`${label}: missing parser-blocking /scripts/head.js in <head>`);
  }
  return { scripts, csp };
}

function getBlock(headersText, pattern) {
  // `_headers` blocks: a URL pattern line starting at column 0, followed by indented headers.
  const lineRe = /^(\S[^\n]*)\n((?:[ \t]+[^\n]*\n?)*)/gm;
  const blocks = [];
  let match;
  while ((match = lineRe.exec(headersText))) {
    const url = match[1].trim();
    if (!url || url.startsWith('#')) continue;
    blocks.push({ url, headers: match[2] });
  }
  const index = blocks.findIndex((block) => block.url === pattern);
  return { blocks, index, block: index >= 0 ? blocks[index] : null };
}

function checkHeaders(label, relPath) {
  if (!exists(relPath)) {
    fail(`${label}: missing ${relPath}`);
    return;
  }
  const text = read(relPath);
  if (/^[ \t]*Content-Security-Policy\s*:/im.test(text)) {
    fail(
      `${label}: ${relPath} must not set Content-Security-Policy (the Worker sets it; duplicates are joined)`,
    );
  }
  const assets = getBlock(text, '/assets/*');
  if (
    !assets.block ||
    !/Cache-Control:\s*public,\s*max-age=31536000,\s*immutable/i.test(assets.block.headers)
  ) {
    fail(`${label}: ${relPath} must cache /assets/* as immutable for a year`);
  }
  if (!assets.block || !/X-Robots-Tag:\s*noindex/i.test(assets.block.headers)) {
    fail(
      `${label}: ${relPath} must keep asset-first /assets/* responses noindex for preview hosts`,
    );
  }
  const ai = getBlock(text, '/ai/*');
  if (
    !ai.block ||
    !/Cache-Control:\s*public,\s*max-age=31536000,\s*immutable/i.test(ai.block.headers)
  ) {
    fail(`${label}: ${relPath} must cache /ai/* as immutable for a year`);
  }
  if (!ai.block || !/X-Robots-Tag:\s*noindex/i.test(ai.block.headers)) {
    fail(`${label}: ${relPath} must keep asset-first /ai/* responses noindex for preview hosts`);
  }
  const manifest = getBlock(text, '/ai/models/manifest.json');
  if (!manifest.block) {
    fail(`${label}: ${relPath} must add a /ai/models/manifest.json caching exception`);
  } else {
    if (!/!\s*Cache-Control/.test(manifest.block.headers)) {
      fail(
        `${label}: /ai/models/manifest.json must detach the inherited Cache-Control with "! Cache-Control"`,
      );
    }
    if (!/Cache-Control:\s*public,\s*max-age=0,\s*must-revalidate/i.test(manifest.block.headers)) {
      fail(`${label}: /ai/models/manifest.json must revalidate (max-age=0, must-revalidate)`);
    }
    if (ai.index >= 0 && manifest.index <= ai.index) {
      fail(
        `${label}: /ai/models/manifest.json exception must appear after /ai/* (rules apply in order)`,
      );
    }
  }
  const sw = getBlock(text, '/sw.js');
  if (
    !sw.block ||
    !/Cache-Control:\s*no-cache,\s*no-store,\s*must-revalidate/i.test(sw.block.headers)
  ) {
    fail(`${label}: ${relPath} must keep /sw.js no-store`);
  }
  const webManifest = getBlock(text, '/site.webmanifest');
  if (!webManifest.block) fail(`${label}: ${relPath} must keep a /site.webmanifest rule`);
  const all = getBlock(text, '/*');
  if (!all.block) {
    fail(`${label}: ${relPath} must keep a baseline /* rule`);
  } else {
    for (const header of [
      'X-Content-Type-Options: nosniff',
      'Referrer-Policy: strict-origin-when-cross-origin',
      'Permissions-Policy: camera=(), microphone=(self), geolocation=()',
      'X-Frame-Options: DENY',
      'Strict-Transport-Security: max-age=31536000; includeSubDomains',
      'Cross-Origin-Resource-Policy: same-origin',
    ]) {
      if (!all.block.headers.includes(header)) {
        fail(`${label}: baseline /* rule is missing "${header}"`);
      }
    }
  }
}

function checkWrangler() {
  if (!exists('wrangler.jsonc')) {
    fail('wrangler.jsonc is missing');
    return;
  }
  const text = read('wrangler.jsonc');
  if (!/"html_handling"\s*:\s*"none"/.test(text))
    fail('wrangler.jsonc: html_handling must stay "none"');
  if (!/"not_found_handling"\s*:\s*"single-page-application"/.test(text)) {
    fail('wrangler.jsonc: not_found_handling must stay "single-page-application"');
  }
  const match = text.match(/"run_worker_first"\s*:\s*\[([\s\S]*?)\]/);
  if (!match) {
    fail('wrangler.jsonc: run_worker_first must be an array (["/*", "!/assets/*", "!/ai/*"])');
    return;
  }
  const patterns = [...match[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  for (const expected of ['/*', '!/assets/*', '!/ai/*']) {
    if (!patterns.includes(expected)) {
      fail(
        `wrangler.jsonc: run_worker_first is missing "${expected}" (found ${JSON.stringify(patterns)})`,
      );
    }
  }
  if (patterns.indexOf('/*') > patterns.indexOf('!/assets/*')) {
    fail('wrangler.jsonc: /* should come before negative rules in run_worker_first');
  }
}

function main() {
  if (printHash) {
    const html = read('index.html');
    for (const script of parseScripts(html).filter((item) => !item.src)) {
      console.log(`${script.type ?? 'classic'}\t${sha256Base64(script.content)}`);
    }
    return;
  }

  try {
    checkHtml(read('index.html'), 'index.html', { distMode: false });
    checkHeaders('source', 'public/_headers');
    checkWrangler();
    if (checkDist) {
      if (!exists('dist/index.html')) {
        fail('--dist: dist/index.html is missing; run npm run build first');
      } else {
        checkHtml(read('dist/index.html'), 'dist/index.html', { distMode: true });
      }
      if (exists('dist/_headers')) {
        checkHeaders('dist', 'dist/_headers');
      } else {
        fail('--dist: dist/_headers is missing');
      }
    }
  } catch (error) {
    fail(error instanceof Error ? error.message : String(error));
  }

  for (const note of notes) console.log(`note: ${note}`);
  if (errors.length) {
    console.error(`\nCSP/edge verification failed (${errors.length}):`);
    for (const error of errors) console.error(`  ✗ ${error}`);
    process.exit(1);
  }
  console.log(`CSP/edge verification passed${checkDist ? ' (source + dist)' : ' (source)'}.`);
}

main();
