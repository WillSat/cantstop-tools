import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const dist = path.resolve('dist');
const manifestPath = path.join(dist, '.vite', 'manifest.json');

if (!fs.existsSync(manifestPath)) {
  console.error('[sw] missing Vite manifest; set build.manifest = true');
  process.exit(1);
}

const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const entry = Object.entries(manifest).find(([, item]) => item.isEntry);
if (!entry) {
  console.error('[sw] no entry chunk found in manifest');
  process.exit(1);
}

const shell = new Set(['/', '/index.html']);
const visited = new Set();

function addFile(file) {
  if (!file) return;
  shell.add(`/${file.replace(/^\//, '')}`);
}

function visitChunk(key) {
  if (!key || visited.has(key)) return;
  visited.add(key);
  const chunk = manifest[key];
  if (!chunk) return;
  addFile(chunk.file);
  for (const css of chunk.css ?? []) addFile(css);
  for (const imported of chunk.imports ?? []) visitChunk(imported);
}

visitChunk(entry[0]);

// Fonts (and other local assets) referenced by the entry CSS.
for (const url of [...shell]) {
  if (!url.endsWith('.css')) continue;
  const cssPath = path.join(dist, url.slice(1));
  if (!fs.existsSync(cssPath)) continue;
  const css = fs.readFileSync(cssPath, 'utf8');
  for (const match of css.matchAll(/url\(([^)]+)\)/g)) {
    const ref = match[1].trim().replace(/^['"]|['"]$/g, '');
    if (!ref || ref.startsWith('data:') || ref.startsWith('http') || ref.startsWith('//')) continue;
    const resolved = ref.startsWith('/')
      ? ref
      : new URL(ref, `https://cantstop.win${url}`).pathname;
    if (resolved.startsWith('/assets/')) shell.add(resolved);
  }
}

// Manifest icons plus the top-level files needed for install/offline branding.
const webManifestPath = path.join(dist, 'site.webmanifest');
if (fs.existsSync(webManifestPath)) {
  const webManifest = JSON.parse(fs.readFileSync(webManifestPath, 'utf8'));
  shell.add('/site.webmanifest');
  for (const icon of webManifest.icons ?? []) {
    if (typeof icon.src === 'string' && icon.src.startsWith('/')) shell.add(icon.src);
  }
}

for (const file of [
  'favicon.svg',
  'apple-touch-icon.png',
  'icon-192.png',
  'icon-512.png',
  'icon-maskable-192.png',
  'icon-maskable-512.png',
]) {
  if (fs.existsSync(path.join(dist, file))) shell.add(`/${file}`);
}

// Parser-blocking classic scripts in the document head (language redirect,
// theme boot, meta injection). index.html requests them before the app boots,
// so a cached shell needs them precached to work offline.
const indexHtmlPath = path.join(dist, 'index.html');
if (fs.existsSync(indexHtmlPath)) {
  const html = fs.readFileSync(indexHtmlPath, 'utf8');
  for (const match of html.matchAll(/(?:src|href)=["'](\/scripts\/[^"'?#]+)["']/g)) {
    const scriptUrl = match[1];
    if (!fs.existsSync(path.join(dist, scriptUrl.slice(1)))) {
      console.error(`[sw] index.html references missing boot script: ${scriptUrl}`);
      process.exit(1);
    }
    shell.add(scriptUrl);
  }
}
for (const file of ['scripts/boot.js', 'scripts/head.js']) {
  if (fs.existsSync(path.join(dist, file))) shell.add(`/${file}`);
}

const shellList = [...shell].sort();

const hash = crypto.createHash('sha256');
hash.update(fs.readFileSync('scripts/sw-template.js'));
for (const url of shellList) {
  const file = path.join(dist, url === '/' ? 'index.html' : url.slice(1));
  if (!fs.existsSync(file)) {
    console.error(`[sw] missing shell asset: ${url}`);
    process.exit(1);
  }
  hash.update(url);
  hash.update(fs.readFileSync(file));
}
const version = hash.digest('hex').slice(0, 16);

const template = fs.readFileSync('scripts/sw-template.js', 'utf8');
if (!template.includes('__VERSION__') || !template.includes('__SHELL__')) {
  console.error('[sw] template is missing __VERSION__ or __SHELL__ placeholder');
  process.exit(1);
}
const output = template
  .replace('__VERSION__', version)
  .replace('__SHELL__', JSON.stringify(shellList));

fs.writeFileSync(path.join(dist, 'sw.js'), output);
fs.rmSync(path.join(dist, '.vite'), { recursive: true, force: true });

console.log(`[sw] generated sw.js ${version} with ${shellList.length} shell assets`);
