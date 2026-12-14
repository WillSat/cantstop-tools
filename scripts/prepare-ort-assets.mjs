#!/usr/bin/env node
/**
 * Prepare self-hosted ONNX Runtime Web assets for the AI super-resolution tool.
 *
 * Source of truth: the pinned `onnxruntime-web` package in node_modules.
 * Output (gitignored, served from public/):
 *   public/ai/ort/1.31.1/ort.webgpu.bundle.min.mjs
 *   public/ai/ort/1.31.1/ort-wasm-simd-threaded.asyncify.mjs
 *   public/ai/ort/1.31.1/ort-wasm-simd-threaded.asyncify.wasm.part-0001
 *   public/ai/ort/1.31.1/ort-wasm-simd-threaded.asyncify.wasm.part-0002
 *   public/ai/ort/1.31.1/manifest.json
 *
 * Every generated file is < 25 MiB. The script is idempotent: it verifies the
 * existing output and skips rewriting when everything already matches.
 *
 * Usage: node scripts/prepare-ort-assets.mjs [--force]
 */
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const ORT_VERSION = '1.31.1';
export const ORT_PACKAGE = 'onnxruntime-web';
export const ORT_MODULE_FILE = 'ort.webgpu.bundle.min.mjs';
export const ORT_LOADER_FILE = 'ort-wasm-simd-threaded.asyncify.mjs';
export const ORT_WASM_FILE = 'ort-wasm-simd-threaded.asyncify.wasm';
/** Wasm chunks are 16 MiB so every generated file stays comfortably under 25 MiB. */
export const ORT_CHUNK_BYTES = 16 * 1024 * 1024;
export const MAX_ASSET_PART_BYTES = 25 * 1024 * 1024;

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE_DIR = join(ROOT, 'node_modules', ORT_PACKAGE, 'dist');
export const ORT_PUBLIC_DIR = join(ROOT, 'public', 'ai', 'ort', ORT_VERSION);
export const ORT_PUBLIC_PATH = `/ai/ort/${ORT_VERSION}/`;
export const ORT_MANIFEST_FILE = 'manifest.json';
export const ORT_MANIFEST_PATH = `${ORT_PUBLIC_PATH}${ORT_MANIFEST_FILE}`;

function sha256(buffer) {
  return createHash('sha256').update(buffer).digest('hex');
}

function partFileName(file, index, total) {
  if (total === 1) return file;
  return `${file}.part-${String(index + 1).padStart(4, '0')}`;
}

/** Compute the deterministic manifest + file buffers from node_modules. */
export function planOrtAssets() {
  const packageJsonPath = join(ROOT, 'node_modules', ORT_PACKAGE, 'package.json');
  if (!existsSync(packageJsonPath)) {
    throw new Error(
      `Cannot find ${ORT_PACKAGE} in node_modules. Run "npm ci" (or "npm install") before preparing the AI runtime.`,
    );
  }
  const packageJson = JSON.parse(readFileSync(packageJsonPath, 'utf8'));
  if (packageJson.version !== ORT_VERSION) {
    throw new Error(
      `Expected ${ORT_PACKAGE}@${ORT_VERSION}, found ${packageJson.version}. ` +
        'Update scripts/prepare-ort-assets.mjs and src/lib/superres/runtime.ts together.',
    );
  }

  const modulePath = join(SOURCE_DIR, ORT_MODULE_FILE);
  const loaderPath = join(SOURCE_DIR, ORT_LOADER_FILE);
  const wasmPath = join(SOURCE_DIR, ORT_WASM_FILE);
  for (const sourcePath of [modulePath, loaderPath, wasmPath]) {
    if (!existsSync(sourcePath)) {
      throw new Error(`Missing ONNX Runtime Web source file: ${sourcePath}`);
    }
  }

  const moduleBuffer = readFileSync(modulePath);
  const loaderBuffer = readFileSync(loaderPath);
  const wasmBuffer = readFileSync(wasmPath);

  const totalParts =
    wasmBuffer.byteLength > MAX_ASSET_PART_BYTES
      ? Math.ceil(wasmBuffer.byteLength / ORT_CHUNK_BYTES)
      : 1;
  const parts = [];
  for (let index = 0; index < totalParts; index += 1) {
    const start = index * ORT_CHUNK_BYTES;
    const end = Math.min(wasmBuffer.byteLength, start + ORT_CHUNK_BYTES);
    const fileName = partFileName(ORT_WASM_FILE, index, totalParts);
    const slice = wasmBuffer.subarray(start, end);
    if (slice.byteLength >= MAX_ASSET_PART_BYTES) {
      throw new Error(
        `Refusing to write ${fileName}: ${slice.byteLength} bytes is not under 25 MiB.`,
      );
    }
    parts.push({
      file: fileName,
      path: `${ORT_PUBLIC_PATH}${fileName}`,
      bytes: slice.byteLength,
      sha256: sha256(slice),
    });
  }

  const manifest = {
    runtime: ORT_PACKAGE,
    version: ORT_VERSION,
    chunkBytes: ORT_CHUNK_BYTES,
    maxPartBytes: MAX_ASSET_PART_BYTES,
    module: {
      path: `${ORT_PUBLIC_PATH}${ORT_MODULE_FILE}`,
      bytes: moduleBuffer.byteLength,
      sha256: sha256(moduleBuffer),
    },
    loader: {
      path: `${ORT_PUBLIC_PATH}${ORT_LOADER_FILE}`,
      bytes: loaderBuffer.byteLength,
      sha256: sha256(loaderBuffer),
    },
    wasm: {
      file: ORT_WASM_FILE,
      bytes: wasmBuffer.byteLength,
      sha256: sha256(wasmBuffer),
      parts,
    },
  };

  return {
    manifest,
    files: new Map([
      [ORT_MODULE_FILE, moduleBuffer],
      [ORT_LOADER_FILE, loaderBuffer],
      ...parts.map((part, index) => {
        const start = index * ORT_CHUNK_BYTES;
        const end = Math.min(wasmBuffer.byteLength, start + ORT_CHUNK_BYTES);
        return [part.file, wasmBuffer.subarray(start, end)];
      }),
    ]),
  };
}

