import { t } from '../i18n';
import { LEGACY_MODEL_CACHE_NAMES, MODEL_CACHE_NAME, type SuperResolutionModel } from './models';
import { assetUrl, concatChunks, toArrayBuffer, type ModelAssetPart } from './assets';
import { sha256Hex } from './hash';

export interface ModelDownloadProgress {
  /** Aggregate bytes across all verified parts. */
  loaded: number;
  total: number;
  cached: boolean;
  partsDone: number;
  partsTotal: number;
}

export interface LoadModelOptions {
  signal?: AbortSignal;
  onProgress?: (progress: ModelDownloadProgress) => void;
  /** Base backoff for transient retries; tests pass a tiny value. */
  retryDelayMs?: number;
}

/** Attempts per part for transient network / 429 / 5xx failures. */
export const MODEL_RETRY_ATTEMPTS = 3;
export const MODEL_RETRY_DELAY_MS = 400;
const RETRYABLE_STATUS = new Set([408, 425, 429, 500, 502, 503, 504]);
const MAX_PROGRESS_INTERVAL_MS = 100;

type DownloadErrorKind = 'network' | 'http' | 'integrity';

class ModelDownloadError extends Error {
  readonly kind: DownloadErrorKind;
  readonly retryable: boolean;
  readonly retryAfterMs: number;

  constructor(message: string, kind: DownloadErrorKind, retryable: boolean, retryAfterMs = 0) {
    super(message);
    this.name = 'ModelDownloadError';
    this.kind = kind;
    this.retryable = retryable;
    this.retryAfterMs = retryAfterMs;
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error ?? '');
}

function abortError(): Error {
  if (typeof DOMException !== 'undefined') {
    return new DOMException('The operation was aborted.', 'AbortError');
  }
  const error = new Error('The operation was aborted.');
  error.name = 'AbortError';
  return error;
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError';
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw abortError();
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(abortError());
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(abortError());
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function parseRetryAfter(response: Response): number {
  const header = response.headers.get('retry-after');
  if (!header) return 0;
  const seconds = Number(header);
  if (Number.isFinite(seconds)) return Math.min(10_000, Math.max(0, seconds * 1000));
  const date = Date.parse(header);
  if (Number.isFinite(date)) return Math.min(10_000, Math.max(0, date - Date.now()));
  return 0;
}

function getExistingModelCache(): Promise<Cache | null> {
  if (typeof caches === 'undefined') return Promise.resolve(null);
  return (async () => {
    try {
      if (!(await caches.has(MODEL_CACHE_NAME))) return null;
      return await caches.open(MODEL_CACHE_NAME);
    } catch {
      return null;
    }
  })();
}

async function ensureModelCache(): Promise<Cache | null> {
  if (typeof caches === 'undefined') return null;
  try {
    return await caches.open(MODEL_CACHE_NAME);
  } catch {
    return null;
  }
}

/** Remove the legacy v1 full-model cache (stored under remote Hugging Face URLs). */
export async function cleanupLegacyModelCaches(): Promise<void> {
  if (typeof caches === 'undefined') return;
  try {
    const legacy = new Set<string>(LEGACY_MODEL_CACHE_NAMES);
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => legacy.has(key)).map((key) => caches.delete(key)));
  } catch {
    // Cache Storage can be unavailable (private modes / tests).
  }
}

async function deleteModelCacheEntries(
  cache: Cache | null,
  model: SuperResolutionModel,
): Promise<void> {
  if (!cache) return;
  await Promise.all(
    model.parts.map(async (part) => {
      try {
        await cache.delete(assetUrl(part.path));
      } catch {
        // Ignore: deleting a corrupt entry is best-effort.
      }
    }),
  );
}

function cacheKey(part: ModelAssetPart): string {
  return assetUrl(part.path);
}

