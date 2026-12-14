// @vitest-environment node
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * Behavioural tests for the two externalized parser-blocking shell scripts.
 * They run in a tiny fake DOM via node:vm so they stay dependency-free and
 * catch regressions in language redirect, canonical/og sync, hostname noindex
 * and pre-paint theme initialization without a browser.
 */

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const BOOT_JS = fs.readFileSync(path.join(ROOT, 'public/scripts/boot.js'), 'utf8');
const HEAD_JS = fs.readFileSync(path.join(ROOT, 'public/scripts/head.js'), 'utf8');

interface FakeElement {
  attrs: Record<string, string>;
  setAttribute(name: string, value: string): void;
  getAttribute(name: string): string | null;
}

function makeElement(attrs: Record<string, string>): FakeElement {
  const normalized: Record<string, string> = {};
  for (const [key, value] of Object.entries(attrs)) normalized[key.toLowerCase()] = value;
  return {
    attrs: normalized,
    setAttribute(name, value) {
      normalized[name.toLowerCase()] = value;
    },
    getAttribute(name) {
      return normalized[name.toLowerCase()] ?? null;
    },
  };
}

interface ShellRunOptions {
  script: string;
  pathname?: string;
  search?: string;
  hash?: string;
  hostname?: string;
  storage?: Record<string, string>;
  prefersDark?: boolean;
  throwStorage?: boolean;
}

function runShell(options: ShellRunOptions) {
  const {
    script,
    pathname = '/',
    search = '',
    hash = '',
    hostname = 'cantstop.win',
    storage = {},
    prefersDark = false,
    throwStorage = false,
  } = options;

  const links: Record<string, FakeElement> = {
    'canonical-link': makeElement({
      id: 'canonical-link',
      rel: 'canonical',
      href: 'https://cantstop.win/',
    }),
    'hreflang-en': makeElement({
      id: 'hreflang-en',
      rel: 'alternate',
      href: 'https://cantstop.win/',
    }),
    'hreflang-zh': makeElement({
      id: 'hreflang-zh',
      rel: 'alternate',
      href: 'https://cantstop.win/zh',
    }),
    'hreflang-default': makeElement({
      id: 'hreflang-default',
      rel: 'alternate',
      href: 'https://cantstop.win/',
    }),
  };
  const robots = makeElement({ id: 'robots-meta', name: 'robots', content: 'index, follow' });
  const themes = makeElement({ name: 'theme-color', content: '#f5f2ea' });
  const metas: Record<string, FakeElement> = {
    'og:url': makeElement({ property: 'og:url', content: 'https://cantstop.win/' }),
    'og:locale': makeElement({ property: 'og:locale', content: 'en_US' }),
    'og:locale:alternate': makeElement({ property: 'og:locale:alternate', content: 'zh_CN' }),
    description: makeElement({ name: 'description', content: 'static description' }),
    'theme-color': themes,
  };
  const elementsById: Record<string, FakeElement> = { ...links, 'robots-meta': robots };

  const classSet = new Set<string>();
  const documentElement = {
    lang: 'en',
    style: { colorScheme: '' },
    classList: {
      toggle(name: string, force?: boolean) {
        const on = force === undefined ? !classSet.has(name) : force;
        if (on) classSet.add(name);
        else classSet.delete(name);
        return on;
      },
      contains(name: string) {
        return classSet.has(name);
      },
    },
  };

  const store = new Map(Object.entries(storage));
  const localStorage = {
    getItem(key: string) {
      if (throwStorage) throw new Error('storage blocked');
      return store.has(key) ? store.get(key)! : null;
    },
    setItem(key: string, value: string) {
      if (throwStorage) throw new Error('storage blocked');
      store.set(key, String(value));
    },
  };

  let replaced: string | null = null;
  const location = {
    pathname,
    search,
    hash,
    hostname,
    replace(target: string) {
      replaced = target;
    },
  };

  const document = {
    documentElement,
    title: 'Cantstop Tools · Browser-native toolbox',
    getElementById(id: string) {
      return elementsById[id] ?? null;
    },
    querySelector(selector: string) {
      const match = selector.match(/^(meta)\[(name|property)="([^"]+)"\]$/);
      if (!match) return null;
      return metas[match[3]] ?? null;
    },
  };

  const sandbox = {
    document,
    location,
    localStorage,
    window: {
      matchMedia(query: string) {
        return { matches: prefersDark && query.includes('dark') };
      },
    },
    console,
  };
  vm.runInNewContext(script, sandbox, { filename: 'shell-script.js' });

  return { document, documentElement, links, metas, robots, store, replaced, classSet };
}

