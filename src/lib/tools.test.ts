// @vitest-environment node
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  ABOUT_PAGE_COMPONENT,
  FULLSCREEN_TOOL_PATHS,
  FULLSCREEN_TOOL_ROUTES,
  LAYOUT_TOOL_ROUTES,
  REDIRECT_ROUTES,
  ROUTE_PATHS,
  TOOL_PAGE_COMPONENTS,
  TOOL_ROUTES,
} from '../routes';
import { ACKNOWLEDGEMENTS } from './acknowledgements';
import { INDEXABLE_PATHS as SITE_INDEXABLE_PATHS, isIndexablePath } from './site';
import {
  ABOUT_META,
  HOME_META,
  INDEXABLE_PATHS,
  TOOL_CATEGORIES,
  TOOL_DEFS,
  TOOL_PATHS,
  getRouteMeta,
  getToolByPath,
  normalizeRoutePath,
} from './tools';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const readText = (relativePath: string) => readFileSync(path.join(ROOT, relativePath), 'utf8');

const EXPECTED_FEATURED_PATHS = ['/calculator', '/image', '/mindmap', '/pdf', '/super-resolution'];

describe('tool registry', () => {
  it('contains 29 tools in 6 categories with unique paths and stable indexes', () => {
    expect(TOOL_CATEGORIES).toHaveLength(6);
    expect(TOOL_DEFS).toHaveLength(29);
    expect(TOOL_PATHS).toHaveLength(29);

    const paths = TOOL_DEFS.map((tool) => tool.to);
    expect(new Set(paths).size).toBe(paths.length);
    expect(TOOL_PATHS).toEqual(paths);
    for (const tool of TOOL_DEFS) {
      expect(tool.to).toMatch(/^\/[a-z0-9-]+$/);
      expect(tool.to.endsWith('/')).toBe(false);
      expect(tool.categoryId.length).toBeGreaterThan(0);
      expect(tool.category).toHaveLength(2);
      const parent = TOOL_CATEGORIES.find((category) => category.id === tool.categoryId);
      expect(parent, `${tool.to} has no parent category`).toBeDefined();
      expect(parent!.category).toEqual(tool.category);
      expect(parent!.tools.some((entry) => entry.to === tool.to)).toBe(true);
    }

    const indexes = TOOL_DEFS.map((tool) => tool.index).sort();
    expect(indexes).toEqual(Array.from({ length: 29 }, (_, i) => String(i).padStart(2, '0')));
  });

  it('lists the screen test under device tests and keeps the shade challenge under human benchmarks', () => {
    expect(getToolByPath('/screen-test')?.categoryId).toBe('device-tests');
    expect(getToolByPath('/color-test')?.categoryId).toBe('human-benchmark');
  });

  it('preserves the existing featured flags and tool paths', () => {
    const featured = TOOL_DEFS.filter((tool) => tool.featured).map((tool) => tool.to);
    expect([...featured].sort()).toEqual(EXPECTED_FEATURED_PATHS);
    expect(
      TOOL_DEFS.filter((tool) => !tool.featured).every((tool) => tool.featured === undefined),
    ).toBe(true);
  });

  it('provides bilingual titles, descriptions, tags and meta descriptions for every tool', () => {
    for (const tool of TOOL_DEFS) {
      for (const field of [tool.title, tool.description, tool.metaDescription]) {
        expect(field, `${tool.to} is missing a bilingual pair`).toBeDefined();
        expect(field).toHaveLength(2);
        for (const value of field!) {
          expect(typeof value).toBe('string');
          expect(value.trim().length).toBeGreaterThan(0);
        }
      }
      expect(tool.description[0].length).toBeGreaterThan(20);
      expect(tool.description[1].length).toBeGreaterThan(10);
      expect(tool.metaDescription![0].length).toBeGreaterThan(40);
      expect(tool.metaDescription![1].length).toBeGreaterThan(20);
      expect(tool.tags.length).toBeGreaterThan(0);
      for (const tag of tool.tags) {
        expect(tag).toHaveLength(2);
        expect(tag[0].length + tag[1].length).toBeGreaterThan(0);
      }
    }

    for (const category of TOOL_CATEGORIES) {
      expect(category.id.length).toBeGreaterThan(0);
      expect(category.category).toHaveLength(2);
      expect(category.category[0].length).toBeGreaterThan(0);
      expect(category.category[1].length).toBeGreaterThan(0);
      expect(category.tools.length).toBeGreaterThan(0);
    }
  });

  it('describes AI Super Resolution as self-hosted, chunked and SHA-256 verified', () => {
    const tool = getToolByPath('/super-resolution');
    expect(tool).toBeDefined();
    const english = [tool!.description[0], tool!.metaDescription![0]].join(' ').toLowerCase();
    const chinese = [tool!.description[1], tool!.metaDescription![1]].join(' ');

    expect(english).toContain('self-hosted');
    expect(english).toContain('sha-256');
    expect(english).toContain('chunk');
    expect(english).not.toContain('download on first use');
    expect(chinese).toContain('自托管');
    expect(chinese).toContain('SHA-256');
    expect(chinese).toContain('分块');
  });
});

