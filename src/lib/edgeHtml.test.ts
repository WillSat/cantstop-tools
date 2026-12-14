// @vitest-environment node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  buildLinkHeader,
  contentLanguage,
  edgeHtmlUrls,
  edgeRobotsPolicy,
  escapeHtml,
  transformHtml,
} from './edgeHtml';
import { JSON_LD_SCRIPT_HASH } from './security';
import { ABOUT_META, HOME_META, getRouteMeta, type RouteMeta } from './tools';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const INDEX_HTML = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

function metaContent(html: string, attr: 'name' | 'property', key: string): string | null {
  const tagRe = /<meta\b(?:"[^"]*"|'[^']*'|[^'">])*>/gi;
  for (const match of html.matchAll(tagRe)) {
    const tag = match[0];
    const keyRe = new RegExp(`\\s${attr}\\s*=\\s*(?:"${key}"|'${key}')`, 'i');
    if (!keyRe.test(tag)) continue;
    const content = tag.match(/\scontent\s*=\s*"([^"]*)"/i);
    return content ? content[1] : null;
  }
  return null;
}

function linkHref(html: string, id: string): string | null {
  const tagRe = /<link\b(?:"[^"]*"|'[^']*'|[^'">])*>/gi;
  for (const match of html.matchAll(tagRe)) {
    const tag = match[0];
    if (!new RegExp(`\\sid\\s*=\\s*(?:"${id}"|'${id}')`, 'i').test(tag)) continue;
    const href = tag.match(/\shref\s*=\s*"([^"]*)"/i);
    return href ? href[1] : null;
  }
  return null;
}

function titleText(html: string): string | null {
  const match = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  return match ? match[1] : null;
}

function htmlLang(html: string): string | null {
  const match = html.match(/<html\b[^>]*\slang\s*=\s*"([^"]*)"/i);
  return match ? match[1] : null;
}

function jsonLdBlock(html: string): string {
  const match = html.match(/<script type="application\/ld\+json">[\s\S]*?<\/script>/);
  if (!match) throw new Error('JSON-LD block not found');
  return match[0];
}

const META_KEYS: Array<['name' | 'property', string]> = [
  ['name', 'description'],
  ['property', 'og:title'],
  ['property', 'og:description'],
  ['name', 'twitter:title'],
  ['name', 'twitter:description'],
  ['property', 'og:url'],
  ['property', 'og:locale'],
  ['property', 'og:locale:alternate'],
  ['name', 'robots'],
];

describe('edgeHtmlUrls', () => {
  it('derives canonical and alternate URLs for English routes', () => {
    expect(edgeHtmlUrls('/')).toEqual({
      language: 'en',
      logicalPath: '/',
      currentUrl: 'https://cantstop.win/',
      enUrl: 'https://cantstop.win/',
      zhUrl: 'https://cantstop.win/zh',
    });
    expect(edgeHtmlUrls('/calculator')).toEqual({
      language: 'en',
      logicalPath: '/calculator',
      currentUrl: 'https://cantstop.win/calculator',
      enUrl: 'https://cantstop.win/calculator',
      zhUrl: 'https://cantstop.win/zh/calculator',
    });
  });

  it('normalizes trailing slashes and the /zh prefix', () => {
    expect(edgeHtmlUrls('/calculator/')).toMatchObject({
      language: 'en',
      logicalPath: '/calculator',
      currentUrl: 'https://cantstop.win/calculator',
    });
    expect(edgeHtmlUrls('/zh')).toMatchObject({
      language: 'zh',
      logicalPath: '/',
      currentUrl: 'https://cantstop.win/zh',
      enUrl: 'https://cantstop.win/',
      zhUrl: 'https://cantstop.win/zh',
    });
    expect(edgeHtmlUrls('/zh/')).toMatchObject({
      language: 'zh',
      logicalPath: '/',
      currentUrl: 'https://cantstop.win/zh',
    });
    expect(edgeHtmlUrls('/zh/calculator/')).toEqual({
      language: 'zh',
      logicalPath: '/calculator',
      currentUrl: 'https://cantstop.win/zh/calculator',
      enUrl: 'https://cantstop.win/calculator',
      zhUrl: 'https://cantstop.win/zh/calculator',
    });
  });
});

