import { ASSET_CHUNK_BYTES, MAX_ASSET_PART_BYTES, assetUrl, concatChunks } from './assets';
import { sha256Hex } from './hash';
import type { RuntimeProgress } from './protocol';

export const ORT_VERSION = '1.31.1';
export const ORT_RUNTIME_BASE_PATH = `/ai/ort/${ORT_VERSION}/`;
export const ORT_MANIFEST_PATH = `${ORT_RUNTIME_BASE_PATH}manifest.json`;
export const ORT_MODULE_FILE = 'ort.webgpu.bundle.min.mjs';
export const ORT_LOADER_FILE = 'ort-wasm-simd-threaded.asyncify.mjs';
export const ORT_WASM_FILE = 'ort-wasm-simd-threaded.asyncify.wasm';

export type OrtModule = typeof import('onnxruntime-web/webgpu');

export interface OrtFileAsset {
  path: string;
  bytes: number;
  sha256: string;
}

export interface OrtWasmPart {
  file?: string;
  path: string;
  bytes: number;
  sha256: string;
}

export interface OrtRuntimeManifest {
  runtime: string;
  version: string;
  chunkBytes: number;
  maxPartBytes: number;
  module: OrtFileAsset;
  loader: OrtFileAsset;
  wasm: {
    file: string;
    bytes: number;
    sha256: string;
    parts: OrtWasmPart[];
  };
}

export type OrtRuntimeErrorCode = 'manifest' | 'fetch' | 'verify' | 'import';

export class OrtRuntimeError extends Error {
  readonly code: OrtRuntimeErrorCode;

  constructor(code: OrtRuntimeErrorCode, message: string) {
    super(message);
    this.name = 'OrtRuntimeError';
    this.code = code;
  }
}

const SHA256_PATTERN = /^[0-9a-f]{64}$/;
const RETRYABLE_STATUS = new Set([408, 425, 429, 500, 502, 503, 504]);

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error ?? '');
}

function isInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value);
}

function isSameOriginAssetPath(path: unknown, expected?: string): path is string {
  if (typeof path !== 'string') return false;
  if (!path.startsWith(ORT_RUNTIME_BASE_PATH)) return false;
  if (path.split('/').includes('..')) return false;
  if (expected !== undefined && path !== expected) return false;
  return true;
}

function validateFileAsset(
  value: unknown,
  name: 'module' | 'loader',
  expectedFile: string,
  errors: string[],
): void {
  const expectedPath = `${ORT_RUNTIME_BASE_PATH}${expectedFile}`;
  if (!value || typeof value !== 'object') {
    errors.push(`missing "${name}" entry`);
    return;
  }
  const asset = value as Partial<OrtFileAsset>;
  if (!isSameOriginAssetPath(asset.path, expectedPath)) {
    errors.push(`${name}.path must be "${expectedPath}"`);
  }
  if (!isInteger(asset.bytes) || asset.bytes <= 0) {
    errors.push(`${name}.bytes must be a positive integer`);
  } else if (asset.bytes >= MAX_ASSET_PART_BYTES) {
    errors.push(`${name}.bytes must be under 25 MiB`);
  }
  if (!SHA256_PATTERN.test(asset.sha256 ?? '')) {
    errors.push(`${name}.sha256 must be a 64-character hex digest`);
  }
}

