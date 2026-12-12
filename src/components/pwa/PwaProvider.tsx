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

interface PwaContextValue {
  online: boolean;
  supported: boolean;
  controlled: boolean;
  updateReady: boolean;
  canInstall: boolean;
  checking: boolean;
  cacheInfo: PwaCacheInfo | null;
  install: () => Promise<void>;
  applyUpdate: () => void;
  dismissUpdate: () => void;
  checkForUpdate: () => Promise<void>;
  refreshCacheInfo: () => Promise<void>;
  clearCaches: () => Promise<void>;
}

const CACHE_PREFIX = 'cantstop-';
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

export function PwaProvider({ children }: { children: ReactNode }) {
  const [online, setOnline] = useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine,
  );
  const [supported, setSupported] = useState(false);
  const [controlled, setControlled] = useState(false);
  const [updateReady, setUpdateReady] = useState(false);
  const [canInstall, setCanInstall] = useState(false);
  const [checking, setChecking] = useState(false);
  const [cacheInfo, setCacheInfo] = useState<PwaCacheInfo | null>(null);

  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const installPromptRef = useRef<InstallPromptEvent | null>(null);
  const reloadingRef = useRef(false);
  const warmedRef = useRef(false);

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

  useEffect(() => {
    if (!('serviceWorker' in navigator) || !import.meta.env.PROD) return;

    setSupported(true);
    let cancelled = false;

    const warmLoadedAssets = () => {
      if (warmedRef.current) return;
      const controller = navigator.serviceWorker.controller;
      if (!controller) return;
      warmedRef.current = true;

      const urls = performance
        .getEntriesByType('resource')
        .map((entry) => entry.name)
        .filter((name) => name.startsWith(`${window.location.origin}/assets/`));

      if (urls.length > 0) {
        controller.postMessage({ type: 'CACHE_URLS', urls });
      }
    };

    const onControllerChange = () => {
      setControlled(true);
      if (reloadingRef.current) {
        reloadingRef.current = false;
        window.location.reload();
        return;
      }
      warmLoadedAssets();
    };

    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);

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
          warmLoadedAssets();
        }

        if (registration.waiting && navigator.serviceWorker.controller) {
          setUpdateReady(true);
        }

        registration.addEventListener('updatefound', () => {
          const installing = registration.installing;
          if (!installing) return;
          installing.addEventListener('statechange', () => {
            if (installing.state === 'installed' && navigator.serviceWorker.controller) {
              setUpdateReady(true);
            }
          });
        });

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
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
    };
  }, []);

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

    // Fallback for browsers that do not fire controllerchange promptly.
    window.setTimeout(() => {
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
      return;
    }
    try {
      const keys = (await caches.keys()).filter((key) => key.startsWith(CACHE_PREFIX));
      const [estimate, groups] = await Promise.all([
        navigator.storage?.estimate ? navigator.storage.estimate() : Promise.resolve(null),
        Promise.all(keys.map(measureCache)),
      ]);
      setCacheInfo({
        usage: estimate?.usage ?? 0,
        quota: estimate?.quota ?? 0,
        cacheCount: keys.length,
        cacheBytes: groups.reduce((total, group) => total + group.bytes, 0),
        groups,
      });
    } catch {
      setCacheInfo(null);
    }
  }, []);

  const clearCaches = useCallback(async () => {
    if (typeof caches === 'undefined') return;
    try {
      const keys = (await caches.keys()).filter((key) => key.startsWith(CACHE_PREFIX));
      await Promise.all(keys.map((key) => caches.delete(key)));
    } catch {
      // Cache storage can be unavailable in private modes.
    } finally {
      await refreshCacheInfo();
    }
  }, [refreshCacheInfo]);

  const value = useMemo<PwaContextValue>(
    () => ({
      online,
      supported,
      controlled,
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