describe('edgeRobotsPolicy', () => {
  it('marks every non-canonical host noindex', () => {
    expect(edgeRobotsPolicy('preview.cantstop.win', '/calculator', true)).toEqual({
      header: 'noindex, nofollow, noarchive',
      meta: 'noindex, nofollow, noarchive',
    });
    expect(edgeRobotsPolicy('localhost', '/', false)).toEqual({
      header: 'noindex, nofollow, noarchive',
      meta: 'noindex, nofollow, noarchive',
    });
  });

  it('indexes only registered paths on the canonical host', () => {
    expect(edgeRobotsPolicy('cantstop.win', '/calculator', true)).toEqual({
      header: 'index, follow',
      meta: 'index, follow',
    });
    expect(edgeRobotsPolicy('cantstop.win', '/zh/calculator', true)).toEqual({
      header: 'index, follow',
      meta: 'index, follow',
    });
    expect(edgeRobotsPolicy('cantstop.win', '/zh', true)).toEqual({
      header: 'index, follow',
      meta: 'index, follow',
    });
    expect(edgeRobotsPolicy('cantstop.win', '/unknown-route', true)).toEqual({
      header: 'noindex, nofollow',
      meta: 'noindex, nofollow',
    });
    expect(edgeRobotsPolicy('cantstop.win', '/index.html', true)).toEqual({
      header: 'noindex, nofollow',
      meta: 'noindex, nofollow',
    });
    expect(edgeRobotsPolicy('cantstop.win', '/assets/app.js', false)).toEqual({
      header: null,
      meta: undefined,
    });
  });
});

describe('edge header helpers', () => {
  it('builds canonical + hreflang Link header', () => {
    const link = buildLinkHeader(edgeHtmlUrls('/zh/calculator'));
    expect(link).toBe(
      [
        '<https://cantstop.win/zh/calculator>; rel="canonical"',
        '<https://cantstop.win/calculator>; rel="alternate"; hreflang="en"',
        '<https://cantstop.win/zh/calculator>; rel="alternate"; hreflang="zh-CN"',
        '<https://cantstop.win/calculator>; rel="alternate"; hreflang="x-default"',
      ].join(', '),
    );
  });

  it('maps content language', () => {
    expect(contentLanguage('en')).toBe('en');
    expect(contentLanguage('zh')).toBe('zh-CN');
  });

  it('normalizes direct shell paths to canonical routes', () => {
    expect(edgeHtmlUrls('/index.html')).toMatchObject({
      logicalPath: '/',
      currentUrl: 'https://cantstop.win/',
      enUrl: 'https://cantstop.win/',
      zhUrl: 'https://cantstop.win/zh',
      language: 'en',
    });
    expect(edgeHtmlUrls('/zh/index.html')).toMatchObject({
      logicalPath: '/',
      currentUrl: 'https://cantstop.win/zh',
      language: 'zh',
    });
  });
});