async function readCachedModel(
  model: SuperResolutionModel,
  cache: Cache | null,
  options: { onProgress?: LoadModelOptions['onProgress']; report?: boolean } = {},
): Promise<ArrayBuffer | null> {
  if (!cache) return null;
  const parts: Uint8Array[] = [];
  let loaded = 0;
  const report = (partsDone: number) => {
    if (!options.report) return;
    options.onProgress?.({
      loaded,
      total: model.bytes,
      cached: true,
      partsDone,
      partsTotal: model.parts.length,
    });
  };
  try {
    for (let index = 0; index < model.parts.length; index += 1) {
      const part = model.parts[index];
      const response = await cache.match(cacheKey(part));
      if (!response) {
        // Incomplete cache entry: clean up so a partial download is never reused.
        await deleteModelCacheEntries(cache, model);
        return null;
      }
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (bytes.byteLength !== part.bytes || (await sha256Hex(bytes)) !== part.sha256) {
        await deleteModelCacheEntries(cache, model);
        return null;
      }
      parts.push(bytes);
      loaded += bytes.byteLength;
      report(index + 1);
    }
    const assembled = concatChunks(parts, model.bytes);
    if ((await sha256Hex(assembled)) !== model.sha256) {
      await deleteModelCacheEntries(cache, model);
      return null;
    }
    return toArrayBuffer(assembled);
  } catch {
    await deleteModelCacheEntries(cache, model);
    return null;
  }
}

/**
 * True only when every part is present in Cache Storage and passes both its
 * chunk digest and the full-model digest. Corrupt entries are deleted.
 */
export async function isModelCached(model: SuperResolutionModel): Promise<boolean> {
  await cleanupLegacyModelCaches();
  try {
    const cache = await getExistingModelCache();
    if (!cache) return false;
    return (await readCachedModel(model, cache)) !== null;
  } catch {
    return false;
  }
}

async function readPartBody(
  response: Response,
  onLoaded: (loaded: number) => void,
): Promise<Uint8Array> {
  const reader = response.body?.getReader();
  if (!reader) {
    const bytes = new Uint8Array(await response.arrayBuffer());
    onLoaded(bytes.byteLength);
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
      if (now - lastReport > MAX_PROGRESS_INTERVAL_MS) {
        lastReport = now;
        onLoaded(loaded);
      }
    }
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // Ignore: the stream may already be closed after an error.
    }
  }
  onLoaded(loaded);
  return concatChunks(chunks, loaded);
}

function userFacingDownloadError(error: ModelDownloadError | null): Error {
  if (!error) {
    return new Error(
      t(
        'Could not download the AI model. Check your connection and try again.',
        'AI 模型下载失败，请检查网络后重试。',
      ),
    );
  }
  if (error.kind === 'http') {
    const match = /HTTP (\d{3})/.exec(error.message);
    const status = match ? Number(match[1]) : 0;
    return new Error(
      t(
        `Could not download the AI model (HTTP ${status}). Try again later.`,
        `AI 模型下载失败（HTTP ${status}），请稍后重试。`,
      ),
    );
  }
  if (error.kind === 'integrity') {
    return new Error(
      t(
        'The AI model download failed integrity verification. Please try again.',
        'AI 模型下载完整性校验失败，请重试。',
      ),
    );
  }
  return new Error(
    t(
      'Could not download the AI model. Check your connection and try again.',
      'AI 模型下载失败，请检查网络后重试。',
    ),
  );
}

async function downloadPart(
  fetchImpl: typeof fetch,
  model: SuperResolutionModel,
  part: ModelAssetPart,
  partIndex: number,
  completedBytes: number,
  options: {
    signal?: AbortSignal;
    onProgress?: LoadModelOptions['onProgress'];
    retryDelayMs: number;
  },
): Promise<Uint8Array> {
  const url = cacheKey(part);
  const reportAggregate = (partLoaded: number, partsDone: number) => {
    options.onProgress?.({
      loaded: Math.min(model.bytes, completedBytes + partLoaded),
      total: model.bytes,
      cached: false,
      partsDone,
      partsTotal: model.parts.length,
    });
  };

  let lastError: ModelDownloadError | null = null;
  for (let attempt = 1; attempt <= MODEL_RETRY_ATTEMPTS; attempt += 1) {
    throwIfAborted(options.signal);
    try {
      // Reset this part's progress at the start of every attempt.
      reportAggregate(0, partIndex);
      let response: Response;
      try {
        response = await fetchImpl(url, {
          mode: 'cors',
          credentials: 'omit',
          cache: 'no-store',
          signal: options.signal,
        });
      } catch (error) {
        if (isAbortError(error) || options.signal?.aborted) throw abortError();
        throw new ModelDownloadError(`Network error: ${errorMessage(error)}`, 'network', true);
      }
      if (!response.ok || response.type === 'opaque') {
        const status = response.status;
        throw new ModelDownloadError(
          `HTTP ${status}`,
          'http',
          RETRYABLE_STATUS.has(status),
          parseRetryAfter(response),
        );
      }
      const bytes = await readPartBody(response, (partLoaded) => {
        reportAggregate(partLoaded, partIndex);
      });
      if (bytes.byteLength !== part.bytes) {
        throw new ModelDownloadError(
          `Received ${bytes.byteLength} bytes, expected ${part.bytes}`,
          'integrity',
          true,
        );
      }
      if ((await sha256Hex(bytes)) !== part.sha256) {
        throw new ModelDownloadError('Chunk SHA-256 mismatch', 'integrity', true);
      }
      reportAggregate(bytes.byteLength, partIndex + 1);
      return bytes;
    } catch (error) {
      if (isAbortError(error) || options.signal?.aborted) {
        throw isAbortError(error) ? error : abortError();
      }
      const downloadError =
        error instanceof ModelDownloadError
          ? error
          : new ModelDownloadError(errorMessage(error), 'network', true);
      lastError = downloadError;
      if (!downloadError.retryable || attempt === MODEL_RETRY_ATTEMPTS) break;
      const delayMs =
        downloadError.retryAfterMs > 0
          ? downloadError.retryAfterMs
          : options.retryDelayMs * attempt;
      await sleep(delayMs, options.signal);
    }
  }
  throw userFacingDownloadError(lastError);
}

