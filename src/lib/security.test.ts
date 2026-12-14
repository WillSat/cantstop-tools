// @vitest-environment node
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  CONTENT_SECURITY_POLICY,
  JSON_LD_SCRIPT_HASH,
  SECURITY_HEADERS,
  applySecurityHeaders,
  createSecurityHeaders,
} from './security';
import { HOME_META } from './tools';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function inlineScripts(html: string): Array<{ type: string | null; content: string }> {
  const scripts: Array<{ type: string | null; content: string }> = [];
  const re = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let match;
  while ((match = re.exec(html))) {
    const attrs = match[1];
    if (/\bsrc\s*=/.test(attrs)) continue;
    const typeMatch = attrs.match(/\btype\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
    scripts.push({ type: typeMatch?.[1] ?? typeMatch?.[2] ?? null, content: match[2] });
  }
  return scripts;
}

function sha256(content: string): string {
  return `sha256-${crypto.createHash('sha256').update(content, 'utf8').digest('base64')}`;
}

function directives(csp: string): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const part of csp.split(';')) {
    const tokens = part.trim().split(/\s+/).filter(Boolean);
    if (tokens.length) map.set(tokens[0].toLowerCase(), tokens.slice(1));
  }
  return map;
}

describe('Content-Security-Policy', () => {
  it('is strict and covers the self-hosted app requirements', () => {
    const d = directives(CONTENT_SECURITY_POLICY);
    expect(d.get('default-src')).toEqual(["'self'"]);
    expect(d.get('script-src')).toEqual([
      "'self'",
      "'wasm-unsafe-eval'",
      `'${JSON_LD_SCRIPT_HASH}'`,
    ]);
    expect(d.get('style-src')).toEqual(["'self'", "'unsafe-inline'"]);
    expect(d.get('img-src')).toEqual(["'self'", 'data:', 'blob:']);
    // data: is needed for MathLive's Vite-inlined KaTeX_Size3 font (verified in Chrome).
    expect(d.get('font-src')).toEqual(["'self'", 'data:']);
    expect(d.get('connect-src')).toEqual(["'self'"]);
    expect(d.get('media-src')).toEqual(["'self'", 'blob:']);
    expect(d.get('worker-src')).toEqual(["'self'", 'blob:']);
    expect(d.get('manifest-src')).toEqual(["'self'"]);
    expect(d.get('frame-src')).toEqual(["'none'"]);
    expect(d.get('object-src')).toEqual(["'none'"]);
    expect(d.get('base-uri')).toEqual(["'self'"]);
    expect(d.get('form-action')).toEqual(["'self'"]);
    expect(d.get('frame-ancestors')).toEqual(["'none'"]);
    expect(d.get('upgrade-insecure-requests')).toEqual([]);
  });

  it('never allows inline or eval scripts, and only self-hosted origins', () => {
    const scriptSrc = directives(CONTENT_SECURITY_POLICY).get('script-src') ?? [];
    expect(scriptSrc).not.toContain("'unsafe-inline'");
    expect(scriptSrc).not.toContain("'unsafe-eval'");
    expect(CONTENT_SECURITY_POLICY).not.toMatch(/https?:\/\//);
    expect(CONTENT_SECURITY_POLICY).not.toMatch(/\s\*(?:\s|;|$)/);
  });

  it('hashes exactly the inline JSON-LD block in index.html', () => {
    const html = read('index.html');
    const inline = inlineScripts(html);
    expect(inline).toHaveLength(1);
    expect(inline[0].type).toBe('application/ld+json');
    expect(sha256(inline[0].content)).toBe(JSON_LD_SCRIPT_HASH);

    const scriptSrc = directives(CONTENT_SECURITY_POLICY).get('script-src') ?? [];
    for (const script of inline) {
      expect(scriptSrc).toContain(`'${sha256(script.content)}'`);
    }
  });

  it('keeps executable inline scripts out of the shell and externalizes boot/head', () => {
    const html = read('index.html');
    // The only inline script in the shell is the non-executable JSON-LD data block.
    expect(inlineScripts(html).map((script) => script.type)).toEqual(['application/ld+json']);
    const external = [...html.matchAll(/<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["'][^>]*>/gi)].map(
      (match) => match[1],
    );
    expect(external).toContain('/scripts/boot.js');
    expect(external).toContain('/scripts/head.js');
    expect(external.every((src) => src.startsWith('/'))).toBe(true);
    for (const src of external) {
      if (src.startsWith('/src/')) {
        expect(fs.existsSync(path.join(ROOT, src.slice(1))), src).toBe(true);
      } else {
        expect(fs.existsSync(path.join(ROOT, 'public', src.slice(1))), src).toBe(true);
      }
    }
    expect(html).not.toMatch(/\son[a-z]+\s*=\s*["']/i);
  });

  it('keeps static shell fallback meta in sync with HOME_META', () => {
    const html = read('index.html');
    const meta = (attr: 'name' | 'property', key: string) => {
      for (const match of html.matchAll(/<meta\b(?:"[^"]*"|'[^']*'|[^'">])*>/gi)) {
        const tag = match[0];
        const keyRe = new RegExp(`\\s${attr}\\s*=\\s*(?:"${key}"|'${key}')`, 'i');
        if (keyRe.test(tag)) return tag.match(/\scontent\s*=\s*"([^"]*)"/i)?.[1] ?? null;
      }
      return null;
    };
    const title = html.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? null;
    expect(title).toBe(HOME_META.title[0]);
    for (const [attr, key] of [
      ['name', 'description'],
      ['property', 'og:description'],
      ['name', 'twitter:description'],
    ] as const) {
      expect(meta(attr, key)).toBe(HOME_META.description[0]);
    }
    const jsonLdMatch = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    expect(jsonLdMatch).not.toBeNull();
    const jsonLd = JSON.parse(jsonLdMatch![1]) as { description: string; name: string };
    expect(jsonLd.name).toBe('Cantstop Tools');
    expect(jsonLd.description).toBe(HOME_META.description[0]);
    expect(jsonLd.description).toContain('self-hosted Real-ESRGAN models');
  });
});

describe('security headers', () => {
  it('defines the full header set', () => {
    expect(SECURITY_HEADERS).toEqual({
      'Content-Security-Policy': CONTENT_SECURITY_POLICY,
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Permissions-Policy': 'camera=(), microphone=(self), geolocation=()',
      'X-Frame-Options': 'DENY',
      'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
      'Cross-Origin-Resource-Policy': 'same-origin',
    });
    // HSTS preload is intentionally omitted (long-lived commitment for every subdomain).
    expect(SECURITY_HEADERS['Strict-Transport-Security']).not.toContain('preload');
  });

  it('applies headers without clobbering unrelated ones', () => {
    const headers = new Headers({ 'Content-Type': 'text/html', 'Cache-Control': 'no-store' });
    const returned = applySecurityHeaders(headers);
    expect(returned).toBe(headers);
    expect(headers.get('content-type')).toBe('text/html');
    expect(headers.get('cache-control')).toBe('no-store');
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
      expect(headers.get(name)).toBe(value);
    }
  });

  it('overwrites stale security headers and keeps extra headers', () => {
    const headers = createSecurityHeaders({
      'x-frame-options': 'ALLOWALL',
      'content-security-policy': 'default-src *',
      'x-custom': '1',
    });
    expect(headers.get('x-frame-options')).toBe('DENY');
    expect(headers.get('content-security-policy')).toBe(CONTENT_SECURITY_POLICY);
    expect(headers.get('x-custom')).toBe('1');
  });
});

describe('edge caching and routing rules', () => {
  it('verifies the source shell, _headers and wrangler config with scripts/verify-csp.mjs', () => {
    const output = execFileSync(process.execPath, ['scripts/verify-csp.mjs'], {
      cwd: ROOT,
      encoding: 'utf8',
    });
    expect(output).toContain('CSP/edge verification passed');
  });

  it('keeps _headers free of CSP and free of conflicting cache rules', () => {
    const headers = read('public/_headers');
    expect(headers).not.toMatch(/^\s*Content-Security-Policy\s*:/im);
    expect(headers).toMatch(
      /\/assets\/\*[\s\S]*?Cache-Control:\s*public,\s*max-age=31536000,\s*immutable/,
    );
    expect(headers).toMatch(/\/assets\/\*[\s\S]*?X-Robots-Tag:\s*noindex/);
    expect(headers).toMatch(
      /\/ai\/\*[\s\S]*?Cache-Control:\s*public,\s*max-age=31536000,\s*immutable/,
    );
    expect(headers).toMatch(/\/ai\/\*[\s\S]*?X-Robots-Tag:\s*noindex/);
    expect(headers).toMatch(/\/ai\/models\/manifest\.json[\s\S]*?!\s*Cache-Control/);
    expect(headers).toMatch(
      /\/sw\.js[\s\S]*?Cache-Control:\s*no-cache,\s*no-store,\s*must-revalidate/,
    );
    expect(headers).toMatch(/\/site\.webmanifest[\s\S]*?Cache-Control:/);
    // The manifest exception must detach after the /ai/* rule (rules apply in order).
    expect(headers.indexOf('/ai/models/manifest.json')).toBeGreaterThan(headers.indexOf('/ai/*'));
  });

  it('routes only non-asset paths through the Worker first', () => {
    const wrangler = read('wrangler.jsonc');
    const match = wrangler.match(/"run_worker_first"\s*:\s*\[([\s\S]*?)\]/);
    expect(match).not.toBeNull();
    const patterns = [...match![1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);
    expect(patterns).toEqual(['/*', '!/assets/*', '!/ai/*']);
    expect(wrangler).toContain('"html_handling": "none"');
    expect(wrangler).toContain('"not_found_handling": "single-page-application"');
    expect(wrangler).not.toContain('build:pages');
  });
});
