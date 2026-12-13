import { t } from '../i18n';
import { MODEL_CACHE_NAME, type SuperResolutionModel } from './models';

export interface ModelDownloadProgress {
  loaded: number;
  total: number;
  cached: boolean;
}

interface LoadModelOptions {
  signal?: AbortSignal;
  onProgress?: (progress: ModelDownloadProgress) => void;
}

function modelCache(): Promise<Cache | null> {
  if (typeof caches === 'undefined') return Promise.resolve(null);
  return caches.open(MODEL_CACHE_NAME).catch(() => null);
}

export async function isModelCached(model: SuperResolutionModel): Promise<boolean> {
  if (typeof caches === 'undefined') return false;
  try {
    if (!(await caches.has(MODEL_CACHE_NAME))) return false;
    const cache = await caches.open(MODEL_CACHE_NAME);
    return Boolean(await cache.match(model.url));
  } catch {
    return false;
  }
}

function concatenate(chunks: Uint8Array[], total: number): Uint8Array {
  if (chunks.length === 1) return chunks[0];
  const output = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    output.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return output;
}

async function cachedBuffer(
  cache: Cache | null,
  model: SuperResolutionModel,
  onProgress: LoadModelOptions['onProgress'],
): Promise<ArrayBuffer | null> {
  if (!cache) return null;
  try {
    const response = await cache.match(model.url);
    if (!response) return null;
    const buffer = await response.arrayBuffer();
    if (buffer.byteLength < model.bytes * 0.98) {
      await cache.delete(model.url);
      return null;
    }
    onProgress?.({ loaded: buffer.byteLength, total: buffer.byteLength, cached: true });
    return buffer;
  } catch {
    return null;
  }
}

/**
 * Load a model from Cache Storage, or download it once and cache it.
 * The fixed revision URL in the model spec is the cache key, so a weight
 * update always gets a fresh download.
 */
export async function loadModelBuffer(
  model: SuperResolutionModel,
  options: LoadModelOptions = {},
): Promise<ArrayBuffer> {
  const cache = await modelCache();
  const cached = await cachedBuffer(cache, model, options.onProgress);
  if (cached) return cached;

  let response: Response;
  try {
    response = await fetch(model.url, {
      mode: 'cors',
      credentials: 'omit',
      signal: options.signal,
      cache: 'no-store',
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new Error(
      t(
        'Could not download the AI model. Check your connection and try again.',
        'AI 模型下载失败，请检查网络后重试。',
      ),
    );
  }

  if (!response.ok || response.type === 'opaque') {
    throw new Error(
      t(
        `Could not download the AI model (HTTP ${response.status}). Try again later.`,
        `AI 模型下载失败（HTTP ${response.status}），请稍后重试。`,
      ),
    );
  }

  const total = Number(response.headers.get('content-length')) || model.bytes;
  let buffer: Uint8Array;

  if (response.body) {
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let loaded = 0;
    let lastReport = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value) continue;
        chunks.push(value);
        loaded += value.byteLength;
        const now = performance.now();
        if (now - lastReport > 120 || loaded >= total) {
          lastReport = now;
          options.onProgress?.({ loaded, total: Math.max(total, loaded), cached: false });
        }
      }
    } finally {
      reader.releaseLock();
    }
    buffer = concatenate(chunks, loaded);
  } else {
    const raw = new Uint8Array(await response.arrayBuffer());
    buffer = raw;
    options.onProgress?.({ loaded: raw.byteLength, total: raw.byteLength, cached: false });
  }

  if (buffer.byteLength < model.bytes * 0.98) {
    throw new Error(
      t(
        'The AI model download was incomplete. Please try again.',
        'AI 模型下载不完整，请重试。',
      ),
    );
  }

  if (cache) {
    try {
      await cache.put(
        model.url,
        new Response(buffer as unknown as BodyInit, {
          headers: {
            'Content-Type': 'application/octet-stream',
            'Content-Length': String(buffer.byteLength),
          },
        }),
      );
    } catch {
      // Storage can be full or unavailable; the in-memory model still works.
    }
  }

  if (buffer.byteOffset === 0 && buffer.byteLength === buffer.buffer.byteLength) {
    return buffer.buffer as ArrayBuffer;
  }
  return buffer.buffer.slice(
    buffer.byteOffset,
    buffer.byteOffset + buffer.byteLength,
  ) as ArrayBuffer;
}