describe('public/scripts/boot.js', () => {
  it('redirects stored Chinese readers to the /zh equivalent before paint', () => {
    const result = runShell({
      script: BOOT_JS,
      pathname: '/calculator',
      search: '?a=1',
      hash: '#h',
      storage: { 'cantstop-language': 'zh' },
    });
    expect(result.replaced).toBe('/zh/calculator?a=1#h');
  });

  it('redirects the root to /zh without duplicating slashes', () => {
    const result = runShell({
      script: BOOT_JS,
      pathname: '/',
      storage: { 'cantstop-language': 'zh' },
    });
    expect(result.replaced).toBe('/zh');
  });

  it('does not redirect on /zh routes and records the preference', () => {
    for (const pathname of ['/zh', '/zh/', '/zh/calculator']) {
      const result = runShell({
        script: BOOT_JS,
        pathname,
        storage: { 'cantstop-language': 'en' },
      });
      expect(result.replaced, pathname).toBeNull();
      expect(result.documentElement.lang, pathname).toBe('zh-CN');
      expect(result.store.get('cantstop-language'), pathname).toBe('zh');
    }
  });

  it('sets English for non-/zh routes and leaves the language preference alone', () => {
    const result = runShell({ script: BOOT_JS, pathname: '/calculator' });
    expect(result.replaced).toBeNull();
    expect(result.documentElement.lang).toBe('en');
    expect(result.store.has('cantstop-language')).toBe(false);
  });

  it('keeps the explicit en preference from redirecting', () => {
    const result = runShell({
      script: BOOT_JS,
      pathname: '/zh',
      storage: { 'cantstop-language': 'en' },
    });
    expect(result.replaced).toBeNull();
  });

  it('survives unavailable localStorage', () => {
    const result = runShell({ script: BOOT_JS, pathname: '/calculator', throwStorage: true });
    expect(result.replaced).toBeNull();
    expect(result.documentElement.lang).toBe('en');
  });
});

