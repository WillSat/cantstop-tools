export const CACHE_PREFIX = 'cantstop-';
export const SHELL_CACHE_PREFIX = 'cantstop-shell-';
export const RUNTIME_CACHE_PREFIX = 'cantstop-runtime-';
export const AI_MODELS_CACHE_PREFIX = 'cantstop-ai-models-';

/** Dispatched on `window` after the offline cache is cleared. */
export const PWA_CACHE_CLEARED_EVENT = 'cantstop:cache-cleared';

export type PwaCacheKind = 'shell' | 'runtime' | 'ai-models' | 'other';

export function cacheKind(name: string): PwaCacheKind {
  if (name.startsWith(SHELL_CACHE_PREFIX)) return 'shell';
  if (name.startsWith(RUNTIME_CACHE_PREFIX)) return 'runtime';
  if (name.startsWith(AI_MODELS_CACHE_PREFIX)) return 'ai-models';
  return 'other';
}

export interface PwaCacheLike {
  match(request: string): Promise<Response | undefined>;
  keys(): Promise<readonly { url: string }[]>;
}

export interface PwaCacheStorageLike {
  keys(): Promise<readonly string[]>;
  open(name: string): Promise<PwaCacheLike>;
}

const FALLBACK_ORIGIN = 'http://localhost';

/**
 * True only when Cache Storage actually holds a usable app shell: a
 * `cantstop-shell-*` cache containing index.html and at least one hashed
 * asset. Service worker control alone is not enough — clearing the cache while
 * offline leaves the worker controlling a page with no offline shell.
 */
export async function hasOfflineShell(
  storage?: PwaCacheStorageLike,
  origin?: string,
): Promise<boolean> {
  const store =
    storage ??
    (typeof caches === 'undefined' ? undefined : (caches as unknown as PwaCacheStorageLike));
  if (!store) return false;

  const base = origin ?? (typeof location === 'undefined' ? FALLBACK_ORIGIN : location.origin);

  try {
    const names = (await store.keys()).filter((name) => name.startsWith(SHELL_CACHE_PREFIX));
    for (const name of names) {
      let cache: PwaCacheLike;
      try {
        cache = await store.open(name);
      } catch {
        continue;
      }

      const hasIndex = Boolean((await cache.match('/index.html')) || (await cache.match('/')));
      if (!hasIndex) continue;

      let requests: readonly { url: string }[];
      try {
        requests = await cache.keys();
      } catch {
        continue;
      }

      const hasAsset = requests.some((request) => {
        try {
          return new URL(request.url, base).pathname.startsWith('/assets/');
        } catch {
          return false;
        }
      });
      if (hasAsset) return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function formatBytes(bytes: number): string {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toFixed(value >= 10 || unit === 0 ? 0 : 1)} ${units[unit]}`;
}