/**
 * Load a model from Cache Storage, or download + verify + cache its parts.
 *
 * Every part is SHA-256 checked against the committed model manifest before it
 * is accepted or written to `cantstop-ai-models-v2`; the reassembled model is
 * checked again against the pinned full digest. Corrupt cache entries are
 * deleted and rejected.
 */
export async function loadModelBuffer(
  model: SuperResolutionModel,
  options: LoadModelOptions = {},
): Promise<ArrayBuffer> {
  throwIfAborted(options.signal);
  await cleanupLegacyModelCaches();

  let cache: Cache | null = await getExistingModelCache();
  const cached = await readCachedModel(model, cache, {
    onProgress: options.onProgress,
    report: true,
  });
  if (cached) return cached;
  throwIfAborted(options.signal);

  if (typeof fetch !== 'function') {
    throw new Error(
      t(
        'This browser cannot download the AI model. Try a recent Chrome or Edge.',
        '当前浏览器无法下载 AI 模型，请使用较新的 Chrome 或 Edge。',
      ),
    );
  }
  const fetchImpl = fetch.bind(globalThis);
  const retryDelayMs = options.retryDelayMs ?? MODEL_RETRY_DELAY_MS;
  const parts: Uint8Array[] = [];
  let completedBytes = 0;
  let cacheUsable = typeof caches !== 'undefined';

  try {
    for (let index = 0; index < model.parts.length; index += 1) {
      const part = model.parts[index];
      const bytes = await downloadPart(fetchImpl, model, part, index, completedBytes, {
        signal: options.signal,
        onProgress: options.onProgress,
        retryDelayMs,
      });
      parts.push(bytes);
      completedBytes += bytes.byteLength;

      if (cacheUsable) {
        if (!cache) cache = await ensureModelCache();
        if (!cache) {
          cacheUsable = false;
        } else {
          try {
            await cache.put(
              cacheKey(part),
              new Response(toArrayBuffer(bytes) as unknown as BodyInit, {
                headers: {
                  'Content-Type': 'application/octet-stream',
                  'Content-Length': String(bytes.byteLength),
                },
              }),
            );
          } catch {
            // Storage can be full or unavailable; do not leave a partial cache behind.
            cacheUsable = false;
          }
        }
      }
    }
  } catch (error) {
    // Never leave partially written model chunks behind after a failure/abort.
    await deleteModelCacheEntries(cache ?? (await getExistingModelCache()), model);
    throw error;
  }

  const assembled = concatChunks(parts, model.bytes);
  const digest = await sha256Hex(assembled);
  if (digest !== model.sha256) {
    await deleteModelCacheEntries(cache ?? (await getExistingModelCache()), model);
    throw new Error(
      t(
        'The AI model failed integrity verification. Please try again.',
        'AI 模型完整性校验失败，请重试。',
      ),
    );
  }
  if (!cacheUsable) {
    await deleteModelCacheEntries(cache ?? (await getExistingModelCache()), model);
  }

  options.onProgress?.({
    loaded: model.bytes,
    total: model.bytes,
    cached: false,
    partsDone: model.parts.length,
    partsTotal: model.parts.length,
  });
  return toArrayBuffer(assembled);
}