function existingOutputMatches(manifest, files) {
  const manifestPath = join(ORT_PUBLIC_DIR, ORT_MANIFEST_FILE);
  if (!existsSync(manifestPath)) return false;
  try {
    const existing = JSON.parse(readFileSync(manifestPath, 'utf8'));
    if (JSON.stringify(existing) !== JSON.stringify(manifest)) return false;
    const expectedFiles = [...files.keys(), ORT_MANIFEST_FILE];
    const directoryEntries = readdirSync(ORT_PUBLIC_DIR).sort();
    if (JSON.stringify(directoryEntries) !== JSON.stringify([...expectedFiles].sort())) {
      return false;
    }
    for (const [name, buffer] of files) {
      const filePath = join(ORT_PUBLIC_DIR, name);
      if (!existsSync(filePath)) return false;
      if (statSync(filePath).size !== buffer.byteLength) return false;
      if (sha256(readFileSync(filePath)) !== sha256(buffer)) return false;
    }
    return true;
  } catch {
    return false;
  }
}

function assertSafeOutputDir() {
  const base = join(ROOT, 'public', 'ai', 'ort');
  const resolved = resolve(ORT_PUBLIC_DIR);
  if (resolved !== join(base, ORT_VERSION) || !resolved.startsWith(`${base}${sep}`)) {
    throw new Error(`Refusing to clean unexpected ORT output directory: ${resolved}`);
  }
}

function formatBytes(bytes) {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MiB`;
  return `${(bytes / 1024).toFixed(1)} KiB`;
}

function printSummary(manifest, files) {
  const rows = [
    [ORT_MODULE_FILE, manifest.module.bytes, manifest.module.sha256],
    [ORT_LOADER_FILE, manifest.loader.bytes, manifest.loader.sha256],
    ...manifest.wasm.parts.map((part) => [part.file, part.bytes, part.sha256]),
  ];
  for (const [name, bytes, hash] of rows) {
    console.log(`  ${name}  ${formatBytes(bytes)}  sha256=${hash}`);
  }
  console.log(`  wasm full: ${formatBytes(manifest.wasm.bytes)}  sha256=${manifest.wasm.sha256}`);
  const largest = Math.max(...[...files.values()].map((buffer) => buffer.byteLength));
  console.log(`  largest generated file: ${formatBytes(largest)} (< 25 MiB limit)`);
}

export async function prepareOrtAssets({ force = false } = {}) {
  const { manifest, files } = planOrtAssets();
  if (!force && existingOutputMatches(manifest, files)) {
    console.log(
      `[ai-assets] ONNX Runtime Web ${ORT_VERSION} assets are up to date at public${ORT_PUBLIC_PATH}`,
    );
    printSummary(manifest, files);
    return { changed: false, manifest };
  }

  assertSafeOutputDir();
  rmSync(ORT_PUBLIC_DIR, { recursive: true, force: true });
  mkdirSync(ORT_PUBLIC_DIR, { recursive: true });

  for (const [name, buffer] of files) {
    if (buffer.byteLength >= MAX_ASSET_PART_BYTES) {
      throw new Error(`Refusing to write ${name}: file is not under 25 MiB.`);
    }
    writeFileSync(join(ORT_PUBLIC_DIR, name), buffer);
  }
  writeFileSync(join(ORT_PUBLIC_DIR, ORT_MANIFEST_FILE), `${JSON.stringify(manifest, null, 2)}\n`);

  // Sanity check the result before declaring success.
  const written = readdirSync(ORT_PUBLIC_DIR);
  const expected = [...files.keys(), ORT_MANIFEST_FILE].sort();
  if (JSON.stringify(written.sort()) !== JSON.stringify(expected)) {
    throw new Error(
      `Unexpected files written to ${relative(ROOT, ORT_PUBLIC_DIR)}: ${written.join(', ')}`,
    );
  }
  for (const name of written) {
    const size = statSync(join(ORT_PUBLIC_DIR, name)).size;
    if (size >= MAX_ASSET_PART_BYTES) {
      throw new Error(`Generated file ${name} is ${size} bytes, which is not under 25 MiB.`);
    }
  }

  console.log(
    `[ai-assets] Prepared ONNX Runtime Web ${ORT_VERSION} assets at public${ORT_PUBLIC_PATH}`,
  );
  printSummary(manifest, files);
  return { changed: true, manifest };
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;

if (isMain) {
  const force = process.argv.includes('--force');
  prepareOrtAssets({ force }).catch((error) => {
    console.error(`[ai-assets] Failed to prepare ONNX Runtime assets: ${error.message}`);
    process.exitCode = 1;
  });
}
