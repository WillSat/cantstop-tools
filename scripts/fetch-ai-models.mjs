#!/usr/bin/env node
/**
 * Fetch, verify and split the Real-ESRGAN ONNX models into committed assets.
 *
 * Originals are downloaded from the hf-mirror.com mirror of the revisioned
 * Hugging Face repositories, verified against the expected full-file SHA-256,
 * and then split into chunks so every committed file is < 25 MiB.
 *
 * Outputs (committed source of truth):
 *   public/ai/models/<repo>/<revision>/<file>[.part-NNN]
 *   public/ai/models/manifest.json
 *   src/lib/superres/modelAssets.json  (same manifest, imported by the app)
 *
 * Usage:
 *   node scripts/fetch-ai-models.mjs [--force] [--mirror <base-url>] [--keep-temp]
 *
 * The default mirror can also be overridden with AI_MODEL_MIRROR.
 * Hugging Face itself is kept as the canonical source URL in metadata.
 */
import { createHash } from 'node:crypto';
import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
  writeSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const MODEL_MANIFEST_VERSION = 1;
/** Chunk size used when a model file must be split (16 MiB, well under 25 MiB). */
export const MODEL_CHUNK_BYTES = 16 * 1024 * 1024;
export const MAX_MODEL_PART_BYTES = 25 * 1024 * 1024;
export const MODEL_PUBLIC_ROOT = '/ai/models';
export const DEFAULT_MIRROR = 'https://hf-mirror.com';

export const AI_MODEL_SOURCES = [
  {
    id: 'photo',
    repo: 'skillsafe-ai/realesrgan-x2plus',
    revision: '8166b63ed4baafea3c2867a01050c6af919527d7',
    file: 'model_fp16.onnx',
    bytes: 33771615,
    sha256: '382dc047b478d71200ff76e9fdb920953106a8ac63380ca7370aba357c44cc5f',
  },
  {
    id: 'anime',
    repo: 'skillsafe-ai/realesrgan-x4plus-anime-6b',
    revision: 'c001be50fae1c7a2bae8b2b4dec5e6fcbdbcca96',
    file: 'model_fp16.onnx',
    bytes: 9031567,
    sha256: '1777c7dffecdf356c234e3387d456a196ed9b72f9f14ed96bc097b9798b7ddbf',
  },
];

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const MODELS_PUBLIC_DIR = join(ROOT, 'public', 'ai', 'models');
export const MODELS_PUBLIC_MANIFEST = join(MODELS_PUBLIC_DIR, 'manifest.json');
export const MODEL_ASSETS_SOURCE = join(ROOT, 'src', 'lib', 'superres', 'modelAssets.json');

const RETRYABLE_STATUS = new Set([408, 425, 429, 500, 502, 503, 504]);
const MAX_ATTEMPTS = 3;

function sha256(buffer) {
  return createHash('sha256').update(buffer).digest('hex');
}

function formatBytes(bytes) {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MiB`;
  return `${(bytes / 1024).toFixed(1)} KiB`;
}

export function modelSourceUrl(source) {
  return `https://huggingface.co/${source.repo}/resolve/${source.revision}/${source.file}`;
}

export function modelMirrorUrl(source, mirrorBase = DEFAULT_MIRROR) {
  return `${mirrorBase.replace(/\/+$/, '')}/${source.repo}/resolve/${source.revision}/${source.file}`;
}

function modelDirectory(source) {
  return `${source.repo.split('/').pop()}/${source.revision}`;
}

function expectedPartNames(source) {
  const total =
    source.bytes > MAX_MODEL_PART_BYTES ? Math.ceil(source.bytes / MODEL_CHUNK_BYTES) : 1;
  if (total === 1) return [source.file];
  return Array.from(
    { length: total },
    (_, index) => `${source.file}.part-${String(index + 1).padStart(3, '0')}`,
  );
}

function sleep(ms) {
  return new Promise((resolvePromise) => setTimeout(resolvePromise, ms));
}

function retryAfterMs(response) {
  const header = response.headers.get('retry-after');
  if (!header) return 0;
  const seconds = Number(header);
  if (Number.isFinite(seconds)) return Math.min(30_000, Math.max(0, seconds * 1000));
  const date = Date.parse(header);
  if (Number.isFinite(date)) return Math.min(30_000, Math.max(0, date - Date.now()));
  return 0;
}