/** Validate the generated ORT manifest before downloading anything. */
export function parseOrtRuntimeManifest(raw: unknown): OrtRuntimeManifest {
  const errors: string[] = [];
  if (!raw || typeof raw !== 'object') {
    throw new OrtRuntimeError('manifest', 'The AI runtime manifest is missing or not an object.');
  }
  const manifest = raw as Partial<OrtRuntimeManifest>;
  if (manifest.runtime !== 'onnxruntime-web') {
    errors.push(`runtime must be "onnxruntime-web"`);
  }
  if (manifest.version !== ORT_VERSION) {
    errors.push(`version must be "${ORT_VERSION}"`);
  }
  if (!isInteger(manifest.chunkBytes) || manifest.chunkBytes <= 0) {
    errors.push('chunkBytes must be a positive integer');
  }
  if (manifest.maxPartBytes !== MAX_ASSET_PART_BYTES) {
    errors.push(`maxPartBytes must be ${MAX_ASSET_PART_BYTES}`);
  }
  validateFileAsset(manifest.module, 'module', ORT_MODULE_FILE, errors);
  validateFileAsset(manifest.loader, 'loader', ORT_LOADER_FILE, errors);

  const wasm = manifest.wasm;
  if (!wasm || typeof wasm !== 'object') {
    errors.push('missing "wasm" entry');
  } else {
    if (wasm.file !== ORT_WASM_FILE) errors.push(`wasm.file must be "${ORT_WASM_FILE}"`);
    if (!isInteger(wasm.bytes) || wasm.bytes <= 0) {
      errors.push('wasm.bytes must be a positive integer');
    }
    if (!SHA256_PATTERN.test(wasm.sha256 ?? '')) {
      errors.push('wasm.sha256 must be a 64-character hex digest');
    }
    if (!Array.isArray(wasm.parts) || wasm.parts.length === 0) {
      errors.push('wasm.parts must be a non-empty array');
    } else {
      let total = 0;
      const chunkBytes =
        isInteger(manifest.chunkBytes) && manifest.chunkBytes > 0
          ? manifest.chunkBytes
          : ASSET_CHUNK_BYTES;
      for (let index = 0; index < wasm.parts.length; index += 1) {
        const part = wasm.parts[index] as Partial<OrtWasmPart> | undefined;
        const label = `wasm.parts[${index}]`;
        if (!part || typeof part !== 'object') {
          errors.push(`${label} is not an object`);
          continue;
        }
        const expectedFile =
          wasm.parts.length === 1
            ? ORT_WASM_FILE
            : `${ORT_WASM_FILE}.part-${String(index + 1).padStart(4, '0')}`;
        const expectedPath = `${ORT_RUNTIME_BASE_PATH}${expectedFile}`;
        if (!isSameOriginAssetPath(part.path, expectedPath)) {
          errors.push(`${label}.path must be "${expectedPath}"`);
        }
        if (part.file !== undefined && part.file !== expectedFile) {
          errors.push(`${label}.file must be "${expectedFile}"`);
        }
        if (!isInteger(part.bytes) || part.bytes <= 0) {
          errors.push(`${label}.bytes must be a positive integer`);
        } else {
          if (part.bytes >= MAX_ASSET_PART_BYTES) {
            errors.push(`${label}.bytes must be under 25 MiB`);
          }
          if (wasm.parts.length > 1) {
            if (index < wasm.parts.length - 1 && part.bytes !== chunkBytes) {
              errors.push(`${label}.bytes must equal chunkBytes (${chunkBytes})`);
            }
            if (index === wasm.parts.length - 1 && part.bytes > chunkBytes) {
              errors.push(`${label}.bytes must not exceed chunkBytes (${chunkBytes})`);
            }
          }
          total += part.bytes;
        }
        if (!SHA256_PATTERN.test(part.sha256 ?? '')) {
          errors.push(`${label}.sha256 must be a 64-character hex digest`);
        }
      }
      if (isInteger(wasm.bytes) && total !== wasm.bytes) {
        errors.push(`wasm part sizes sum to ${total}, expected ${wasm.bytes}`);
      }
    }
  }

  if (errors.length > 0) {
    throw new OrtRuntimeError('manifest', `Invalid AI runtime manifest: ${errors.join('; ')}.`);
  }
  return manifest as OrtRuntimeManifest;
}

export interface LoadOrtRuntimeOptions {
  onProgress?: (progress: RuntimeProgress) => void;
  fetchImpl?: typeof fetch;
  /** Test hook; defaults to native dynamic import of the self-hosted bundle. */
  moduleImporter?: (url: string) => Promise<OrtModule>;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolvePromise) => setTimeout(resolvePromise, ms));
}