describe('indexable paths', () => {
  it('derives indexable paths from the registry and keeps site.ts in sync', () => {
    expect(INDEXABLE_PATHS).toEqual(['/', ...TOOL_PATHS, '/about']);
    expect(INDEXABLE_PATHS).toHaveLength(31);
    expect(new Set(INDEXABLE_PATHS).size).toBe(31);
    expect(SITE_INDEXABLE_PATHS).toBe(INDEXABLE_PATHS);

    for (const toolPath of TOOL_PATHS) {
      expect(isIndexablePath(toolPath)).toBe(true);
      expect(isIndexablePath(`/zh${toolPath}`)).toBe(true);
    }
    expect(isIndexablePath('/')).toBe(true);
    expect(isIndexablePath('/zh')).toBe(true);
    expect(isIndexablePath('/zh/')).toBe(true);
    expect(isIndexablePath('/about')).toBe(true);
    expect(isIndexablePath('/zh/about')).toBe(true);
    expect(isIndexablePath('/image-converter')).toBe(false);
    expect(isIndexablePath('/csv-json')).toBe(false);
    expect(isIndexablePath('/not-a-tool')).toBe(false);
  });
});

describe('route table', () => {
  it('routes every registered tool with a lazy page component', () => {
    expect(TOOL_ROUTES.map((route) => route.path)).toEqual(TOOL_PATHS);
    for (const tool of TOOL_DEFS) {
      expect(TOOL_PAGE_COMPONENTS[tool.to], `${tool.to} has no page component`).toBeDefined();
      const route = TOOL_ROUTES.find((candidate) => candidate.path === tool.to);
      expect(route).toBeDefined();
      expect(route!.Component).toBe(TOOL_PAGE_COMPONENTS[tool.to]);
      expect(route!.routePath).toBe(tool.to.slice(1));
      expect(route!.tool).toBe(tool);
    }
  });

  it('keeps the mind map route outside SiteLayout and the other tools inside it', () => {
    expect(FULLSCREEN_TOOL_PATHS).toEqual(['/mindmap']);
    expect(FULLSCREEN_TOOL_ROUTES.map((route) => route.path)).toEqual(['/mindmap']);
    expect(LAYOUT_TOOL_ROUTES.map((route) => route.path)).toEqual(
      TOOL_PATHS.filter((path) => path !== '/mindmap'),
    );
    expect(LAYOUT_TOOL_ROUTES.some((route) => route.path === '/mindmap')).toBe(false);
    expect(TOOL_ROUTES).toHaveLength(29);
  });

  it('covers every indexable path and keeps the legacy redirects', () => {
    for (const logicalPath of INDEXABLE_PATHS) {
      expect(ROUTE_PATHS).toContain(logicalPath);
    }
    expect(ROUTE_PATHS).toContain('/about');
    expect(ABOUT_PAGE_COMPONENT).toBeDefined();

    expect(REDIRECT_ROUTES).toEqual([
      { from: '/index.html', to: '/' },
      { from: '/image-converter', to: '/image?tab=convert' },
      { from: '/image-cropper', to: '/image?tab=crop' },
      { from: '/csv-json', to: '/data-converter' },
      { from: '/config-converter', to: '/data-converter' },
    ]);
    for (const redirect of REDIRECT_ROUTES) {
      expect(ROUTE_PATHS).toContain(redirect.from);
      expect(TOOL_PAGE_COMPONENTS[redirect.from]).toBeUndefined();
    }
    expect(new Set(ROUTE_PATHS).size).toBe(ROUTE_PATHS.length);
  });
});