async function downloadAttempt(source, url, destination, attempt) {
  const label = `${source.id} (${source.file})`;
  console.log(`[ai-assets] Downloading ${label} from ${url} (attempt ${attempt}/${MAX_ATTEMPTS})`);
  const response = await fetch(url, {
    redirect: 'follow',
    headers: { 'User-Agent': 'cantstop-tools-ai-assets/1.0' },
    signal: AbortSignal.timeout(15 * 60 * 1000),
  });
  if (!response.ok || !response.body) {
    const error = new Error(
      `HTTP ${response.status}${response.statusText ? ` ${response.statusText}` : ''}`,
    );
    error.retryable = RETRYABLE_STATUS.has(response.status);
    error.retryAfter = retryAfterMs(response);
    throw error;
  }

  const contentLength = Number(response.headers.get('content-length')) || 0;
  if (contentLength && contentLength !== source.bytes) {
    const error = new Error(
      `unexpected Content-Length ${contentLength} (expected ${source.bytes})`,
    );
    error.retryable = true;
    throw error;
  }

  const reader = response.body.getReader();
  const fd = openSync(destination, 'w');
  let loaded = 0;
  let lastLog = Date.now();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value?.byteLength) continue;
      let offset = 0;
      while (offset < value.byteLength) {
        offset += writeSync(fd, value, offset, value.byteLength - offset);
      }
      loaded += value.byteLength;
      const now = Date.now();
      if (now - lastLog > 1500 || loaded === source.bytes) {
        lastLog = now;
        const ratio = Math.min(100, (loaded / source.bytes) * 100).toFixed(1);
        console.log(
          `[ai-assets]   ${label}: ${formatBytes(loaded)} / ${formatBytes(source.bytes)} (${ratio}%)`,
        );
      }
    }
  } finally {
    closeSync(fd);
    try {
      reader.releaseLock();
    } catch {
      // Ignore: the stream may already be closed after an error.
    }
  }

  if (loaded !== source.bytes) {
    const error = new Error(`incomplete download: got ${loaded} bytes, expected ${source.bytes}`);
    error.retryable = true;
    throw error;
  }
  return loaded;
}

async function downloadSource(source, mirrorBase, tempDir) {
  const destination = join(tempDir, `${source.id}.onnx`);
  const url = modelMirrorUrl(source, mirrorBase);
  let lastError = null;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    try {
      rmSync(destination, { force: true });
      await downloadAttempt(source, url, destination, attempt);
      const actualSha = sha256(readFileSync(destination));
      if (actualSha !== source.sha256) {
        const error = new Error(
          `SHA-256 mismatch after download: got ${actualSha}, expected ${source.sha256}`,
        );
        error.retryable = true;
        throw error;
      }
      console.log(
        `[ai-assets] Verified ${source.id}: ${formatBytes(source.bytes)} sha256=${actualSha}`,
      );
      return destination;
    } catch (error) {
      lastError = error;
      rmSync(destination, { force: true });
      const retryable = error?.retryable !== false;
      if (!retryable || attempt === MAX_ATTEMPTS) break;
      const delay = error?.retryAfter || attempt * 1500;
      console.warn(
        `[ai-assets] Download failed for ${source.id}: ${error.message}. Retrying in ${delay} ms…`,
      );
      await sleep(delay);
    }
  }
  throw new Error(
    `Failed to download ${source.repo}@${source.revision}/${source.file} from ${url}: ${
      lastError?.message ?? 'unknown error'
    }. You can retry, or set AI_MODEL_MIRROR to another Hugging Face mirror.`,
  );
}

