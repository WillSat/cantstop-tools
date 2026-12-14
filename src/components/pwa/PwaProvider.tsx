import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { CACHE_PREFIX, PWA_CACHE_CLEARED_EVENT, hasOfflineShell } from './pwaState';

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export interface PwaCacheGroup {
  name: string;
  entries: number;
  bytes: number;
}

export interface PwaCacheInfo {
  usage: number;
  quota: number;
  cacheCount: number;
  cacheBytes: number;
  groups: PwaCacheGroup[];
}

export interface PwaCacheClearResult {
  /** Cache deletion finished without errors. */
  ok: boolean;
  /** The current app shell was rebuilt from the network after clearing. */
  rebuilt: boolean;
  /** Number of `cantstop-*` caches removed. */
  cleared: number;
  /** True when the service worker handled the clear; false for the page fallback. */
  viaServiceWorker: boolean;
}

interface PwaContextValue {
  online: boolean;
  supported: boolean;
  controlled: boolean;
  /** Derived from the actual shell cache, not from service worker control alone. */
  offlineReady: boolean;
  updateReady: boolean;
  canInstall: boolean;
  checking: boolean;
  cacheInfo: PwaCacheInfo | null;
  install: () => Promise<void>;
  applyUpdate: () => void;
  dismissUpdate: () => void;
  checkForUpdate: () => Promise<void>;
  refreshCacheInfo: () => Promise<void>;
  clearCaches: () => Promise<PwaCacheClearResult>;
}

const SW_CLEAR_ACK_TIMEOUT = 1500;
const SW_CLEAR_TIMEOUT = 30_000;
const PwaContext = createContext<PwaContextValue | null>(null);

/** Cache Storage has no size metadata, so sum the decoded response bodies. */
async function measureCache(name: string): Promise<PwaCacheGroup> {
  const group: PwaCacheGroup = { name, entries: 0, bytes: 0 };
  try {
    const cache = await caches.open(name);
    const requests = await cache.keys();
    group.entries = requests.length;
    for (const request of requests) {
      const response = await cache.match(request);
      if (!response) continue;
      try {
        group.bytes += (await response.clone().blob()).size;
      } catch {
        // Ignore responses whose body cannot be read.
      }
    }
  } catch {
    // The cache can disappear while a new service worker activates.
  }
  return group;
}

interface ClearReplyData {
  type?: string;
  ok?: boolean;
  rebuilt?: boolean;
  cleared?: number;
}

/**
 * Ask the service worker to clear `cantstop-*` caches and rebuild the shell.
 *
 * Returns `null` when the worker does not acknowledge the protocol (for
 * example a worker from an older deployment); the caller then falls back to
 * clearing caches from the page.
 */
function requestServiceWorkerClear(worker: ServiceWorker): Promise<PwaCacheClearResult | null> {
  return new Promise((resolve) => {
    if (typeof MessageChannel === 'undefined') {
      resolve(null);
      return;
    }

    const channel = new MessageChannel();
    let settled = false;
    let ackTimer: number | undefined;
    let resultTimer: number | undefined;

    const finish = (result: PwaCacheClearResult | null) => {
      if (settled) return;
      settled = true;
      if (ackTimer !== undefined) window.clearTimeout(ackTimer);
      if (resultTimer !== undefined) window.clearTimeout(resultTimer);
      channel.port1.onmessage = null;
      channel.port1.close();
      resolve(result);
    };

    const finishWithResult = (data: ClearReplyData) => {
      finish({
        ok: Boolean(data.ok),
        rebuilt: Boolean(data.rebuilt),
        cleared: typeof data.cleared === 'number' ? data.cleared : 0,
        viaServiceWorker: true,
      });
    };

    channel.port1.onmessage = (event: MessageEvent) => {
      const data = event.data as ClearReplyData | null;
      if (!data || typeof data !== 'object') return;

      if (data.type === 'CLEAR_CACHES_ACK') {
        if (ackTimer !== undefined) {
          window.clearTimeout(ackTimer);
          ackTimer = undefined;
        }
        if (resultTimer === undefined) {
          resultTimer = window.setTimeout(
            () => finish({ ok: false, rebuilt: false, cleared: 0, viaServiceWorker: true }),
            SW_CLEAR_TIMEOUT,
          );
        }
        return;
      }

      if (data.type === 'CLEAR_CACHES_RESULT') {
        finishWithResult(data);
      }
    };

    ackTimer = window.setTimeout(() => finish(null), SW_CLEAR_ACK_TIMEOUT);
    try {
      worker.postMessage({ type: 'CLEAR_CACHES' }, [channel.port2]);
    } catch {
      finish(null);
    }
  });
}

