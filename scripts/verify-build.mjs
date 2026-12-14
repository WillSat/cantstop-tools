#!/usr/bin/env node
/**
 * Verify the production build output in dist/ after `vite build` and
 * `scripts/build-sw.mjs` have run.
 *
 * Checks:
 *   - required shell/static files exist and are non-empty;
 *   - every local URL referenced by dist/index.html resolves to a dist file;
 *   - the generated service worker has a concrete version/shell list, every
 *     precached shell asset exists, and no template placeholders remain;
 *   - every file under dist/ is smaller than 25 MiB (Cloudflare Workers static
 *     asset limit; AI runtime/model chunks are split below this limit);
 *   - public/ai assets (committed models + generated ONNX Runtime files) were
 *     copied into dist/ai with identical sizes;
 *   - scripts/verify-csp.mjs --dist passes, when that script is present.
 *
 * Usage: node scripts/verify-build.mjs
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST_DIR = path.join(ROOT, 'dist');
const MAX_FILE_BYTES = 25 * 1024 * 1024;
const REQUIRED_FILES = [
  'index.html',
  'sw.js',
  'site.webmanifest',
  'robots.txt',
  'sitemap.xml',
  '_headers',
];

const errors = [];
const notes = [];
const fail = (message) => errors.push(message);

function formatBytes(bytes) {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MiB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  return `${bytes} B`;
}

function walkFiles(dir) {
  const files = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...walkFiles(fullPath));
    } else if (entry.isFile()) {
      files.push(fullPath);
    }
  }
  return files;
}

function checkRequiredFiles() {
  for (const relative of REQUIRED_FILES) {
    const fullPath = path.join(DIST_DIR, relative);
    if (!existsSync(fullPath)) {
      fail(`missing required build file: dist/${relative}`);
      continue;
    }
    const size = statSync(fullPath).size;
    if (size === 0) fail(`required build file is empty: dist/${relative}`);
  }
}

function checkIndexReferences() {
  const indexPath = path.join(DIST_DIR, 'index.html');
  if (!existsSync(indexPath)) return;
  const html = readFileSync(indexPath, 'utf8');
  if (!html.includes('id="root"')) {
    fail('dist/index.html does not contain the #root mount element');
  }
  if (!/src=["']\/assets\/[^"']+\.js["']/.test(html)) {
    fail('dist/index.html does not reference a built /assets/*.js entry');
  }

  // Every root-relative asset URL in the shell must be present in dist/.
  const referenced = new Set();
  for (const match of html.matchAll(/(?:src|href)=["'](\/[^"'#?]+)["']/g)) {
    referenced.add(match[1]);
  }
  for (const url of referenced) {
    if (url === '/' || url.endsWith('/')) continue;
    const fullPath = path.join(DIST_DIR, url.slice(1));
    if (!existsSync(fullPath)) {
      fail(`dist/index.html references missing local asset: ${url}`);
    }
  }
  notes.push(`index.html references ${referenced.size} local shell URLs, all present in dist`);
}

function checkServiceWorker() {
  const swPath = path.join(DIST_DIR, 'sw.js');
  if (!existsSync(swPath)) return;
  const source = readFileSync(swPath, 'utf8');
  if (source.includes('__VERSION__') || source.includes('__SHELL__')) {
    fail('dist/sw.js still contains build-sw template placeholders');
  }
  if (!/const VERSION = '[0-9a-f]{16}';/.test(source)) {
    fail('dist/sw.js is missing the generated 16-hex VERSION constant');
  }
  if (!source.includes('cantstop-shell-')) {
    fail('dist/sw.js does not reference the cantstop-shell-* cache prefix');
  }
  for (const event of ['install', 'fetch', 'message']) {
    if (!source.includes(`addEventListener('${event}'`)) {
      fail(`dist/sw.js does not register a '${event}' listener`);
    }
  }

  const shellMatch = source.match(/const SHELL = (\[[\s\S]*?\]);/);
  if (!shellMatch) {
    fail('dist/sw.js does not contain a generated SHELL asset list');
    return;
  }
  let shell;
  try {
    shell = JSON.parse(shellMatch[1]);
  } catch {
    fail('dist/sw.js SHELL asset list is not valid JSON');
    return;
  }
  if (!Array.isArray(shell) || shell.length === 0) {
    fail('dist/sw.js SHELL asset list is empty');
    return;
  }
  const missing = [];
  for (const url of shell) {
    if (typeof url !== 'string' || !url.startsWith('/')) {
      fail(`dist/sw.js SHELL contains an invalid URL: ${JSON.stringify(url)}`);
      continue;
    }
    const relative = url === '/' ? 'index.html' : url.slice(1);
    if (!existsSync(path.join(DIST_DIR, relative))) missing.push(url);
  }
  if (missing.length > 0) {
    fail(`dist/sw.js precaches ${missing.length} missing asset(s): ${missing.join(', ')}`);
  } else {
    notes.push(`sw.js precaches ${shell.length} shell assets, all present in dist`);
  }
}

function checkFileSizes() {
  const files = walkFiles(DIST_DIR);
  let totalBytes = 0;
  let largest = { relative: '', size: 0 };
  let tooLarge = 0;
  for (const fullPath of files) {
    const size = statSync(fullPath).size;
    totalBytes += size;
    if (size > largest.size) {
      largest = { relative: path.relative(DIST_DIR, fullPath), size };
    }
    if (size >= MAX_FILE_BYTES) {
      tooLarge += 1;
      fail(
        `dist/${path.relative(DIST_DIR, fullPath)} is ${formatBytes(size)}; every dist file must stay under 25 MiB`,
      );
    }
  }
  notes.push(
    `dist has ${files.length} files (${formatBytes(totalBytes)} total); largest is ${largest.relative} (${formatBytes(largest.size)})`,
  );
  return tooLarge;
}

function checkAiAssets() {
  const publicAiDir = path.join(ROOT, 'public', 'ai');
  if (!existsSync(publicAiDir)) {
    fail('public/ai is missing (expected committed models and generated ORT assets)');
    return;
  }
  const sourceFiles = walkFiles(publicAiDir);
  let verified = 0;
  for (const sourcePath of sourceFiles) {
    const relative = path.relative(publicAiDir, sourcePath);
    const distPath = path.join(DIST_DIR, 'ai', relative);
    if (!existsSync(distPath)) {
      fail(`missing AI asset in dist: dist/ai/${relative} (from public/ai/${relative})`);
      continue;
    }
    const expected = statSync(sourcePath).size;
    const actual = statSync(distPath).size;
    if (expected !== actual) {
      fail(`dist/ai/${relative} is ${actual} bytes; public/ai/${relative} is ${expected} bytes`);
      continue;
    }
    if (expected >= MAX_FILE_BYTES) {
      fail(`public/ai/${relative} is ${formatBytes(expected)}; chunks must stay under 25 MiB`);
    }
    verified += 1;
  }
  notes.push(`copied ${verified} AI asset file(s) from public/ai to dist/ai with matching sizes`);
}

function runCspCheck() {
  const scriptPath = path.join(ROOT, 'scripts', 'verify-csp.mjs');
  if (!existsSync(scriptPath)) {
    notes.push('scripts/verify-csp.mjs not present; skipped post-build CSP check');
    return;
  }
  const result = spawnSync(process.execPath, [scriptPath, '--dist'], {
    cwd: ROOT,
    stdio: 'inherit',
  });
  if (result.error) {
    fail(`failed to run scripts/verify-csp.mjs --dist: ${result.error.message}`);
  } else if (result.status !== 0) {
    fail('scripts/verify-csp.mjs --dist failed (see output above)');
  }
}

function main() {
  if (!existsSync(DIST_DIR)) {
    console.error('[verify-build] dist/ is missing; run `npm run build` first.');
    process.exit(1);
  }

  checkRequiredFiles();
  checkIndexReferences();
  checkServiceWorker();
  checkFileSizes();
  checkAiAssets();
  runCspCheck();

  for (const note of notes) console.log(`[verify-build] ${note}`);

  if (errors.length > 0) {
    console.error(`\n[verify-build] FAILED (${errors.length}):`);
    for (const error of errors) console.error(`  ✗ ${error}`);
    process.exit(1);
  }

  console.log(
    '[verify-build] OK: dist is complete, under the 25 MiB per-file limit and CSP-consistent.',
  );
}

main();