function modelEntryFromDownloadedFile(source, tempPath) {
  const buffer = readFileSync(tempPath);
  if (buffer.byteLength !== source.bytes) {
    throw new Error(
      `${source.id}: downloaded ${buffer.byteLength} bytes, expected ${source.bytes}.`,
    );
  }
  const actualSha = sha256(buffer);
  if (actualSha !== source.sha256) {
    throw new Error(`${source.id}: SHA-256 mismatch (${actualSha} != ${source.sha256}).`);
  }

  const directory = modelDirectory(source);
  const outputDir = join(MODELS_PUBLIC_DIR, directory);
  mkdirSync(outputDir, { recursive: true });

  const split = buffer.byteLength > MAX_MODEL_PART_BYTES;
  const totalParts = split ? Math.ceil(buffer.byteLength / MODEL_CHUNK_BYTES) : 1;
  const parts = [];
  for (let index = 0; index < totalParts; index += 1) {
    const start = index * MODEL_CHUNK_BYTES;
    const end = Math.min(buffer.byteLength, start + MODEL_CHUNK_BYTES);
    const slice = buffer.subarray(start, end);
    const name =
      totalParts === 1 ? source.file : `${source.file}.part-${String(index + 1).padStart(3, '0')}`;
    if (slice.byteLength >= MAX_MODEL_PART_BYTES) {
      throw new Error(`Refusing to write ${name}: ${slice.byteLength} bytes is not under 25 MiB.`);
    }
    writeFileSync(join(outputDir, name), slice);
    parts.push({
      path: `${MODEL_PUBLIC_ROOT}/${directory}/${name}`,
      bytes: slice.byteLength,
      sha256: sha256(slice),
    });
    console.log(
      `[ai-assets]   wrote public${MODEL_PUBLIC_ROOT}/${directory}/${name} (${formatBytes(
        slice.byteLength,
      )})`,
    );
  }

  return {
    id: source.id,
    repo: source.repo,
    revision: source.revision,
    file: source.file,
    bytes: buffer.byteLength,
    sha256: actualSha,
    sourceUrl: modelSourceUrl(source),
    // Record the canonical mirror in committed metadata even if a custom
    // --mirror was used for the download.
    mirrorUrl: modelMirrorUrl(source),
    parts,
  };
}

function buildExpectedModelEntry(source) {
  const directory = modelDirectory(source);
  const partNames = expectedPartNames(source);
  const parts = [];
  let remaining = source.bytes;
  for (let index = 0; index < partNames.length; index += 1) {
    const partBytes = Math.min(MODEL_CHUNK_BYTES, remaining);
    remaining -= partBytes;
    parts.push({
      path: `${MODEL_PUBLIC_ROOT}/${directory}/${partNames[index]}`,
      bytes: partBytes,
    });
  }
  return {
    id: source.id,
    repo: source.repo,
    revision: source.revision,
    file: source.file,
    bytes: source.bytes,
    sha256: source.sha256,
    sourceUrl: modelSourceUrl(source),
    mirrorUrl: modelMirrorUrl(source),
    parts,
  };
}

/** Verify the existing committed slice matches sources and is internally intact. */
function existingModelsUpToDate() {
  if (!existsSync(MODELS_PUBLIC_MANIFEST) || !existsSync(MODEL_ASSETS_SOURCE)) return false;
  try {
    const publicManifest = JSON.parse(readFileSync(MODELS_PUBLIC_MANIFEST, 'utf8'));
    const sourceManifest = JSON.parse(readFileSync(MODEL_ASSETS_SOURCE, 'utf8'));
    if (JSON.stringify(publicManifest) !== JSON.stringify(sourceManifest)) return false;
    if (publicManifest.manifestVersion !== MODEL_MANIFEST_VERSION) return false;
    if (publicManifest.chunkBytes !== MODEL_CHUNK_BYTES) return false;
    if (publicManifest.maxPartBytes !== MAX_MODEL_PART_BYTES) return false;
    if (!Array.isArray(publicManifest.models)) return false;
    if (publicManifest.models.length !== AI_MODEL_SOURCES.length) return false;

    for (const source of AI_MODEL_SOURCES) {
      const expected = buildExpectedModelEntry(source);
      const entry = publicManifest.models.find((candidate) => candidate.id === source.id);
      if (!entry) return false;
      for (const key of [
        'id',
        'repo',
        'revision',
        'file',
        'bytes',
        'sha256',
        'sourceUrl',
        'mirrorUrl',
      ]) {
        if (entry[key] !== expected[key]) return false;
      }
      if (!Array.isArray(entry.parts) || entry.parts.length !== expected.parts.length) {
        return false;
      }
      const fullHash = createHash('sha256');
      let totalBytes = 0;
      for (let index = 0; index < expected.parts.length; index += 1) {
        const expectedPart = expected.parts[index];
        const actualPart = entry.parts[index];
        if (!actualPart || actualPart.path !== expectedPart.path) return false;
        if (actualPart.bytes !== expectedPart.bytes) return false;
        if (typeof actualPart.sha256 !== 'string' || actualPart.sha256.length !== 64) return false;
        const filePath = join(
          MODELS_PUBLIC_DIR,
          actualPart.path.replace(`${MODEL_PUBLIC_ROOT}/`, ''),
        );
        if (!existsSync(filePath)) return false;
        if (statSync(filePath).size !== actualPart.bytes) return false;
        const buffer = readFileSync(filePath);
        if (sha256(buffer) !== actualPart.sha256) return false;
        fullHash.update(buffer);
        totalBytes += buffer.byteLength;
      }
      if (totalBytes !== source.bytes) return false;
      if (fullHash.digest('hex') !== source.sha256) return false;
    }
    return true;
  } catch {
    return false;
  }
}

