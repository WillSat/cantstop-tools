// @vitest-environment node
import { createHash } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { assetUrl, type ModelAssetPart } from './assets';
import { LEGACY_MODEL_CACHE_NAMES, MODEL_CACHE_NAME, type SuperResolutionModel } from './models';
import {
  MODEL_RETRY_ATTEMPTS,
  cleanupLegacyModelCaches,
  isModelCached,
  loadModelBuffer,
  type ModelDownloadProgress,
} from './modelStore';

function sha256(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

function toKey(request: RequestInfo | URL): string {
  if (typeof request === 'string') return request;
  if (request instanceof URL) return request.href;
  if (typeof Request !== 'undefined' && request instanceof Request) return request.url;
  return String(request);
}

class FakeCache {
  private entries = new Map<string, Uint8Array>();

  async match(request: RequestInfo | URL): Promise<Response | undefined> {
    const bytes = this.entries.get(toKey(request));
    if (!bytes) return undefined;
    return new Response(bytes as unknown as BodyInit, {
      status: 200,
      headers: { 'Content-Type': 'application/octet-stream' },
    });
  }

  async put(request: RequestInfo | URL, response: Response): Promise<void> {
    this.entries.set(toKey(request), new Uint8Array(await response.arrayBuffer()));
  }

  async delete(request: RequestInfo | URL): Promise<boolean> {
    return this.entries.delete(toKey(request));
  }

  async keys(): Promise<Request[]> {
    return [...this.entries.keys()].map((key) => new Request(key));
  }

  get size(): number {
    return this.entries.size;
  }

  setRaw(key: string, bytes: Uint8Array): void {
    this.entries.set(key, bytes);
  }

  keysList(): string[] {
    return [...this.entries.keys()];
  }
}

class FakeCacheStorage {
  private map = new Map<string, FakeCache>();

  async has(name: string): Promise<boolean> {
    return this.map.has(name);
  }

  async open(name: string): Promise<FakeCache> {
    let cache = this.map.get(name);
    if (!cache) {
      cache = new FakeCache();
      this.map.set(name, cache);
    }
    return cache;
  }

  async keys(): Promise<string[]> {
    return [...this.map.keys()];
  }

  async delete(name: string): Promise<boolean> {
    return this.map.delete(name);
  }

  get(name: string): FakeCache | undefined {
    return this.map.get(name);
  }
}

const FULL_BYTES = Uint8Array.from({ length: 300 }, (_, index) => (index * 17 + 3) % 256);

function makeModel(
  options: {
    full?: Uint8Array;
    partSizes?: number[];
    overrides?: Partial<SuperResolutionModel>;
  } = {},
): SuperResolutionModel {
  const full = options.full ?? FULL_BYTES;
  const partSizes = options.partSizes ?? [full.byteLength];
  const parts: ModelAssetPart[] = [];
  let offset = 0;
  partSizes.forEach((size, index) => {
    const slice = full.subarray(offset, offset + size);
    offset += size;
    const name =
      partSizes.length === 1
        ? 'model_fp16.onnx'
        : `model_fp16.onnx.part-${String(index + 1).padStart(3, '0')}`;
    parts.push({
      path: `/ai/models/test-repo/rev1/${name}`,
      bytes: size,
      sha256: sha256(slice),
    });
  });
  return {
    id: 'photo',
    label: ['Photo 2×', '照片 2×'],
    detail: ['Test model', '测试模型'],
    scale: 2,
    bytes: full.byteLength,
    sha256: sha256(full),
    repo: 'test-repo',
    revision: 'rev1',
    file: 'model_fp16.onnx',
    sourceUrl: 'https://huggingface.co/test/repo/resolve/rev1/model_fp16.onnx',
    mirrorUrl: 'https://hf-mirror.com/test/repo/resolve/rev1/model_fp16.onnx',
    parts,
    tile: 256,
    context: 24,
    ...options.overrides,
  };
}

function partBytes(full: Uint8Array, model: SuperResolutionModel, url: string): Uint8Array | null {
  const part = model.parts.find((candidate) => url.endsWith(candidate.path));
  if (!part) return null;
  let offset = 0;
  for (const candidate of model.parts) {
    if (candidate === part) return full.subarray(offset, offset + candidate.bytes);
    offset += candidate.bytes;
  }
  return null;
}

function responseFor(full: Uint8Array, model: SuperResolutionModel, url: string): Response | null {
  const bytes = partBytes(full, model, url);
  if (!bytes) return null;
  return new Response(bytes as unknown as BodyInit, {
    status: 200,
    headers: { 'Content-Type': 'application/octet-stream' },
  });
}

let storage: FakeCacheStorage;

beforeEach(() => {
  storage = new FakeCacheStorage();
  vi.stubGlobal('caches', storage);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('isModelCached', () => {
  it('returns false without creating a cache when nothing is stored', async () => {
    const model = makeModel();
    await expect(isModelCached(model)).resolves.toBe(false);
    expect(await storage.keys()).toEqual([]);
  });

  it('cleans up the legacy v1 cache', async () => {
    for (const name of LEGACY_MODEL_CACHE_NAMES) {
      const legacy = await storage.open(name);
      legacy.setRaw('https://huggingface.co/old/model.onnx', Uint8Array.from([1, 2, 3]));
    }
    await expect(isModelCached(makeModel())).resolves.toBe(false);
    for (const name of LEGACY_MODEL_CACHE_NAMES) {
      expect(await storage.has(name)).toBe(false);
    }
  });

  it('rejects and deletes a corrupt cached chunk', async () => {
    const model = makeModel({ partSizes: [100, 200] });
    const cache = await storage.open(MODEL_CACHE_NAME);
    for (let index = 0; index < model.parts.length; index += 1) {
      const part = model.parts[index];
      const bytes = partBytes(FULL_BYTES, model, part.path)!;
      const stored = new Uint8Array(bytes);
      if (index === 0) stored[0] ^= 0xff; // corrupt the first chunk
      cache.setRaw(assetUrl(part.path), stored);
    }

    await expect(isModelCached(model)).resolves.toBe(false);
    expect(cache.size).toBe(0);
  });

  it('rejects a cached model whose reassembled digest does not match', async () => {
    const good = makeModel({ partSizes: [100, 200] });
    const cache = await storage.open(MODEL_CACHE_NAME);
    for (const part of good.parts) {
      cache.setRaw(assetUrl(part.path), partBytes(FULL_BYTES, good, part.path)!);
    }
    // Every chunk is valid, but the pinned full digest is for different bytes.
    const differentFull = makeModel({
      full: FULL_BYTES,
      partSizes: [100, 200],
      overrides: { sha256: 'f'.repeat(64) },
    });
    await expect(isModelCached(differentFull)).resolves.toBe(false);
    expect(cache.size).toBe(0);
  });
});

describe('loadModelBuffer', () => {
  it('downloads all chunks, verifies digests, caches them and aggregates progress', async () => {
    const model = makeModel({ partSizes: [100, 200] });
    const calls: string[] = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      calls.push(url);
      const response = responseFor(FULL_BYTES, model, url);
      return response ?? new Response(null, { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);
    const progress: ModelDownloadProgress[] = [];

    const result = await loadModelBuffer(model, {
      onProgress: (event) => progress.push(event),
      retryDelayMs: 1,
    });

    expect(Array.from(new Uint8Array(result))).toEqual(Array.from(FULL_BYTES));
    expect(calls).toEqual(model.parts.map((part) => assetUrl(part.path)));
    const cache = storage.get(MODEL_CACHE_NAME)!;
    expect(cache.size).toBe(2);
    for (const part of model.parts) {
      expect(cache.keysList()).toContain(assetUrl(part.path));
    }

    // Aggregate progress moves across parts and ends at 100%.
    expect(progress.length).toBeGreaterThanOrEqual(3);
    expect(progress[0]).toMatchObject({
      loaded: 0,
      total: 300,
      cached: false,
      partsDone: 0,
      partsTotal: 2,
    });
    const maxLoaded = Math.max(...progress.map((event) => event.loaded));
    expect(maxLoaded).toBe(300);
    expect(progress[progress.length - 1]).toMatchObject({
      loaded: 300,
      total: 300,
      cached: false,
      partsDone: 2,
      partsTotal: 2,
    });
    for (let index = 1; index < progress.length; index += 1) {
      expect(progress[index].loaded).toBeGreaterThanOrEqual(progress[index - 1].loaded);
    }
    await expect(isModelCached(model)).resolves.toBe(true);
  });

  it('reads verified chunks from cache without fetching and cleans legacy v1', async () => {
    const model = makeModel({ partSizes: [100, 200] });
    const legacy = await storage.open('cantstop-ai-models-v1');
    legacy.setRaw('https://huggingface.co/old/model.onnx', Uint8Array.from([9, 9, 9]));
    const cache = await storage.open(MODEL_CACHE_NAME);
    for (const part of model.parts) {
      cache.setRaw(assetUrl(part.path), partBytes(FULL_BYTES, model, part.path)!);
    }
    const fetchMock = vi.fn(async () => new Response(null, { status: 500 }));
    vi.stubGlobal('fetch', fetchMock);
    const progress: ModelDownloadProgress[] = [];

    const result = await loadModelBuffer(model, { onProgress: (event) => progress.push(event) });

    expect(Array.from(new Uint8Array(result))).toEqual(Array.from(FULL_BYTES));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(await storage.has('cantstop-ai-models-v1')).toBe(false);
    expect(progress.length).toBeGreaterThan(0);
    expect(progress.every((event) => event.cached)).toBe(true);
    expect(progress[progress.length - 1]).toMatchObject({ loaded: 300, total: 300, partsDone: 2 });
  });

  it('deletes corrupt cache entries and downloads a verified replacement', async () => {
    const model = makeModel({ partSizes: [100, 200] });
    const cache = await storage.open(MODEL_CACHE_NAME);
    cache.setRaw(
      assetUrl(model.parts[0].path),
      Uint8Array.from({ length: 100 }, () => 7),
    );
    cache.setRaw(assetUrl(model.parts[1].path), partBytes(FULL_BYTES, model, model.parts[1].path)!);
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      return responseFor(FULL_BYTES, model, url) ?? new Response(null, { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await loadModelBuffer(model, { retryDelayMs: 1 });
    expect(Array.from(new Uint8Array(result))).toEqual(Array.from(FULL_BYTES));
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(cache.size).toBe(2);
    await expect(isModelCached(model)).resolves.toBe(true);
  });

  it('retries transient 429/5xx failures before succeeding', async () => {
    const model = makeModel({ partSizes: [100, 200] });
    const attempts = new Map<string, number>();
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      const count = (attempts.get(url) ?? 0) + 1;
      attempts.set(url, count);
      if (url.endsWith(model.parts[0].path) && count === 1) {
        return new Response(null, { status: 503, headers: { 'retry-after': '0' } });
      }
      if (url.endsWith(model.parts[1].path) && count <= 2) {
        return new Response(null, { status: 429 });
      }
      return responseFor(FULL_BYTES, model, url) ?? new Response(null, { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await loadModelBuffer(model, { retryDelayMs: 1 });
    expect(Array.from(new Uint8Array(result))).toEqual(Array.from(FULL_BYTES));
    expect(attempts.get(assetUrl(model.parts[0].path))).toBe(2);
    expect(attempts.get(assetUrl(model.parts[1].path))).toBe(3);
    expect(fetchMock).toHaveBeenCalledTimes(5);
  });

  it('does not retry non-transient HTTP errors', async () => {
    const model = makeModel();
    const fetchMock = vi.fn(async () => new Response(null, { status: 404 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(loadModelBuffer(model, { retryDelayMs: 1 })).rejects.toThrow(/HTTP 404/);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('retries a corrupt download and accepts a valid retry', async () => {
    const model = makeModel();
    let calls = 0;
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      calls += 1;
      const url = String(input);
      if (calls === 1) {
        const corrupt = new Uint8Array(FULL_BYTES);
        corrupt[10] ^= 0xff;
        return new Response(corrupt as unknown as BodyInit, { status: 200 });
      }
      return responseFor(FULL_BYTES, model, url)!;
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await loadModelBuffer(model, { retryDelayMs: 1 });
    expect(Array.from(new Uint8Array(result))).toEqual(Array.from(FULL_BYTES));
    expect(calls).toBe(2);
  });

  it('fails after retries when the downloaded chunk never verifies, leaving no cache', async () => {
    const model = makeModel();
    const fetchMock = vi.fn(async () => {
      const corrupt = new Uint8Array(FULL_BYTES);
      corrupt[0] ^= 0xff;
      return new Response(corrupt as unknown as BodyInit, { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(loadModelBuffer(model, { retryDelayMs: 1 })).rejects.toThrow(
      /integrity verification/i,
    );
    expect(fetchMock).toHaveBeenCalledTimes(MODEL_RETRY_ATTEMPTS);
    const cache = storage.get(MODEL_CACHE_NAME);
    expect(cache?.size ?? 0).toBe(0);
  });

  it('rejects a full-model digest mismatch and deletes the cached parts', async () => {
    const model = makeModel({ overrides: { sha256: '0'.repeat(64) } });
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      return responseFor(FULL_BYTES, model, url) ?? new Response(null, { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(loadModelBuffer(model, { retryDelayMs: 1 })).rejects.toThrow(
      /integrity verification/i,
    );
    const cache = storage.get(MODEL_CACHE_NAME);
    expect(cache?.size ?? 0).toBe(0);
  });

  it('cleans up partially cached chunks when cancelled mid-download', async () => {
    const model = makeModel({ partSizes: [100, 200] });
    const controller = new AbortController();
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith(model.parts[0].path)) {
        return responseFor(FULL_BYTES, model, url)!;
      }
      controller.abort();
      const error = new Error('The operation was aborted.');
      error.name = 'AbortError';
      throw error;
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      loadModelBuffer(model, { signal: controller.signal, retryDelayMs: 1 }),
    ).rejects.toMatchObject({ name: 'AbortError' });
    const cache = storage.get(MODEL_CACHE_NAME);
    expect(cache?.size ?? 0).toBe(0);
  });

  it('honours an already-aborted signal without fetching', async () => {
    const model = makeModel();
    const controller = new AbortController();
    controller.abort();
    const fetchMock = vi.fn(async () => new Response(null, { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(loadModelBuffer(model, { signal: controller.signal })).rejects.toMatchObject({
      name: 'AbortError',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('still returns the model when Cache Storage is unavailable', async () => {
    const model = makeModel({ partSizes: [100, 200] });
    vi.stubGlobal('caches', {
      has: async () => false,
      open: async () => {
        throw new Error('quota exceeded');
      },
      keys: async () => [],
      delete: async () => false,
    });
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      return responseFor(FULL_BYTES, model, url) ?? new Response(null, { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await loadModelBuffer(model, { retryDelayMs: 1 });
    expect(Array.from(new Uint8Array(result))).toEqual(Array.from(FULL_BYTES));
  });

  it('exposes cleanupLegacyModelCaches without touching v2', async () => {
    await storage.open(MODEL_CACHE_NAME);
    await storage.open('cantstop-ai-models-v1');
    await cleanupLegacyModelCaches();
    expect(await storage.has('cantstop-ai-models-v1')).toBe(false);
    expect(await storage.has(MODEL_CACHE_NAME)).toBe(true);
  });
});