describe('getRouteMeta', () => {
  it('returns home and about metadata, including language-prefixed paths', () => {
    for (const pathname of ['/', '/zh', '/zh/', '/?ref=nav', '/index.html']) {
      expect(getRouteMeta(pathname)).toEqual(HOME_META);
    }
    for (const pathname of ['/about', '/zh/about', '/zh/about/', '/about?ref=footer']) {
      expect(getRouteMeta(pathname)).toEqual(ABOUT_META);
    }
    expect(HOME_META.title).toHaveLength(2);
    expect(HOME_META.description[0]).toContain('browser-native toolbox');
    expect(HOME_META.description[1]).toContain('浏览器本地工具箱');
    expect(HOME_META.description[0].toLowerCase()).toContain('real-esrgan');
    expect(HOME_META.description[1]).toContain('Real-ESRGAN');
    expect(ABOUT_META.title).toEqual(['About · Cantstop Tools', '关于 · Cantstop Tools']);
  });

  it('returns route-specific title and description for every tool', () => {
    for (const tool of TOOL_DEFS) {
      const en = getRouteMeta(tool.to);
      expect(en, `${tool.to} has no route meta`).not.toBeNull();
      expect(en!.title).toEqual([
        `${tool.title[0]} · Cantstop Tools`,
        `${tool.title[1]} · Cantstop Tools`,
      ]);
      expect(en!.description).toEqual(tool.metaDescription);
      expect(en!.description[0].length).toBeGreaterThan(40);
      expect(en!.description[1].length).toBeGreaterThan(20);

      expect(getRouteMeta(`/zh${tool.to}`)).toEqual(en);
      expect(getRouteMeta(`/zh${tool.to}/`)).toEqual(en);
      expect(getRouteMeta(`${tool.to}/?utm=1#top`)).toEqual(en);
    }
  });

  it('returns null for unknown paths and legacy redirects', () => {
    for (const pathname of [
      '/nope',
      '/zh/nope',
      '/image-converter',
      '/csv-json',
      '/zh/color/extra',
    ]) {
      expect(getRouteMeta(pathname)).toBeNull();
    }
  });

  it('normalizes paths consistently', () => {
    expect(normalizeRoutePath('')).toBe('/');
    expect(normalizeRoutePath('/zh')).toBe('/');
    expect(normalizeRoutePath('/zh/')).toBe('/');
    expect(normalizeRoutePath('/zh/image/')).toBe('/image');
    expect(normalizeRoutePath('image?tab=crop#x')).toBe('/image');
    expect(normalizeRoutePath('/zh/image?tab=crop')).toBe('/image');
    expect(normalizeRoutePath('/index.html')).toBe('/');
  });
});

