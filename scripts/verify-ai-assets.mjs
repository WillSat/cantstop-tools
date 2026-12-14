#!/usr/bin/env node
/**
 * Verify the self-hosted AI assets before a build.
 *
 * Checks:
 *   - public/ai/models: committed chunks exist, match src/lib/superres/modelAssets.json,
 *     every part is < 25 MiB, every part SHA-256 matches, the reassembled model
 *     SHA-256 matches the pinned source digest, and no stray files are present.
 *   - public/ai/ort/1.31.1: generated runtime assets exist, manifest matches the
 *     node_modules source (when available), wasm chunks reassemble to the pinned
 *     wasm digest, and every file is < 25 MiB.
 *   - Every file under public/ai is < 25 MiB.
 *
 * Usage: node scripts/verify-ai-assets.mjs [--models-only] [--ort-only]
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  MAX_ASSET_PART_BYTES,
  ORT_CHUNK_BYTES,
  ORT_LOADER_FILE,
  ORT_MANIFEST_FILE,
  ORT_MODULE_FILE,
  ORT_PACKAGE,
  ORT_PUBLIC_DIR,
  ORT_PUBLIC_PATH,
  ORT_VERSION,
  ORT_WASM_FILE,
} from './prepare-ort-assets.mjs';
import {
  AI_MODEL_SOURCES,
  MAX_MODEL_PART_BYTES,
  MODEL_CHUNK_BYTES,
  MODEL_MANIFEST_VERSION,
  MODEL_ASSETS_SOURCE,
  MODEL_PUBLIC_ROOT,
  MODELS_PUBLIC_DIR,
  MODELS_PUBLIC_MANIFEST,
  modelMirrorUrl,
  modelSourceUrl,
} from './fetch-ai-models.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC_DIR = join(ROOT, 'public');
const AI_PUBLIC_DIR = join(PUBLIC_DIR, 'ai');

function sha256(buffer) {
  return createHash('sha256').update(buffer).digest('hex');
}

function formatBytes(bytes) {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MiB`;
  return `${(bytes / 1024).toFixed(1)} KiB`;
}

function listFiles(directory, base = directory, out = []) {
  if (!existsSync(directory)) return out;
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const fullPath = join(directory, entry.name);
    if (entry.isDirectory()) listFiles(fullPath, base, out);
    else if (entry.isFile()) out.push(relative(base, fullPath).split(sep).join('/'));
  }
  return out.sort();
}

function publicFileForPublicPath(publicPath, issues) {
  if (typeof publicPath !== 'string' || !publicPath.startsWith(`${MODEL_PUBLIC_ROOT}/`)) {
    issues.push(`Invalid model asset path "${publicPath}" (expected under ${MODEL_PUBLIC_ROOT}/).`);
    return null;
  }
  const relativePath = publicPath.slice(1);
  const fullPath = resolve(PUBLIC_DIR, relativePath);
  const allowedRoot = resolve(PUBLIC_DIR, 'ai');
  if (!fullPath.startsWith(`${allowedRoot}${sep}`)) {
    issues.push(`Refusing model asset path outside public/ai: ${publicPath}`);
    return null;
  }
  return fullPath;
}

function checkModelManifestHeader(manifest, issues) {
  if (!manifest || typeof manifest !== 'object') {
    issues.push('Model manifest is not an object.');
    return;
  }
  if (manifest.manifestVersion !== MODEL_MANIFEST_VERSION) {
    issues.push(
      `Model manifest version ${manifest.manifestVersion} does not match expected ${MODEL_MANIFEST_VERSION}.`,
    );
  }
  if (manifest.chunkBytes !== MODEL_CHUNK_BYTES) {
    issues.push(`Model manifest chunkBytes ${manifest.chunkBytes} != ${MODEL_CHUNK_BYTES}.`);
  }
  if (manifest.maxPartBytes !== MAX_MODEL_PART_BYTES) {
    issues.push(`Model manifest maxPartBytes ${manifest.maxPartBytes} != ${MAX_MODEL_PART_BYTES}.`);
  }
}

function expectedModelParts(source) {
  const directory = `${source.repo.split('/').pop()}/${source.revision}`;
  const total =
    source.bytes > MAX_MODEL_PART_BYTES ? Math.ceil(source.bytes / MODEL_CHUNK_BYTES) : 1;
  const parts = [];
  let remaining = source.bytes;
  for (let index = 0; index < total; index += 1) {
    const bytes = Math.min(MODEL_CHUNK_BYTES, remaining);
    remaining -= bytes;
    const name =
      total === 1 ? source.file : `${source.file}.part-${String(index + 1).padStart(3, '0')}`;
    parts.push({ path: `${MODEL_PUBLIC_ROOT}/${directory}/${name}`, bytes });
  }
  return parts;
}

export function checkModelAssets() {
  const issues = [];
  const summary = [];
  if (!existsSync(MODEL_ASSETS_SOURCE)) {
    issues.push(
      `Missing ${relative(ROOT, MODEL_ASSETS_SOURCE)}. Run node scripts/fetch-ai-models.mjs.`,
    );
    return { issues, summary };
  }
  if (!existsSync(MODELS_PUBLIC_MANIFEST)) {
    issues.push(`Missing public/ai/models/manifest.json. Run node scripts/fetch-ai-models.mjs.`);
    return { issues, summary };
  }

  let manifest;
  let sourceManifest;
  try {
    manifest = JSON.parse(readFileSync(MODELS_PUBLIC_MANIFEST, 'utf8'));
    sourceManifest = JSON.parse(readFileSync(MODEL_ASSETS_SOURCE, 'utf8'));
  } catch (error) {
    issues.push(`Could not parse model manifests: ${error.message}`);
    return { issues, summary };
  }
  if (JSON.stringify(manifest) !== JSON.stringify(sourceManifest)) {
    issues.push(
      'public/ai/models/manifest.json and src/lib/superres/modelAssets.json are out of sync.',
    );
  }
  checkModelManifestHeader(manifest, issues);
  if (!Array.isArray(manifest.models)) {
    issues.push('Model manifest has no models array.');
    return { issues, summary };
  }

  const listedFiles = new Set(['manifest.json']);
  for (const source of AI_MODEL_SOURCES) {
    const entry = manifest.models.find((candidate) => candidate.id === source.id);
    if (!entry) {
      issues.push(`Model manifest is missing entry "${source.id}".`);
      continue;
    }
    if (entry.repo !== source.repo) issues.push(`${source.id}: repo mismatch.`);
    if (entry.revision !== source.revision) issues.push(`${source.id}: revision mismatch.`);
    if (entry.file !== source.file) issues.push(`${source.id}: file name mismatch.`);
    if (entry.bytes !== source.bytes) {
      issues.push(`${source.id}: declared bytes ${entry.bytes} != expected ${source.bytes}.`);
    }
    if (entry.sha256 !== source.sha256) {
      issues.push(`${source.id}: declared sha256 does not match pinned source digest.`);
    }
    if (entry.sourceUrl !== modelSourceUrl(source)) {
      issues.push(`${source.id}: sourceUrl does not match canonical Hugging Face URL.`);
    }
    if (entry.mirrorUrl !== modelMirrorUrl(source)) {
      issues.push(`${source.id}: mirrorUrl does not match the canonical mirror URL.`);
    }
    if (!Array.isArray(entry.parts) || entry.parts.length === 0) {
      issues.push(`${source.id}: no parts listed.`);
      continue;
    }
    const expectedParts = expectedModelParts(source);
    if (entry.parts.length !== expectedParts.length) {
      issues.push(
        `${source.id}: expected ${expectedParts.length} part(s), found ${entry.parts.length}. ` +
          '(Files over 25 MiB must be split into <25 MiB chunks.)',
      );
    }

    const fullHash = createHash('sha256');
    let totalBytes = 0;
    let modelOk = true;
    for (let index = 0; index < entry.parts.length; index += 1) {
      const part = entry.parts[index];
      const expectedPart = expectedParts[index];
      if (expectedPart && part.path !== expectedPart.path) {
        issues.push(
          `${source.id}: part ${index + 1} path "${part.path}" != expected "${expectedPart.path}".`,
        );
      }
      if (expectedPart && part.bytes !== expectedPart.bytes) {
        issues.push(
          `${source.id}: part ${index + 1} bytes ${part.bytes} != expected ${expectedPart.bytes}.`,
        );
      }
      if (typeof part.bytes !== 'number' || part.bytes <= 0) {
        issues.push(`${source.id}: part ${index + 1} has invalid size ${part.bytes}.`);
        modelOk = false;
        continue;
      }
      if (part.bytes >= MAX_MODEL_PART_BYTES) {
        issues.push(
          `${source.id}: part ${index + 1} (${part.path}) is ${part.bytes} bytes, not under 25 MiB.`,
        );
        modelOk = false;
      }
      if (typeof part.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(part.sha256)) {
        issues.push(`${source.id}: part ${index + 1} has no valid sha256.`);
        modelOk = false;
        continue;
      }
      const fullPath = publicFileForPublicPath(part.path, issues);
      if (!fullPath) {
        modelOk = false;
        continue;
      }
      listedFiles.add(relative(MODELS_PUBLIC_DIR, fullPath).split(sep).join('/'));
      if (!existsSync(fullPath)) {
        issues.push(`${source.id}: missing asset public${part.path}.`);
        modelOk = false;
        continue;
      }
      const stat = statSync(fullPath);
      if (!stat.isFile()) {
        issues.push(`${source.id}: public${part.path} is not a regular file.`);
        modelOk = false;
        continue;
      }
      if (stat.size !== part.bytes) {
        issues.push(
          `${source.id}: public${part.path} is ${stat.size} bytes, manifest says ${part.bytes}.`,
        );
        modelOk = false;
        continue;
      }
      const buffer = readFileSync(fullPath);
      const actualPartSha = sha256(buffer);
      if (actualPartSha !== part.sha256) {
        issues.push(
          `${source.id}: public${part.path} SHA-256 mismatch (${actualPartSha} != ${part.sha256}).`,
        );
        modelOk = false;
      }
      fullHash.update(buffer);
      totalBytes += buffer.byteLength;
      summary.push({
        kind: 'model',
        path: `public${part.path}`,
        bytes: buffer.byteLength,
        sha256: actualPartSha,
      });
    }

    if (totalBytes !== source.bytes) {
      issues.push(`${source.id}: assembled bytes ${totalBytes} != expected ${source.bytes}.`);
      modelOk = false;
    }
    if (fullHash.digest('hex') !== source.sha256) {
      issues.push(`${source.id}: assembled model SHA-256 does not match pinned digest.`);
      modelOk = false;
    }
    if (modelOk) {
      summary.push({
        kind: 'model-full',
        path: source.id,
        bytes: source.bytes,
        sha256: source.sha256,
      });
    }
  }

  // No stray files under public/ai/models (e.g. an unsplit 33 MB original).
  for (const relativePath of listFiles(MODELS_PUBLIC_DIR)) {
    const fullPath = join(MODELS_PUBLIC_DIR, relativePath);
    const size = statSync(fullPath).size;
    if (size >= MAX_MODEL_PART_BYTES) {
      issues.push(
        `public/ai/models/${relativePath} is ${formatBytes(size)}; every model file must be < 25 MiB.`,
      );
    }
    if (!listedFiles.has(relativePath)) {
      issues.push(
        `Unexpected file in public/ai/models: ${relativePath}. Remove it or regenerate with fetch-ai-models.mjs.`,
      );
    }
  }

  return { issues, summary };
}

export function checkOrtAssets() {
  const issues = [];
  const warnings = [];
  const summary = [];
  const manifestPath = join(ORT_PUBLIC_DIR, ORT_MANIFEST_FILE);
  if (!existsSync(manifestPath)) {
    issues.push(
      `Missing public${ORT_PUBLIC_PATH}${ORT_MANIFEST_FILE}. Run node scripts/prepare-ort-assets.mjs.`,
    );
    return { issues, warnings, summary };
  }

  let manifest;
  try {
    manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  } catch (error) {
    issues.push(`Could not parse ORT manifest: ${error.message}`);
    return { issues, warnings, summary };
  }

  if (manifest.runtime !== ORT_PACKAGE)
    issues.push(`ORT manifest runtime ${manifest.runtime} != ${ORT_PACKAGE}.`);
  if (manifest.version !== ORT_VERSION) {
    issues.push(`ORT manifest version ${manifest.version} != ${ORT_VERSION}.`);
  }
  if (manifest.chunkBytes !== ORT_CHUNK_BYTES) {
    issues.push(`ORT manifest chunkBytes ${manifest.chunkBytes} != ${ORT_CHUNK_BYTES}.`);
  }
  if (manifest.maxPartBytes !== MAX_ASSET_PART_BYTES) {
    issues.push(`ORT manifest maxPartBytes ${manifest.maxPartBytes} != ${MAX_ASSET_PART_BYTES}.`);
  }

  const listedFiles = new Set([ORT_MANIFEST_FILE]);
  const verifySingle = (key, expectedFile) => {
    const entry = manifest[key];
    if (!entry || typeof entry !== 'object') {
      issues.push(`ORT manifest is missing "${key}".`);
      return null;
    }
    const expectedPath = `${ORT_PUBLIC_PATH}${expectedFile}`;
    if (entry.path !== expectedPath) {
      issues.push(`ORT ${key} path "${entry.path}" != expected "${expectedPath}".`);
    }
    const fullPath = join(ORT_PUBLIC_DIR, expectedFile);
    listedFiles.add(expectedFile);
    if (!existsSync(fullPath)) {
      issues.push(`Missing ORT asset public${expectedPath}.`);
      return null;
    }
    const buffer = readFileSync(fullPath);
    if (buffer.byteLength !== entry.bytes) {
      issues.push(
        `ORT ${key} (${expectedFile}) is ${buffer.byteLength} bytes, manifest says ${entry.bytes}.`,
      );
    }
    const actualSha = sha256(buffer);
    if (actualSha !== entry.sha256) {
      issues.push(
        `ORT ${key} (${expectedFile}) SHA-256 mismatch (${actualSha} != ${entry.sha256}).`,
      );
    }
    if (buffer.byteLength >= MAX_ASSET_PART_BYTES) {
      issues.push(`ORT ${key} (${expectedFile}) is not under 25 MiB.`);
    }
    summary.push({
      kind: 'ort',
      path: `public${expectedPath}`,
      bytes: buffer.byteLength,
      sha256: actualSha,
    });
    return { entry, buffer, actualSha, fullPath };
  };

  const moduleAsset = verifySingle('module', ORT_MODULE_FILE);
  const loaderAsset = verifySingle('loader', ORT_LOADER_FILE);

  const wasm = manifest.wasm;
  if (!wasm || typeof wasm !== 'object' || !Array.isArray(wasm.parts)) {
    issues.push('ORT manifest is missing wasm parts.');
  } else {
    if (wasm.file !== ORT_WASM_FILE)
      issues.push(`ORT wasm file name ${wasm.file} != ${ORT_WASM_FILE}.`);
    const fullHash = createHash('sha256');
    let totalBytes = 0;
    for (let index = 0; index < wasm.parts.length; index += 1) {
      const part = wasm.parts[index];
      const expectedName =
        wasm.parts.length === 1
          ? ORT_WASM_FILE
          : `${ORT_WASM_FILE}.part-${String(index + 1).padStart(4, '0')}`;
      const expectedPath = `${ORT_PUBLIC_PATH}${expectedName}`;
      if (part.path !== expectedPath) {
        issues.push(
          `ORT wasm part ${index + 1} path "${part.path}" != expected "${expectedPath}".`,
        );
      }
      if (typeof part.bytes !== 'number' || part.bytes <= 0) {
        issues.push(`ORT wasm part ${index + 1} has invalid size ${part.bytes}.`);
        continue;
      }
      if (part.bytes >= MAX_ASSET_PART_BYTES) {
        issues.push(
          `ORT wasm part ${index + 1} (${part.path}) is ${part.bytes} bytes, not under 25 MiB.`,
        );
      }
      if (
        wasm.parts.length > 1 &&
        index < wasm.parts.length - 1 &&
        part.bytes !== ORT_CHUNK_BYTES
      ) {
        issues.push(
          `ORT wasm part ${index + 1} is ${part.bytes} bytes; non-final chunks should be ${ORT_CHUNK_BYTES}.`,
        );
      }
      if (
        wasm.parts.length > 1 &&
        index === wasm.parts.length - 1 &&
        part.bytes > ORT_CHUNK_BYTES
      ) {
        issues.push(`ORT wasm final part is ${part.bytes} bytes, larger than chunk size.`);
      }
      const fullPath = join(ORT_PUBLIC_DIR, expectedName);
      listedFiles.add(expectedName);
      if (!existsSync(fullPath)) {
        issues.push(`Missing ORT wasm part public${expectedPath}.`);
        continue;
      }
      const buffer = readFileSync(fullPath);
      if (buffer.byteLength !== part.bytes) {
        issues.push(
          `ORT wasm part ${expectedName} is ${buffer.byteLength} bytes, manifest says ${part.bytes}.`,
        );
      }
      const actualPartSha = sha256(buffer);
      if (actualPartSha !== part.sha256) {
        issues.push(
          `ORT wasm part ${expectedName} SHA-256 mismatch (${actualPartSha} != ${part.sha256}).`,
        );
      }
      fullHash.update(buffer);
      totalBytes += buffer.byteLength;
      summary.push({
        kind: 'ort',
        path: `public${expectedPath}`,
        bytes: buffer.byteLength,
        sha256: actualPartSha,
      });
    }
    if (totalBytes !== wasm.bytes) {
      issues.push(`ORT wasm assembled bytes ${totalBytes} != manifest ${wasm.bytes}.`);
    }
    if (fullHash.digest('hex') !== wasm.sha256) {
      issues.push('ORT wasm assembled SHA-256 does not match manifest.');
    }
    summary.push({
      kind: 'ort-wasm-full',
      path: 'public' + ORT_PUBLIC_PATH + ORT_WASM_FILE,
      bytes: wasm.bytes,
      sha256: wasm.sha256,
    });
  }

  // Compare against node_modules source when available (prebuild always has it).
  const packageJsonPath = join(ROOT, 'node_modules', ORT_PACKAGE, 'package.json');
  if (existsSync(packageJsonPath)) {
    try {
      const packageJson = JSON.parse(readFileSync(packageJsonPath, 'utf8'));
      if (packageJson.version !== ORT_VERSION) {
        issues.push(
          `node_modules/${ORT_PACKAGE} is ${packageJson.version}, expected ${ORT_VERSION}.`,
        );
      } else {
        const sourceDir = join(ROOT, 'node_modules', ORT_PACKAGE, 'dist');
        const sourceModule = readFileSync(join(sourceDir, ORT_MODULE_FILE));
        const sourceLoader = readFileSync(join(sourceDir, ORT_LOADER_FILE));
        const sourceWasm = readFileSync(join(sourceDir, ORT_WASM_FILE));
        if (moduleAsset && sha256(sourceModule) !== moduleAsset.actualSha) {
          issues.push(
            `ORT module does not match node_modules/${ORT_PACKAGE}/dist/${ORT_MODULE_FILE}. Re-run prepare-ort-assets.mjs.`,
          );
        }
        if (loaderAsset && sha256(sourceLoader) !== loaderAsset.actualSha) {
          issues.push(
            `ORT loader does not match node_modules/${ORT_PACKAGE}/dist/${ORT_LOADER_FILE}. Re-run prepare-ort-assets.mjs.`,
          );
        }
        if (manifest.wasm && sha256(sourceWasm) !== manifest.wasm.sha256) {
          issues.push(
            `ORT wasm does not match node_modules/${ORT_PACKAGE}/dist/${ORT_WASM_FILE}. Re-run prepare-ort-assets.mjs.`,
          );
        }
      }
    } catch (error) {
      issues.push(`Could not compare ORT assets with node_modules source: ${error.message}`);
    }
  } else {
    warnings.push(
      `node_modules/${ORT_PACKAGE} is not installed; skipped source comparison for ORT assets.`,
    );
  }

  for (const relativePath of listFiles(ORT_PUBLIC_DIR)) {
    const fullPath = join(ORT_PUBLIC_DIR, relativePath);
    const size = statSync(fullPath).size;
    if (size >= MAX_ASSET_PART_BYTES) {
      issues.push(
        `public${ORT_PUBLIC_PATH}${relativePath} is ${formatBytes(size)}; every ORT file must be < 25 MiB.`,
      );
    }
    if (!listedFiles.has(relativePath)) {
      issues.push(`Unexpected file in public${ORT_PUBLIC_PATH}: ${relativePath}.`);
    }
  }

  return { issues, warnings, summary };
}

export function checkAllAiFiles() {
  const issues = [];
  const files = listFiles(AI_PUBLIC_DIR);
  for (const relativePath of files) {
    // The models/ and ort/ subtrees are checked in detail above.
    if (relativePath.startsWith('models/') || relativePath.startsWith('ort/')) continue;
    const fullPath = join(AI_PUBLIC_DIR, relativePath);
    const size = statSync(fullPath).size;
    if (size >= MAX_ASSET_PART_BYTES) {
      issues.push(
        `public/ai/${relativePath} is ${formatBytes(size)}; every AI asset must be < 25 MiB.`,
      );
    }
  }
  return { issues };
}

export function verifyAiAssets({ models = true, ort = true } = {}) {
  const issues = [];
  const warnings = [];
  const summary = [];
  if (models) {
    const result = checkModelAssets();
    issues.push(...result.issues);
    summary.push(...result.summary);
  }
  if (ort) {
    const result = checkOrtAssets();
    issues.push(...result.issues);
    warnings.push(...result.warnings);
    summary.push(...result.summary);
  }
  const all = checkAllAiFiles();
  issues.push(...all.issues);
  return { ok: issues.length === 0, issues, warnings, summary };
}

function parseArgs(argv) {
  const options = { models: true, ort: true };
  for (const arg of argv) {
    if (arg === '--models-only') options.ort = false;
    else if (arg === '--ort-only') options.models = false;
    else if (arg === '--help' || arg === '-h') {
      console.log('Usage: node scripts/verify-ai-assets.mjs [--models-only] [--ort-only]');
      process.exit(0);
    } else {
      throw new Error(`Unknown option: ${arg}`);
    }
  }
  return options;
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;

if (isMain) {
  try {
    const options = parseArgs(process.argv.slice(2));
    const result = verifyAiAssets(options);
    for (const warning of result.warnings) {
      console.warn(`[ai-assets] Warning: ${warning}`);
    }
    if (!result.ok) {
      console.error('[ai-assets] Verification failed:');
      for (const issue of result.issues) {
        console.error(`  - ${issue}`);
      }
      process.exitCode = 1;
    } else {
      console.log('[ai-assets] Verified self-hosted AI assets:');
      for (const item of result.summary) {
        console.log(
          `  ${item.kind === 'model-full' ? 'model' : item.kind === 'ort-wasm-full' ? 'ort  ' : 'file '} ${item.path}  ${formatBytes(item.bytes)}  sha256=${item.sha256}`,
        );
      }
      console.log('[ai-assets] OK');
    }
  } catch (error) {
    console.error(`[ai-assets] Verification error: ${error.message}`);
    process.exitCode = 1;
  }
}