export async function fetchAiModels({
  force = false,
  mirror = DEFAULT_MIRROR,
  keepTemp = false,
} = {}) {
  const mirrorBase = (mirror || DEFAULT_MIRROR).replace(/\/+$/, '');
  if (!force && existingModelsUpToDate()) {
    console.log('[ai-assets] Model assets are up to date in public/ai/models');
    for (const source of AI_MODEL_SOURCES) {
      console.log(
        `  ${source.id}: ${formatBytes(source.bytes)} sha256=${source.sha256} (${expectedPartNames(source).join(', ')})`,
      );
    }
    return { changed: false };
  }

  const resolvedModelsDir = resolve(MODELS_PUBLIC_DIR);
  if (resolvedModelsDir !== join(ROOT, 'public', 'ai', 'models')) {
    throw new Error(`Refusing to clean unexpected models directory: ${resolvedModelsDir}`);
  }

  const tempDir = join(tmpdir(), `cantstop-ai-models-${process.pid}`);
  mkdirSync(tempDir, { recursive: true });
  try {
    const downloads = [];
    for (const source of AI_MODEL_SOURCES) {
      const tempPath = await downloadSource(source, mirrorBase, tempDir);
      downloads.push({ source, tempPath });
    }

    rmSync(MODELS_PUBLIC_DIR, { recursive: true, force: true });
    mkdirSync(MODELS_PUBLIC_DIR, { recursive: true });

    const models = downloads.map(({ source, tempPath }) =>
      modelEntryFromDownloadedFile(source, tempPath),
    );
    const manifest = {
      manifestVersion: MODEL_MANIFEST_VERSION,
      chunkBytes: MODEL_CHUNK_BYTES,
      maxPartBytes: MAX_MODEL_PART_BYTES,
      models,
    };
    const serialized = `${JSON.stringify(manifest, null, 2)}\n`;
    mkdirSync(dirname(MODEL_ASSETS_SOURCE), { recursive: true });
    writeFileSync(MODEL_ASSETS_SOURCE, serialized);
    writeFileSync(MODELS_PUBLIC_MANIFEST, serialized);

    console.log('[ai-assets] Wrote committed model chunks and manifests:');
    for (const model of models) {
      console.log(
        `  ${model.id}: ${formatBytes(model.bytes)} sha256=${model.sha256} (${model.parts.length} part${
          model.parts.length === 1 ? '' : 's'
        })`,
      );
    }
    console.log(`  manifest: public/ai/models/manifest.json + src/lib/superres/modelAssets.json`);
    return { changed: true, manifest };
  } finally {
    if (keepTemp) {
      console.log(`[ai-assets] Kept temporary downloads in ${tempDir}`);
    } else {
      rmSync(tempDir, { recursive: true, force: true });
    }
  }
}

function parseArgs(argv) {
  const options = {
    force: false,
    keepTemp: false,
    mirror: process.env.AI_MODEL_MIRROR || DEFAULT_MIRROR,
  };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--force') options.force = true;
    else if (arg === '--keep-temp') options.keepTemp = true;
    else if (arg === '--mirror') {
      const next = argv[index + 1];
      if (!next) throw new Error('--mirror requires a base URL');
      options.mirror = next;
      index += 1;
    } else if (arg === '--help' || arg === '-h') {
      console.log(
        'Usage: node scripts/fetch-ai-models.mjs [--force] [--mirror <base-url>] [--keep-temp]',
      );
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
    await fetchAiModels(options);
  } catch (error) {
    console.error(`[ai-assets] Failed to fetch AI models: ${error.message}`);
    process.exitCode = 1;
  }
}