async function clearCachesFromPage(): Promise<PwaCacheClearResult> {
  if (typeof caches === 'undefined') {
    return { ok: false, rebuilt: false, cleared: 0, viaServiceWorker: false };
  }
  try {
    const keys = (await caches.keys()).filter((key) => key.startsWith(CACHE_PREFIX));
    const results = await Promise.allSettled(keys.map((key) => caches.delete(key)));
    const cleared = results.filter(
      (result) => result.status === 'fulfilled' && result.value,
    ).length;
    const ok = results.every((result) => result.status === 'fulfilled');
    return { ok, rebuilt: false, cleared, viaServiceWorker: false };
  } catch {
    return { ok: false, rebuilt: false, cleared: 0, viaServiceWorker: false };
  }
}

function findActiveWorker(registration: ServiceWorkerRegistration | null): ServiceWorker | null {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return null;
  return navigator.serviceWorker.controller ?? registration?.active ?? null;
}

export function PwaProvider({ children }: { children: ReactNode }) {
  const [online, setOnline] = useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine,
  );
  const [supported, setSupported] = useState(false);
  const [controlled, setControlled] = useState(false);
  const [offlineReady, setOfflineReady] = useState(false);
  const [updateReady, setUpdateReady] = useState(false);
  const [canInstall, setCanInstall] = useState(false);
  const [checking, setChecking] = useState(false);
  const [cacheInfo, setCacheInfo] = useState<PwaCacheInfo | null>(null);

  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const installPromptRef = useRef<InstallPromptEvent | null>(null);
  const reloadingRef = useRef(false);
  const warmedRef = useRef(false);
  const updateFallbackTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    const onBeforeInstall = (event: Event) => {
      event.preventDefault();
      installPromptRef.current = event as InstallPromptEvent;
      setCanInstall(true);
    };
    const onInstalled = () => {
      installPromptRef.current = null;
      setCanInstall(false);
    };

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  // The shell cache can outlive or disappear independently of the service
  // worker, so derive offline readiness from Cache Storage itself.
  useEffect(() => {
    let cancelled = false;
    void hasOfflineShell().then((ready) => {
      if (!cancelled) setOfflineReady(ready);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (updateFallbackTimerRef.current !== null) {
        window.clearTimeout(updateFallbackTimerRef.current);
        updateFallbackTimerRef.current = null;
      }
    };
  }, []);

  const refreshOfflineReady = useCallback(async () => {
    const ready = await hasOfflineShell();
    setOfflineReady(ready);
    return ready;
  }, []);

  const warmLoadedAssets = useCallback(() => {
    if (warmedRef.current) return false;
    const controller = findActiveWorker(registrationRef.current);
    if (!controller) return false;

    const origin = window.location.origin;
    const urls = performance
      .getEntriesByType('resource')
      .map((entry) => entry.name)
      .filter((name) => name.startsWith(`${origin}/assets/`));
    if (urls.length === 0) return false;

    warmedRef.current = true;
    controller.postMessage({ type: 'CACHE_URLS', urls });
    return true;
  }, []);

  useEffect(() => {
    if (!('serviceWorker' in navigator) || !import.meta.env.PROD) return;

    setSupported(true);
    let cancelled = false;
    const cleanups: Array<() => void> = [];

    const onControllerChange = () => {
      setControlled(true);
      if (reloadingRef.current) {
        reloadingRef.current = false;
        if (updateFallbackTimerRef.current !== null) {
          window.clearTimeout(updateFallbackTimerRef.current);
          updateFallbackTimerRef.current = null;
        }
        window.location.reload();
        return;
      }
      void refreshOfflineReady();
      warmLoadedAssets();
    };

    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);
    cleanups.push(() =>
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange),
    );

    const register = async () => {
      try {
        const registration = await navigator.serviceWorker.register('/sw.js', {
          scope: '/',
          updateViaCache: 'none',
        });
        if (cancelled) return;
        registrationRef.current = registration;

        if (navigator.serviceWorker.controller) {
          setControlled(true);
          void refreshOfflineReady();
          warmLoadedAssets();
        }

        if (registration.waiting && navigator.serviceWorker.controller) {
          setUpdateReady(true);
        }

        const watchedWorkers = new WeakSet<ServiceWorker>();
        const watchInstalling = (worker: ServiceWorker | null) => {
          if (!worker || watchedWorkers.has(worker)) return;
          watchedWorkers.add(worker);
          const onStateChange = () => {
            if (cancelled) return;
            if (worker.state === 'installed' && navigator.serviceWorker.controller) {
              setUpdateReady(true);
            }
          };
          worker.addEventListener('statechange', onStateChange);
          cleanups.push(() => worker.removeEventListener('statechange', onStateChange));
          onStateChange();
        };

        const onUpdateFound = () => {
          watchInstalling(registration.installing);
        };
        registration.addEventListener('updatefound', onUpdateFound);
        cleanups.push(() => registration.removeEventListener('updatefound', onUpdateFound));
        if (registration.installing) watchInstalling(registration.installing);

        // Check once per page load. The updatefound listener handles the rest.
        void registration.update().catch(() => undefined);
      } catch (error) {
        console.warn('[pwa] registration failed', error);
      }
    };

    const onLoad = () => {
      void register();
    };

    if (document.readyState === 'complete') {
      onLoad();
    } else {
      window.addEventListener('load', onLoad, { once: true });
    }

    return () => {
      cancelled = true;
      window.removeEventListener('load', onLoad);
      for (const cleanup of cleanups) cleanup();
      cleanups.length = 0;
    };
  }, [refreshOfflineReady, warmLoadedAssets]);

  const install = useCallback(async () => {
    const prompt = installPromptRef.current;
    if (!prompt) return;
    try {
      await prompt.prompt();
      await prompt.userChoice;
    } catch {
      // The prompt can be dismissed or rejected by the browser.
    } finally {
      installPromptRef.current = null;
      setCanInstall(false);
    }
  }, []);

  const applyUpdate = useCallback(() => {
    const waiting = registrationRef.current?.waiting;
    if (!waiting) {
      window.location.reload();
      return;
    }

    reloadingRef.current = true;
    waiting.postMessage({ type: 'SKIP_WAITING' });

    if (updateFallbackTimerRef.current !== null) {
      window.clearTimeout(updateFallbackTimerRef.current);
    }
    // Fallback for browsers that do not fire controllerchange promptly.
    updateFallbackTimerRef.current = window.setTimeout(() => {
      updateFallbackTimerRef.current = null;
      if (reloadingRef.current) {
        reloadingRef.current = false;
        window.location.reload();
      }
    }, 4000);
  }, []);

  const dismissUpdate = useCallback(() => setUpdateReady(false), []);

  const checkForUpdate = useCallback(async () => {
    setChecking(true);
    try {
      const registration = registrationRef.current;
      if (registration) {
        await registration.update();
        if (registration.waiting && navigator.serviceWorker.controller) {
          setUpdateReady(true);
        }
      }
    } catch {
      // Treat update checks as best-effort.
    } finally {
      setChecking(false);
    }
  }, []);

  const refreshCacheInfo = useCallback(async () => {
    if (typeof caches === 'undefined') {
      setCacheInfo(null);
      setOfflineReady(false);
      return;
    }
    try {
      const keys = (await caches.keys()).filter((key) => key.startsWith(CACHE_PREFIX));
      const [estimate, groups, ready] = await Promise.all([
        navigator.storage?.estimate
          ? navigator.storage.estimate().catch(() => null)
          : Promise.resolve(null),
        Promise.all(keys.map(measureCache)),
        hasOfflineShell(),
      ]);
      setOfflineReady(ready);
      setCacheInfo({
        usage: estimate?.usage ?? 0,
        quota: estimate?.quota ?? 0,
        cacheCount: keys.length,
        cacheBytes: groups.reduce((total, group) => total + group.bytes, 0),
        groups,
      });
    } catch {
      setCacheInfo(null);
      setOfflineReady(await hasOfflineShell());
    }
  }, []);

  const clearCaches = useCallback(async (): Promise<PwaCacheClearResult> => {
    const worker = findActiveWorker(registrationRef.current);
    let result = worker ? await requestServiceWorkerClear(worker) : null;
    if (!result) {
      // No active worker yet, or an older worker that ignores CLEAR_CACHES.
      result = await clearCachesFromPage();
    }

    warmedRef.current = false;
    window.dispatchEvent(
      new CustomEvent(PWA_CACHE_CLEARED_EVENT, {
        detail: { ok: result.ok, rebuilt: result.rebuilt, cleared: result.cleared },
      }),
    );
    await refreshCacheInfo();
    if (result.rebuilt) warmLoadedAssets();
    return result;
  }, [refreshCacheInfo, warmLoadedAssets]);

  const value = useMemo<PwaContextValue>(
    () => ({
      online,
      supported,
      controlled,
      offlineReady,
      updateReady,
      canInstall,
      checking,
      cacheInfo,
      install,
      applyUpdate,
      dismissUpdate,
      checkForUpdate,
      refreshCacheInfo,
      clearCaches,
    }),
    [
      online,
      supported,
      controlled,
      offlineReady,
      updateReady,
      canInstall,
      checking,
      cacheInfo,
      install,
      applyUpdate,
      dismissUpdate,
      checkForUpdate,
      refreshCacheInfo,
      clearCaches,
    ],
  );

  return <PwaContext.Provider value={value}>{children}</PwaContext.Provider>;
}

export function usePwa(): PwaContextValue {
  const value = useContext(PwaContext);
  if (!value) throw new Error('usePwa must be used inside PwaProvider');
  return value;
}