function isRetryable(error: unknown): boolean {
  if (!(error instanceof OrtRuntimeError)) return true;
  if (error.code === 'manifest' || error.code === 'import') return false;
  const status = /HTTP (\d{3})/.exec(error.message);
  if (status && !RETRYABLE_STATUS.has(Number(status[1]))) return false;
  return true;
}

async function fetchWithOneAttempt(
  fetchImpl: typeof fetch,
  url: string,
  label: string,
): Promise<Response> {
  let response: Response;
  try {
    response = await fetchImpl(url);
  } catch (error) {
    throw new OrtRuntimeError(
      'fetch',
      `${label} request failed for ${url}: ${errorMessage(error)}`,
    );
  }
  if (!response.ok) {
    throw new OrtRuntimeError(
      'fetch',
      `${label} request failed (HTTP ${response.status}) for ${url}`,
    );
  }
  return response;
}

async function readResponseBytes(
  response: Response,
  onProgress?: (loaded: number) => void,
): Promise<Uint8Array> {
  const reader = response.body?.getReader();
  if (!reader) {
    const bytes = new Uint8Array(await response.arrayBuffer());
    onProgress?.(bytes.byteLength);
    return bytes;
  }
  const chunks: Uint8Array[] = [];
  let loaded = 0;
  let lastReport = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value?.byteLength) continue;
      chunks.push(value);
      loaded += value.byteLength;
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (now - lastReport > 100) {
        lastReport = now;
        onProgress?.(loaded);
      }
    }
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // Ignore: the reader may already be closed after a stream error.
    }
  }
  onProgress?.(loaded);
  return concatChunks(chunks, loaded);
}

/**
 * Download one runtime asset, verify its size + SHA-256 and retry once on a
 * transient network/HTTP failure or a truncated/corrupt response.
 */
async function downloadVerifiedBytes(
  fetchImpl: typeof fetch,
  url: string,
  expected: { bytes: number; sha256: string },
  label: string,
  onProgress?: (loaded: number) => void,
): Promise<Uint8Array> {
  const attempts = 2;
  let lastError: unknown = null;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      onProgress?.(0);
      const response = await fetchWithOneAttempt(fetchImpl, url, label);
      const bytes = await readResponseBytes(response, onProgress);
      if (bytes.byteLength !== expected.bytes) {
        throw new OrtRuntimeError(
          'verify',
          `${label} is ${bytes.byteLength} bytes, expected ${expected.bytes} (${url})`,
        );
      }
      const digest = await sha256Hex(bytes);
      if (digest !== expected.sha256) {
        throw new OrtRuntimeError('verify', `${label} failed SHA-256 verification (${url})`);
      }
      return bytes;
    } catch (error) {
      lastError = error;
      if (!isRetryable(error) || attempt === attempts) break;
      await delay(300 * attempt);
    }
  }
  if (lastError instanceof OrtRuntimeError) throw lastError;
  throw new OrtRuntimeError('fetch', `${label} download failed for ${url}`);
}

/**
 * Prepare the self-hosted ONNX Runtime Web runtime inside the worker:
 *
 *   1. load + validate `/ai/ort/1.31.1/manifest.json`
 *   2. fetch + SHA-256 verify the bundle, WASM loader and every WASM chunk
 *   3. reassemble the WASM chunks and verify the full digest
 *   4. dynamic-import the same-origin bundle and configure `env.wasm.wasmBinary`
 *      + `env.wasm.wasmPaths` so ORT never contacts an external CDN.
 */
