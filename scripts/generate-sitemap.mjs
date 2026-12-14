#!/usr/bin/env node
/**
 * Generate public/sitemap.xml from src/data/tools.json.
 *
 * Usage:
 *   node scripts/generate-sitemap.mjs          # write public/sitemap.xml
 *   node scripts/generate-sitemap.mjs --check  # fail if public/sitemap.xml is stale
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE_ORIGIN = 'https://cantstop.win';
const REGISTRY_PATH = path.join(ROOT, 'src/data/tools.json');
const OUTPUT_PATH = path.join(ROOT, 'public/sitemap.xml');

function xmlEscape(value) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Logical paths in sitemap order. Must match INDEXABLE_PATHS in
 * src/lib/tools.ts: home, every indexable tool in registry order, about.
 */
function getIndexablePaths(registry) {
  const paths = ['/'];
  for (const category of registry.categories ?? []) {
    for (const tool of category.tools ?? []) {
      if (tool.indexable === false) continue;
      paths.push(tool.to);
    }
  }
  paths.push('/about');
  return paths;
}

function entryFor(loc, enUrl, zhUrl, changefreq, priority) {
  return [
    '  <url>',
    `    <loc>${xmlEscape(loc)}</loc>`,
    `    <xhtml:link rel="alternate" hreflang="en" href="${xmlEscape(enUrl)}"/>`,
    `    <xhtml:link rel="alternate" hreflang="zh-CN" href="${xmlEscape(zhUrl)}"/>`,
    `    <xhtml:link rel="alternate" hreflang="x-default" href="${xmlEscape(enUrl)}"/>`,
    `    <changefreq>${changefreq}</changefreq>`,
    `    <priority>${priority}</priority>`,
    '  </url>',
  ].join('\n');
}

function buildSitemap(registry) {
  const paths = getIndexablePaths(registry);
  const entries = [];
  for (const logicalPath of paths) {
    const enUrl = logicalPath === '/' ? `${SITE_ORIGIN}/` : `${SITE_ORIGIN}${logicalPath}`;
    const zhUrl = logicalPath === '/' ? `${SITE_ORIGIN}/zh` : `${SITE_ORIGIN}/zh${logicalPath}`;
    const changefreq = logicalPath === '/' ? 'weekly' : 'monthly';
    const priority = logicalPath === '/' ? '1.0' : logicalPath === '/about' ? '0.6' : '0.8';
    entries.push(
      entryFor(enUrl, enUrl, zhUrl, changefreq, priority),
      entryFor(zhUrl, enUrl, zhUrl, changefreq, priority),
    );
  }

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
    ...entries,
    '</urlset>',
    '',
  ].join('\n');
}

const isMain =
  Boolean(process.argv[1]) && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  const registry = JSON.parse(readFileSync(REGISTRY_PATH, 'utf8'));
  const generated = buildSitemap(registry);
  const urlCount = getIndexablePaths(registry).length * 2;

  if (process.argv.includes('--check')) {
    const current = existsSync(OUTPUT_PATH) ? readFileSync(OUTPUT_PATH, 'utf8') : '';
    if (current !== generated) {
      console.error(
        '[sitemap] public/sitemap.xml is out of date. Run: node scripts/generate-sitemap.mjs',
      );
      process.exit(1);
    }
    console.log(
      `[sitemap] public/sitemap.xml is up to date (${urlCount} URLs, ${urlCount / 2} paths).`,
    );
  } else {
    writeFileSync(OUTPUT_PATH, generated);
    console.log(`[sitemap] wrote public/sitemap.xml (${urlCount} URLs, ${urlCount / 2} paths).`);
  }
}
