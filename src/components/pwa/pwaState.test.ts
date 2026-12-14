// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  AI_MODELS_CACHE_PREFIX,
  CACHE_PREFIX,
  PWA_CACHE_CLEARED_EVENT,
  RUNTIME_CACHE_PREFIX,
  SHELL_CACHE_PREFIX,
  cacheKind,
  formatBytes,
  hasOfflineShell,
  type PwaCacheLike,
  type PwaCacheStorageLike,
} from './pwaState';

const ORIGIN = 'https://cantstop.win';

class MemoryCache implements PwaCacheLike {
  readonly entries = new Map<string, string>();

  constructor(initial: Record<string, string> = {}) {
    for (const [key, value] of Object.entries(initial)) {
      this.entries.set(new URL(key, ORIGIN).href, value);
    }
  }

  async match(request: string): Promise<Response | undefined> {
    const value = this.entries.get(new URL(request, ORIGIN).href);
    return value === undefined ? undefined : new Response(value);
  }

  async keys(): Promise<readonly { url: string }[]> {
    return [...this.entries.keys()].map((url) => ({ url }));
  }
}

class MemoryStorage implements PwaCacheStorageLike {
  readonly caches = new Map<string, MemoryCache>();

  constructor(initial: Record<string, Record<string, string>> = {}) {
    for (const [name, entries] of Object.entries(initial)) {
      this.caches.set(name, new MemoryCache(entries));
    }
  }

  async keys(): Promise<readonly string[]> {
    return [...this.caches.keys()];
  }

  async open(name: string): Promise<PwaCacheLike> {
    const cache = this.caches.get(name);
    if (!cache) throw new Error(`Cache does not exist: ${name}`);
    return cache;
  }
}

describe('PWA cache contract', () => {
  it('pins the event name and cache prefixes used across modules', () => {
    expect(PWA_CACHE_CLEARED_EVENT).toBe('cantstop:cache-cleared');
    expect(CACHE_PREFIX).toBe('cantstop-');
    expect(SHELL_CACHE_PREFIX).toBe('cantstop-shell-');
    expect(RUNTIME_CACHE_PREFIX).toBe('cantstop-runtime-');
    expect(AI_MODELS_CACHE_PREFIX).toBe('cantstop-ai-models-');
  });

  it('classifies shell, runtime and every AI model cache version', () => {
    expect(cacheKind('cantstop-shell-abc123')).toBe('shell');
    expect(cacheKind('cantstop-runtime-v1')).toBe('runtime');
    expect(cacheKind('cantstop-ai-models-v1')).toBe('ai-models');
    expect(cacheKind('cantstop-ai-models-v2')).toBe('ai-models');
    expect(cacheKind('cantstop-something-else')).toBe('other');
    expect(cacheKind('third-party')).toBe('other');
  });

  it('formats cache sizes consistently', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1024)).toBe('1.0 KB');
    expect(formatBytes(10 * 1024)).toBe('10 KB');
    expect(formatBytes(1536 * 1024)).toBe('1.5 MB');
    expect(formatBytes(2 * 1024 * 1024 * 1024)).toBe('2.0 GB');
  });
});

describe('hasOfflineShell', () => {
  it('returns false when Cache Storage is unavailable or empty', async () => {
    expect(await hasOfflineShell(undefined, ORIGIN)).toBe(false);
    expect(await hasOfflineShell(new MemoryStorage(), ORIGIN)).toBe(false);
  });

  it('requires index.html and at least one hashed asset in a shell cache', async () => {
    const complete = new MemoryStorage({
      'cantstop-shell-1': {
        '/index.html': '<!doctype html>',
        '/assets/index-abc.js': 'js',
      },
    });
    expect(await hasOfflineShell(complete, ORIGIN)).toBe(true);

    const indexOnly = new MemoryStorage({
      'cantstop-shell-1': { '/index.html': '<!doctype html>' },
    });
    expect(await hasOfflineShell(indexOnly, ORIGIN)).toBe(false);

    const assetOnly = new MemoryStorage({
      'cantstop-shell-1': { '/assets/index-abc.js': 'js' },
    });
    expect(await hasOfflineShell(assetOnly, ORIGIN)).toBe(false);
  });

  it('accepts "/" as the cached document and ignores non-shell caches', async () => {
    const storage = new MemoryStorage({
      'cantstop-runtime-v1': { '/index.html': 'runtime copy' },
      'cantstop-ai-models-v2': { '/assets/not-a-shell.js': 'model' },
      'cantstop-shell-2': { '/': '<!doctype html>', '/assets/index-abc.js': 'js' },
    });
    expect(await hasOfflineShell(storage, ORIGIN)).toBe(true);

    const onlyRuntime = new MemoryStorage({
      'cantstop-runtime-v1': { '/index.html': '<!doctype html>', '/assets/app.js': 'js' },
    });
    expect(await hasOfflineShell(onlyRuntime, ORIGIN)).toBe(false);
  });

  it('does not count AI runtime chunks as shell assets', async () => {
    const storage = new MemoryStorage({
      'cantstop-shell-1': {
        '/index.html': '<!doctype html>',
        '/ai/ort/1.31.1/ort-wasm.wasm': 'wasm',
      },
    });
    expect(await hasOfflineShell(storage, ORIGIN)).toBe(false);
  });

  it('finds a complete shell even when an older shell cache is incomplete', async () => {
    const storage = new MemoryStorage({
      'cantstop-shell-old': { '/index.html': 'old' },
      'cantstop-shell-new': {
        '/index.html': '<!doctype html>',
        '/assets/index-new.js': 'js',
      },
    });
    expect(await hasOfflineShell(storage, ORIGIN)).toBe(true);
  });

  it('returns false instead of throwing when Cache Storage fails', async () => {
    const failingKeys: PwaCacheStorageLike = {
      keys: async () => {
        throw new Error('blocked');
      },
      open: async () => new MemoryCache(),
    };
    expect(await hasOfflineShell(failingKeys, ORIGIN)).toBe(false);

    const failingOpen: PwaCacheStorageLike = {
      keys: async () => ['cantstop-shell-1'],
      open: async () => {
        throw new Error('gone');
      },
    };
    expect(await hasOfflineShell(failingOpen, ORIGIN)).toBe(false);
  });
});