export async function loadOrtRuntime(options: LoadOrtRuntimeOptions = {}): Promise<OrtModule> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const onProgress = options.onProgress;
  const baseUrl = assetUrl(ORT_RUNTIME_BASE_PATH);
  const manifestUrl = assetUrl(ORT_MANIFEST_PATH);

  onProgress?.({ phase: 'manifest', loaded: 0, total: 0 });
  let manifestResponse: Response;
  try {
    manifestResponse = await fetchImpl(manifestUrl);
  } catch (error) {
    throw new OrtRuntimeError(
      'manifest',
      `Could not fetch the AI runtime manifest (${manifestUrl}): ${errorMessage(error)}`,
    );
  }
  if (!manifestResponse.ok) {
    throw new OrtRuntimeError(
      'manifest',
      `Could not fetch the AI runtime manifest (HTTP ${manifestResponse.status}) from ${manifestUrl}.`,
    );
  }
  let rawManifest: unknown;
  try {
    rawManifest = await manifestResponse.json();
  } catch (error) {
    throw new OrtRuntimeError(
      'manifest',
      `Could not parse the AI runtime manifest (${manifestUrl}): ${errorMessage(error)}`,
    );
  }
  const manifest = parseOrtRuntimeManifest(rawManifest);

  const totalBytes = manifest.module.bytes + manifest.loader.bytes + manifest.wasm.bytes;
  let loadedSoFar = 0;
  const reportAssets = (extra: number) =>
    onProgress?.({
      phase: 'assets',
      loaded: Math.min(totalBytes, loadedSoFar + extra),
      total: totalBytes,
    });

  reportAssets(0);

  const moduleUrl = assetUrl(manifest.module.path);
  const moduleBytes = await downloadVerifiedBytes(
    fetchImpl,
    moduleUrl,
    manifest.module,
    'AI runtime bundle',
    (loaded) => reportAssets(loaded),
  );
  loadedSoFar += moduleBytes.byteLength;
  reportAssets(0);

  const loaderUrl = assetUrl(manifest.loader.path);
  const loadedLoader = await downloadVerifiedBytes(
    fetchImpl,
    loaderUrl,
    manifest.loader,
    'AI runtime WASM loader',
    (loaded) => reportAssets(loaded),
  );
  loadedSoFar += loadedLoader.byteLength;
  reportAssets(0);

  const wasmParts: Uint8Array[] = [];
  for (const part of manifest.wasm.parts) {
    const partUrl = assetUrl(part.path);
    const bytes = await downloadVerifiedBytes(
      fetchImpl,
      partUrl,
      part,
      `AI runtime WASM chunk (${part.path.split('/').pop()})`,
      (loaded) => reportAssets(loaded),
    );
    wasmParts.push(bytes);
    loadedSoFar += bytes.byteLength;
    reportAssets(0);
  }

  onProgress?.({ phase: 'verify', loaded: totalBytes, total: totalBytes });
  const wasmBytes = concatChunks(wasmParts, manifest.wasm.bytes);
  const wasmDigest = await sha256Hex(wasmBytes);
  if (wasmDigest !== manifest.wasm.sha256) {
    throw new OrtRuntimeError(
      'verify',
      'Reassembled AI runtime WASM failed full SHA-256 verification.',
    );
  }

  onProgress?.({ phase: 'import', loaded: totalBytes, total: totalBytes });
  const importer =
    options.moduleImporter ??
    ((url: string) => import(/* @vite-ignore */ url) as Promise<OrtModule>);
  let ort: OrtModule;
  try {
    ort = await importer(moduleUrl);
  } catch (error) {
    throw new OrtRuntimeError(
      'import',
      `Could not import the self-hosted AI runtime bundle (${moduleUrl}): ${errorMessage(error)}`,
    );
  }
  if (!ort || !ort.env || !ort.InferenceSession) {
    throw new OrtRuntimeError(
      'import',
      'The self-hosted AI runtime bundle loaded but did not expose ONNX Runtime APIs.',
    );
  }

  // Same-origin absolute base so the bundle resolves its WASM loader locally;
  // wasmBinary supplies the reassembled, verified bytes so ORT never fetches
  // the (split) .wasm file itself.
  ort.env.wasm.wasmBinary = wasmBytes;
  ort.env.wasm.wasmPaths = baseUrl;
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.proxy = false;
  ort.env.logLevel = 'error';
  return ort;
}