describe('transformHtml', () => {
  it('rewrites English route meta and normalized URLs on the real shell', () => {
    const meta = getRouteMeta('/calculator')!;
    const html = transformHtml(INDEX_HTML, {
      pathname: '/calculator',
      meta,
      robots: 'index, follow',
    });

    expect(htmlLang(html)).toBe('en');
    expect(titleText(html)).toBe(escapeHtml(meta.title[0]));
    expect(metaContent(html, 'name', 'description')).toBe(escapeHtml(meta.description[0]));
    expect(metaContent(html, 'property', 'og:title')).toBe(escapeHtml(meta.title[0]));
    expect(metaContent(html, 'property', 'og:description')).toBe(escapeHtml(meta.description[0]));
    expect(metaContent(html, 'name', 'twitter:title')).toBe(escapeHtml(meta.title[0]));
    expect(metaContent(html, 'name', 'twitter:description')).toBe(escapeHtml(meta.description[0]));
    expect(metaContent(html, 'property', 'og:url')).toBe('https://cantstop.win/calculator');
    expect(metaContent(html, 'property', 'og:locale')).toBe('en_US');
    expect(metaContent(html, 'property', 'og:locale:alternate')).toBe('zh_CN');
    expect(metaContent(html, 'name', 'robots')).toBe('index, follow');

    expect(linkHref(html, 'canonical-link')).toBe('https://cantstop.win/calculator');
    expect(linkHref(html, 'hreflang-en')).toBe('https://cantstop.win/calculator');
    expect(linkHref(html, 'hreflang-zh')).toBe('https://cantstop.win/zh/calculator');
    expect(linkHref(html, 'hreflang-default')).toBe('https://cantstop.win/calculator');

    // The old home copy must not linger in any updated tag.
    expect(titleText(html)).not.toBe(HOME_META.title[0]);
    expect(metaContent(html, 'name', 'description')).not.toBe(escapeHtml(HOME_META.description[0]));
  });

  it('rewrites Chinese route meta with zh-CN lang and locale', () => {
    const meta = getRouteMeta('/zh/calculator')!;
    const html = transformHtml(INDEX_HTML, {
      pathname: '/zh/calculator',
      meta,
      robots: 'index, follow',
    });

    expect(htmlLang(html)).toBe('zh-CN');
    expect(titleText(html)).toBe(escapeHtml(meta.title[1]));
    expect(metaContent(html, 'name', 'description')).toBe(escapeHtml(meta.description[1]));
    expect(metaContent(html, 'property', 'og:title')).toBe(escapeHtml(meta.title[1]));
    expect(metaContent(html, 'property', 'og:description')).toBe(escapeHtml(meta.description[1]));
    expect(metaContent(html, 'name', 'twitter:title')).toBe(escapeHtml(meta.title[1]));
    expect(metaContent(html, 'name', 'twitter:description')).toBe(escapeHtml(meta.description[1]));
    expect(metaContent(html, 'property', 'og:url')).toBe('https://cantstop.win/zh/calculator');
    expect(metaContent(html, 'property', 'og:locale')).toBe('zh_CN');
    expect(metaContent(html, 'property', 'og:locale:alternate')).toBe('en_US');

    expect(linkHref(html, 'canonical-link')).toBe('https://cantstop.win/zh/calculator');
    expect(linkHref(html, 'hreflang-en')).toBe('https://cantstop.win/calculator');
    expect(linkHref(html, 'hreflang-zh')).toBe('https://cantstop.win/zh/calculator');
    expect(linkHref(html, 'hreflang-default')).toBe('https://cantstop.win/calculator');
  });

  it('handles home, /zh and trailing slashes', () => {
    const enHome = transformHtml(INDEX_HTML, {
      pathname: '/',
      meta: HOME_META,
      robots: 'index, follow',
    });
    expect(htmlLang(enHome)).toBe('en');
    expect(titleText(enHome)).toBe(escapeHtml(HOME_META.title[0]));
    expect(metaContent(enHome, 'name', 'description')).toBe(escapeHtml(HOME_META.description[0]));
    expect(linkHref(enHome, 'canonical-link')).toBe('https://cantstop.win/');
    expect(linkHref(enHome, 'hreflang-zh')).toBe('https://cantstop.win/zh');
    expect(metaContent(enHome, 'property', 'og:url')).toBe('https://cantstop.win/');

    const zhHome = transformHtml(INDEX_HTML, {
      pathname: '/zh/',
      meta: HOME_META,
      robots: 'index, follow',
    });
    expect(htmlLang(zhHome)).toBe('zh-CN');
    expect(titleText(zhHome)).toBe(escapeHtml(HOME_META.title[1]));
    expect(metaContent(zhHome, 'name', 'description')).toBe(escapeHtml(HOME_META.description[1]));
    expect(linkHref(zhHome, 'canonical-link')).toBe('https://cantstop.win/zh');
    expect(linkHref(zhHome, 'hreflang-en')).toBe('https://cantstop.win/');
    expect(metaContent(zhHome, 'property', 'og:locale')).toBe('zh_CN');
  });

  it('uses about meta for /about', () => {
    const html = transformHtml(INDEX_HTML, {
      pathname: '/about',
      meta: ABOUT_META,
      robots: 'index, follow',
    });
    expect(titleText(html)).toBe(escapeHtml(ABOUT_META.title[0]));
    expect(metaContent(html, 'name', 'description')).toBe(escapeHtml(ABOUT_META.description[0]));
    expect(linkHref(html, 'canonical-link')).toBe('https://cantstop.win/about');
  });

  it('preserves the JSON-LD block byte-for-byte (CSP hash stays valid)', () => {
    const before = jsonLdBlock(INDEX_HTML);
    const cases: Array<{ pathname: string; meta: RouteMeta }> = [
      { pathname: '/', meta: HOME_META },
      { pathname: '/calculator', meta: getRouteMeta('/calculator')! },
      { pathname: '/zh/super-resolution', meta: getRouteMeta('/super-resolution')! },
      { pathname: '/about', meta: ABOUT_META },
    ];
    for (const { pathname, meta } of cases) {
      const html = transformHtml(INDEX_HTML, { pathname, meta, robots: 'index, follow' });
      expect(jsonLdBlock(html)).toBe(before);
      expect(JSON_LD_SCRIPT_HASH).toMatch(/^sha256-/);
    }
    // No new inline scripts are introduced.
    const inlineScripts = [
      ...transformHtml(INDEX_HTML, { pathname: '/', meta: HOME_META }).matchAll(
        /<script\b([^>]*)>([\s\S]*?)<\/script>/gi,
      ),
    ].filter((match) => !/\bsrc\s*=/.test(match[1]));
    expect(inlineScripts).toHaveLength(1);
    expect(inlineScripts[0][2]).toBe(
      jsonLdBlock(INDEX_HTML).replace(/^<script[^>]*>|<\/script>$/g, ''),
    );
  });

  it('escapes registry copy before inserting it into HTML', () => {
    const meta: RouteMeta = {
      title: ['A & B <tools> "quoted"', '甲 & 乙 <工具> "引号"'],
      description: [`It's <b>bold</b> & "safe"`, `这是 '描述' & <b>粗体</b>`],
    };
    const en = transformHtml(INDEX_HTML, { pathname: '/x', meta, robots: 'noindex, nofollow' });
    expect(titleText(en)).toBe('A &amp; B &lt;tools&gt; &quot;quoted&quot;');
    expect(metaContent(en, 'name', 'description')).toBe(
      'It&#39;s &lt;b&gt;bold&lt;/b&gt; &amp; &quot;safe&quot;',
    );
    const zh = transformHtml(INDEX_HTML, { pathname: '/zh/x', meta, robots: 'noindex, nofollow' });
    expect(titleText(zh)).toBe('甲 &amp; 乙 &lt;工具&gt; &quot;引号&quot;');
    expect(metaContent(zh, 'name', 'description')).toBe(
      '这是 &#39;描述&#39; &amp; &lt;b&gt;粗体&lt;/b&gt;',
    );
    // Raw injected markup must never appear.
    expect(en).not.toContain('<b>bold</b>');
    expect(zh).not.toContain('<b>粗体</b>');
  });

  it('handles attribute order, single quotes and missing attributes on meta/link tags', () => {
    const fixture = `<!doctype html><html lang="en"><head>
      <title>Old</title>
      <meta content="old desc" name="description">
      <meta property='og:title' content='old title'>
      <meta property="og:description" content="old og desc">
      <meta content="old tw" name='twitter:title'>
      <meta name="twitter:description" content="old tw desc">
      <meta name="robots" content="index, follow" id="robots-meta">
      <meta property="og:url" content="https://old.example/">
      <meta property="og:locale" content="de_DE">
      <meta property="og:locale:alternate" content="fr_FR">
      <link href="https://old.example/c" rel="canonical" id="canonical-link" />
      <link rel="alternate" id='hreflang-en' href='https://old.example/en' />
      <link id="hreflang-zh" rel="alternate" hreflang="zh-CN" href="https://old.example/zh" />
      <link rel="alternate" hreflang="x-default" href="https://old.example/" id="hreflang-default" />
      <script src="/scripts/boot.js"></script>
      <script src="/scripts/head.js"></script>
    </head><body><div id="root"></div></body></html>`;
    const meta = getRouteMeta('/about')!;
    const html = transformHtml(fixture, { pathname: '/about', meta, robots: 'index, follow' });

    expect(htmlLang(html)).toBe('en');
    expect(titleText(html)).toBe(escapeHtml(meta.title[0]));
    expect(metaContent(html, 'name', 'description')).toBe(escapeHtml(meta.description[0]));
    expect(metaContent(html, 'property', 'og:title')).toBe(escapeHtml(meta.title[0]));
    expect(metaContent(html, 'property', 'og:description')).toBe(escapeHtml(meta.description[0]));
    expect(metaContent(html, 'name', 'twitter:title')).toBe(escapeHtml(meta.title[0]));
    expect(metaContent(html, 'name', 'twitter:description')).toBe(escapeHtml(meta.description[0]));
    expect(metaContent(html, 'name', 'robots')).toBe('index, follow');
    expect(metaContent(html, 'property', 'og:url')).toBe('https://cantstop.win/about');
    expect(metaContent(html, 'property', 'og:locale')).toBe('en_US');
    expect(metaContent(html, 'property', 'og:locale:alternate')).toBe('zh_CN');
    expect(linkHref(html, 'canonical-link')).toBe('https://cantstop.win/about');
    expect(linkHref(html, 'hreflang-en')).toBe('https://cantstop.win/about');
    expect(linkHref(html, 'hreflang-zh')).toBe('https://cantstop.win/zh/about');
    expect(linkHref(html, 'hreflang-default')).toBe('https://cantstop.win/about');
    expect(html).toContain('<script src="/scripts/boot.js"></script>');
    expect(html).toContain('<script src="/scripts/head.js"></script>');
  });

  it('keeps every required meta/link tag addressable', () => {
    // Guards against a shell edit that drops a tag the Worker transform expects.
    const html = transformHtml(INDEX_HTML, {
      pathname: '/calculator',
      meta: getRouteMeta('/calculator')!,
      robots: 'noindex, nofollow',
    });
    for (const [attr, key] of META_KEYS) {
      expect(metaContent(html, attr, key), `${attr}=${key}`).not.toBeNull();
    }
    for (const id of ['canonical-link', 'hreflang-en', 'hreflang-zh', 'hreflang-default']) {
      expect(linkHref(INDEX_HTML, id), id).not.toBeNull();
    }
  });
});