describe('public/scripts/head.js', () => {
  it('syncs canonical, hreflang, og:url and locale for /zh routes', () => {
    const result = runShell({ script: HEAD_JS, pathname: '/zh/calculator' });
    expect(result.documentElement.lang).toBe('zh-CN');
    expect(result.links['canonical-link'].attrs.href).toBe('https://cantstop.win/zh/calculator');
    expect(result.links['hreflang-en'].attrs.href).toBe('https://cantstop.win/calculator');
    expect(result.links['hreflang-zh'].attrs.href).toBe('https://cantstop.win/zh/calculator');
    expect(result.links['hreflang-default'].attrs.href).toBe('https://cantstop.win/calculator');
    expect(result.metas['og:url'].attrs.content).toBe('https://cantstop.win/zh/calculator');
    expect(result.metas['og:locale'].attrs.content).toBe('zh_CN');
    expect(result.metas['og:locale:alternate'].attrs.content).toBe('en_US');
  });

  it('syncs English URLs and strips trailing slashes', () => {
    const result = runShell({ script: HEAD_JS, pathname: '/calculator/' });
    expect(result.documentElement.lang).toBe('en');
    expect(result.links['canonical-link'].attrs.href).toBe('https://cantstop.win/calculator');
    expect(result.links['hreflang-en'].attrs.href).toBe('https://cantstop.win/calculator');
    expect(result.links['hreflang-zh'].attrs.href).toBe('https://cantstop.win/zh/calculator');
    expect(result.metas['og:url'].attrs.content).toBe('https://cantstop.win/calculator');
    expect(result.metas['og:locale'].attrs.content).toBe('en_US');
    expect(result.metas['og:locale:alternate'].attrs.content).toBe('zh_CN');
    expect(result.robots.attrs.content).toBe('index, follow');
  });

  it('handles home, /zh and /zh/', () => {
    const enHome = runShell({ script: HEAD_JS, pathname: '/' });
    expect(enHome.links['canonical-link'].attrs.href).toBe('https://cantstop.win/');
    expect(enHome.links['hreflang-zh'].attrs.href).toBe('https://cantstop.win/zh');
    expect(enHome.metas['og:url'].attrs.content).toBe('https://cantstop.win/');

    for (const pathname of ['/zh', '/zh/']) {
      const zhHome = runShell({ script: HEAD_JS, pathname });
      expect(zhHome.links['canonical-link'].attrs.href, pathname).toBe('https://cantstop.win/zh');
      expect(zhHome.links['hreflang-en'].attrs.href, pathname).toBe('https://cantstop.win/');
      expect(zhHome.links['hreflang-zh'].attrs.href, pathname).toBe('https://cantstop.win/zh');
      expect(zhHome.metas['og:url'].attrs.content, pathname).toBe('https://cantstop.win/zh');
    }
  });

  it('marks non-canonical hosts noindex in the document meta', () => {
    const preview = runShell({
      script: HEAD_JS,
      pathname: '/calculator',
      hostname: 'preview.cantstop.win',
    });
    expect(preview.robots.attrs.content).toBe('noindex, nofollow');
    const local = runShell({ script: HEAD_JS, pathname: '/', hostname: 'localhost' });
    expect(local.robots.attrs.content).toBe('noindex, nofollow');
    const canonical = runShell({ script: HEAD_JS, pathname: '/' });
    expect(canonical.robots.attrs.content).toBe('index, follow');
  });

  it('does not clobber route-specific title/description injected by the Worker', () => {
    const result = runShell({ script: HEAD_JS, pathname: '/zh/calculator' });
    expect(result.document.title).toBe('Cantstop Tools · Browser-native toolbox');
    expect(result.metas.description.attrs.content).toBe('static description');
  });

  it('initializes dark theme before paint from stored preference', () => {
    const result = runShell({
      script: HEAD_JS,
      pathname: '/',
      storage: { 'cantstop-theme-mode': 'dark' },
    });
    expect(result.classSet.has('dark')).toBe(true);
    expect(result.documentElement.style.colorScheme).toBe('dark');
    expect(result.metas['theme-color'].attrs.content).toBe('#0e0f0d');
  });

  it('initializes light theme from an explicit light preference even when the OS prefers dark', () => {
    const result = runShell({
      script: HEAD_JS,
      pathname: '/',
      storage: { 'cantstop-theme-mode': 'light' },
      prefersDark: true,
    });
    expect(result.classSet.has('dark')).toBe(false);
    expect(result.documentElement.style.colorScheme).toBe('light');
    expect(result.metas['theme-color'].attrs.content).toBe('#f5f2ea');
  });

  it('follows the OS preference when no theme is stored', () => {
    const dark = runShell({ script: HEAD_JS, pathname: '/', prefersDark: true });
    expect(dark.classSet.has('dark')).toBe(true);
    expect(dark.documentElement.style.colorScheme).toBe('dark');
    const light = runShell({ script: HEAD_JS, pathname: '/', prefersDark: false });
    expect(light.classSet.has('dark')).toBe(false);
    expect(light.metas['theme-color'].attrs.content).toBe('#f5f2ea');
  });

  it('still syncs meta when storage is blocked', () => {
    const result = runShell({
      script: HEAD_JS,
      pathname: '/zh/calculator',
      throwStorage: true,
    });
    expect(result.links['canonical-link'].attrs.href).toBe('https://cantstop.win/zh/calculator');
    expect(result.documentElement.style.colorScheme).toBe('');
  });
});

describe('index.html script placement', () => {
  it('loads boot.js parser-blocking at the top of head and head.js at the end of head', () => {
    const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const headStart = html.indexOf('<head>');
    const headEnd = html.indexOf('</head>');
    const bootTag = html.match(/<script[^>]*src="\/scripts\/boot\.js"[^>]*>/)?.[0] ?? '';
    const headTag = html.match(/<script[^>]*src="\/scripts\/head\.js"[^>]*>/)?.[0] ?? '';
    expect(bootTag).not.toBe('');
    expect(headTag).not.toBe('');
    for (const tag of [bootTag, headTag]) {
      expect(tag).not.toMatch(/\b(?:defer|async)\b/i);
      expect(tag).not.toMatch(/\btype\s*=\s*["']module["']/i);
    }
    const bootIndex = html.indexOf(bootTag);
    const headScriptIndex = html.indexOf(headTag);
    const titleIndex = html.indexOf('<title>');
    const jsonLdIndex = html.indexOf('application/ld+json');
    const metaDescriptionIndex = html.indexOf('name="description"');
    // boot.js must execute before meta/title tags are parsed, head.js after them.
    expect(bootIndex).toBeGreaterThan(headStart);
    expect(bootIndex).toBeLessThan(titleIndex);
    expect(bootIndex).toBeLessThan(metaDescriptionIndex);
    expect(headScriptIndex).toBeGreaterThan(jsonLdIndex);
    expect(headScriptIndex).toBeLessThan(headEnd);
  });
});