describe('sitemap sync', () => {
  it('contains 62 URLs covering every indexable path in English and Chinese', () => {
    const sitemap = readText('public/sitemap.xml');
    expect(sitemap.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n<urlset')).toBe(true);
    expect(sitemap.endsWith('</urlset>\n')).toBe(true);
    expect((sitemap.match(/<loc>/g) ?? []).length).toBe(62);
    expect((sitemap.match(/<url>/g) ?? []).length).toBe(62);
    expect((sitemap.match(/hreflang="en"/g) ?? []).length).toBe(62);
    expect((sitemap.match(/hreflang="zh-CN"/g) ?? []).length).toBe(62);
    expect((sitemap.match(/hreflang="x-default"/g) ?? []).length).toBe(62);

    const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
    const expected = INDEXABLE_PATHS.flatMap((logicalPath) => [
      logicalPath === '/' ? 'https://cantstop.win/' : `https://cantstop.win${logicalPath}`,
      logicalPath === '/' ? 'https://cantstop.win/zh' : `https://cantstop.win/zh${logicalPath}`,
    ]);
    expect(locs).toEqual(expected);

    const blocks = sitemap.split('  <url>').slice(1);
    const blockFor = (loc: string) =>
      blocks.find((block) => block.includes(`<loc>${loc}</loc>`)) ?? '';
    for (const logicalPath of INDEXABLE_PATHS) {
      const enLoc =
        logicalPath === '/' ? 'https://cantstop.win/' : `https://cantstop.win${logicalPath}`;
      const zhLoc =
        logicalPath === '/' ? 'https://cantstop.win/zh' : `https://cantstop.win/zh${logicalPath}`;
      for (const block of [blockFor(enLoc), blockFor(zhLoc)]) {
        expect(block).toContain(`hreflang="en" href="${enLoc}"`);
        expect(block).toContain(`hreflang="zh-CN" href="${zhLoc}"`);
        expect(block).toContain(`hreflang="x-default" href="${enLoc}"`);
        expect(block).toContain('<changefreq>');
        expect(block).toContain('<priority>');
      }
    }

    expect(blockFor('https://cantstop.win/')).toContain('<changefreq>weekly</changefreq>');
    expect(blockFor('https://cantstop.win/')).toContain('<priority>1.0</priority>');
    expect(blockFor('https://cantstop.win/about')).toContain('<priority>0.6</priority>');
    expect(blockFor('https://cantstop.win/image')).toContain('<changefreq>monthly</changefreq>');
    expect(blockFor('https://cantstop.win/image')).toContain('<priority>0.8</priority>');
  });

  it('matches the output of scripts/generate-sitemap.mjs', () => {
    const output = execFileSync(process.execPath, ['scripts/generate-sitemap.mjs', '--check'], {
      cwd: ROOT,
      encoding: 'utf8',
    });
    expect(output).toContain('62 URLs');
    expect(output).toContain('31 paths');
  });
});

describe('README and credits sync', () => {
  it('mentions every registered tool title', () => {
    const readme = readText('README.md');
    for (const tool of TOOL_DEFS) {
      expect(readme, `README.md is missing "${tool.title[0]}"`).toContain(`**${tool.title[0]}**`);
    }
  });

  it('documents the self-hosted AI runtime, models and SHA-256 verification accurately', () => {
    const readme = readText('README.md');
    const english = readme.toLowerCase();

    expect(readme).toContain('ONNX Runtime Web 1.31.1');
    expect(readme).toContain('self-hosted');
    expect(readme).toContain('SHA-256 verified');
    expect(readme).toContain('realesrgan-x2plus');
    expect(readme).toContain('realesrgan-x4plus-anime-6b');
    expect(english).not.toContain('download on first use');
    expect(english).not.toMatch(/with real-esrgan,\s*with real-esrgan/);
    expect(readme).not.toMatch(/Verified FP16/);
    expect(english).not.toContain('build:pages');
    expect(english).not.toContain('cloudflare pages');
  });

  it('keeps the README acknowledgements in sync with ACKNOWLEDGEMENTS', () => {
    const readme = readText('README.md');
    const expected = ACKNOWLEDGEMENTS.flatMap((group) => group.items);
    for (const group of ACKNOWLEDGEMENTS) {
      for (const credit of group.items) {
        expect(readme, `README.md is missing credit "${credit.name}"`).toContain(
          `[${credit.name}](${credit.url})`,
        );
      }
    }
    const modelGroup = ACKNOWLEDGEMENTS.find((group) => group.id === 'models');
    expect(modelGroup).toBeDefined();
    const modelNames = modelGroup!.items.map((item) => item.name);
    expect(modelNames.length).toBeGreaterThanOrEqual(3);
    expect(modelGroup!.items.some((item) => item.name.includes('x2plus'))).toBe(true);
    expect(modelGroup!.items.some((item) => item.name.includes('anime'))).toBe(true);
    expect(
      modelGroup!.items
        .filter((item) => item.name.toLowerCase().includes('skillsafe'))
        .every((item) => item.description[0].includes('SHA-256')),
    ).toBe(true);

    // The Acknowledgements list itself must match ACKNOWLEDGEMENTS exactly,
    // including URLs and licenses (extra trailing notes such as revisions or
    // "(1.31.1, self-hosted)" are allowed after the license).
    const section = readme.slice(
      readme.indexOf('## Acknowledgements'),
      readme.indexOf('## License'),
    );
    expect(section.length).toBeGreaterThan(0);
    const listed = [...section.matchAll(/^- \[([^\]]+)\]\(([^)]+)\) — (.+)$/gm)].map((match) => ({
      name: match[1],
      url: match[2],
      license: match[3],
    }));
    expect([...listed.map((entry) => entry.name)].sort()).toEqual(
      expected.map((item) => item.name).sort(),
    );
    for (const item of expected) {
      const entry = listed.find((candidate) => candidate.name === item.name);
      expect(entry, `README.md credit "${item.name}" is not a list entry`).toBeDefined();
      expect(entry!.url, `README.md URL for "${item.name}"`).toBe(item.url);
      expect(
        entry!.license.startsWith(item.license),
        `README.md license for "${item.name}" should start with "${item.license}"`,
      ).toBe(true);
    }
  });

  it('documents the current tooling commands and Workers-only deployment', () => {
    const readme = readText('README.md');
    for (const script of [
      'dev',
      'build',
      'preview',
      'typecheck',
      'lint',
      'format:check',
      'test',
      'test:e2e',
      'check:i18n',
      'check:sitemap',
      'check:csp',
      'verify',
      'deploy',
    ]) {
      expect(readme, `README.md is missing "npm run ${script}"`).toContain(`npm run ${script}`);
    }
    expect(readme).toContain('Node.js **>= 22.13.0**');
    expect(readme).toContain('Cloudflare Workers');
    expect(readme).toContain('node scripts/generate-sitemap.mjs');
    expect(readme.toLowerCase()).not.toContain('build:pages');
  });

  it('keeps the documented npm scripts in sync with package.json', () => {
    const readme = readText('README.md');
    const pkg = JSON.parse(readText('package.json')) as { scripts?: Record<string, string> };
    const allScripts = pkg.scripts ?? {};
    // Lifecycle hooks (predev, prebuild, pretest:e2e, predeploy) are documented
    // in prose next to the command they wrap; every other script needs a row.
    const scripts = Object.keys(allScripts).filter((name) => {
      const target = name.startsWith('pre')
        ? name.slice(3)
        : name.startsWith('post')
          ? name.slice(4)
          : '';
      return !(target && target in allScripts);
    });
    expect(scripts.length).toBeGreaterThan(0);
    for (const script of scripts) {
      expect(readme, `README.md is missing "npm run ${script}"`).toContain(`npm run ${script}`);
    }
    const mentioned = [...readme.matchAll(/npm run ([a-z0-9:-]+)/g)].map((match) => match[1]);
    for (const name of new Set(mentioned)) {
      expect(scripts, `README.md mentions unknown script "npm run ${name}"`).toContain(name);
    }
  });

  it('keeps the documented Node requirement in sync with package.json and .nvmrc', () => {
    const readme = readText('README.md');
    const pkg = JSON.parse(readText('package.json')) as { engines?: { node?: string } };
    const pinned = readText('.nvmrc').trim();
    expect(pinned.length).toBeGreaterThan(0);
    expect(pkg.engines?.node).toBe(`>=${pinned}`);
    expect(readme).toContain(`Node.js **>= ${pinned}**`);
    expect(readme).toContain(`pins ${pinned}`);
  });
});
