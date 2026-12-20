// @vitest-environment node
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';

const ORIGIN = 'https://cantstop.win';
const TEMPLATE_PATH = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../../scripts/sw-template.js',
);
const TEMPLATE = fs.readFileSync(TEMPLATE_PATH, 'utf8');

const VERSION = 'test-version';
const SHELL_CACHE = `cantstop-shell-${VERSION}`;
const RUNTIME_CACHE = 'cantstop-runtime-v1';
const SHELL = [
  '/',
  '/index.html',
  '/assets/index-abc.js',
  '/assets/index-abc.css',
  '/scripts/boot.js',
  '/scripts/head.js',
  '/favicon.svg',
  '/site.webmanifest',
];

type NetworkRoute = FakeResponse | Error | ((url: URL) => FakeResponse | Promise<FakeResponse>);

type Listener = (event: Record<string, unknown>) => void;

class FakeResponse {
  readonly status: number;
  readonly ok: boolean;
  readonly type: string;
  readonly headers: Headers;
  private readonly bodyText: string | null;

  constructor(
    body: string | null = null,
    init: { status?: number; type?: string; headers?: Record<string, string> } = {},
  ) {
    this.status = init.status ?? 200;
    this.ok = this.status >= 200 && this.status < 300;
    this.type = init.type ?? 'basic';
    this.headers = new Headers(init.headers ?? {});
    this.bodyText = body;
  }

  static error(): FakeResponse {
    return new FakeResponse(null, { status: 0, type: 'error' });
  }

  clone(): FakeResponse {
    return new FakeResponse(this.bodyText, {
      status: this.status,
      type: this.type,
      headers: Object.fromEntries(this.headers.entries()),
    });
  }

  async text(): Promise<string> {
    return this.bodyText ?? '';
  }
}

class FakeRequest {
  readonly url: string;
  readonly method: string;
  readonly mode: string;
  readonly headers: Headers;
  readonly cache: string;

  constructor(
    input: string | { url: string },
    init: {
      method?: string;
      mode?: string;
      headers?: Record<string, string>;
      cache?: string;
    } = {},
  ) {
    const raw = typeof input === 'string' ? input : input.url;
    this.url = new URL(raw, ORIGIN).href;
    this.method = init.method ?? 'GET';
    this.mode = init.mode ?? 'cors';
    this.headers = new Headers(init.headers ?? {});
    this.cache = init.cache ?? 'default';
  }
}

class FakeCache {
  readonly name: string;
  readonly entries = new Map<string, FakeResponse>();

  constructor(name: string) {
    this.name = name;
  }

  private key(input: string | { url: string }): string {
    const raw = typeof input === 'string' ? input : input.url;
    return new URL(raw, ORIGIN).href;
  }

  async match(input: string | { url: string }): Promise<FakeResponse | undefined> {
    const hit = this.entries.get(this.key(input));
    return hit ? hit.clone() : undefined;
  }

  async put(input: string | { url: string }, response: FakeResponse): Promise<void> {
    this.entries.set(this.key(input), response.clone());
  }

  async keys(): Promise<{ url: string }[]> {
    return [...this.entries.keys()].map((url) => ({ url }));
  }

  async delete(input: string | { url: string }): Promise<boolean> {
    return this.entries.delete(this.key(input));
  }

  hasPath(pathname: string): boolean {
    return [...this.entries.keys()].some((url) => new URL(url).pathname === pathname);
  }
}

class FakeCacheStorage {
  readonly caches = new Map<string, FakeCache>();

  async open(name: string): Promise<FakeCache> {
    let cache = this.caches.get(name);
    if (!cache) {
      cache = new FakeCache(name);
      this.caches.set(name, cache);
    }
    return cache;
  }

  async has(name: string): Promise<boolean> {
    return this.caches.has(name);
  }

  async keys(): Promise<string[]> {
    return [...this.caches.keys()];
  }

  async delete(name: string): Promise<boolean> {
    return this.caches.delete(name);
  }

  async match(input: string | { url: string }): Promise<FakeResponse | undefined> {
    for (const cache of this.caches.values()) {
      const hit = await cache.match(input);
      if (hit) return hit;
    }
    return undefined;
  }
}

function shellBody(url: string): FakeResponse {
  if (url === '/' || url === '/index.html') {
    return new FakeResponse('<!doctype html><title>Cantstop</title>', {
      headers: { 'content-type': 'text/html; charset=utf-8' },
    });
  }
  const contentType = url.endsWith('.css')
    ? 'text/css'
    : url.endsWith('.svg')
      ? 'image/svg+xml'
      : url.endsWith('.webmanifest')
        ? 'application/manifest+json'
        : 'application/javascript';
  return new FakeResponse(`shell:${url}`, { headers: { 'content-type': contentType } });
}

function createHarness(options: { shell?: string[]; version?: string } = {}) {
  const shell = options.shell ?? SHELL;
  const version = options.version ?? VERSION;
  const storage = new FakeCacheStorage();
  const listeners = new Map<string, Listener[]>();
  const routes = new Map<string, NetworkRoute>();
  let online = true;

  for (const url of shell) routes.set(url, shellBody(url));

  const fetchMock = vi.fn(
    async (
      input: unknown,
      _init?: { cache?: string; signal?: AbortSignal },
    ): Promise<FakeResponse> => {
      const raw = typeof input === 'string' ? input : (input as { url: string }).url;
      const url = new URL(raw, ORIGIN);
      if (!online) throw new TypeError(`Failed to fetch (offline): ${url.pathname}`);
      const route = routes.get(url.pathname);
      if (route === undefined) throw new TypeError(`No route for ${url.pathname}`);
      if (route instanceof Error) throw route;
      if (typeof route === 'function') return route(url);
      return route.clone();
    },
  );

  const self = {
    location: { origin: ORIGIN },
    clients: { claim: vi.fn(async () => undefined) },
    skipWaiting: vi.fn(async () => undefined),
    addEventListener: (type: string, listener: Listener) => {
      const list = listeners.get(type) ?? [];
      list.push(listener);
      listeners.set(type, list);
    },
  };

  const context = vm.createContext({
    self,
    caches: storage,
    fetch: fetchMock,
    Request: FakeRequest,
    Response: FakeResponse,
    Headers,
    URL,
    URLSearchParams,
    AbortController,
    setTimeout,
    clearTimeout,
    console: { warn: vi.fn(), error: vi.fn(), log: vi.fn() },
  });
  const source = TEMPLATE.replace('__VERSION__', version).replace(
    '__SHELL__',
    JSON.stringify(shell),
  );
  vm.runInContext(source, context, { filename: 'sw.js' });

  const emit = (type: string, event: Record<string, unknown>) => {
    for (const listener of listeners.get(type) ?? []) listener(event);
  };

  const dispatchLifecycle = async (type: 'install' | 'activate') => {
    const pending: Promise<unknown>[] = [];
    emit(type, {
      waitUntil: (promise: Promise<unknown>) => {
        pending.push(promise);
      },
    });
    return Promise.allSettled(pending);
  };

  const dispatchFetch = async (request: FakeRequest) => {
    const responses: Promise<FakeResponse>[] = [];
    const pending: Promise<unknown>[] = [];
    emit('fetch', {
      request,
      respondWith: (promise: Promise<FakeResponse>) => {
        responses.push(promise);
      },
      waitUntil: (promise: Promise<unknown>) => {
        pending.push(promise);
      },
    });

    const responsePromise = responses[0] ?? null;
    let response: FakeResponse | null = null;
    let error: unknown = null;
    if (responsePromise) {
      try {
        response = await responsePromise;
      } catch (caught) {
        error = caught;
      }
    }
    await Promise.allSettled(pending);
    return { responded: responsePromise !== null, response, error };
  };

  const dispatchMessage = async (
    data: unknown,
    port?: { postMessage: (message: unknown) => void },
  ) => {
    const pending: Promise<unknown>[] = [];
    emit('message', {
      data,
      ports: port ? [port] : [],
      source: null,
      waitUntil: (promise: Promise<unknown>) => {
        pending.push(promise);
      },
    });
    return Promise.allSettled(pending);
  };

  const seed = async (name: string, entries: Array<[string, FakeResponse]>) => {
    const cache = await storage.open(name);
    for (const [url, response] of entries) await cache.put(url, response);
    return cache;
  };

  return {
    shell,
    version,
    routes,
    storage,
    self,
    fetchMock,
    setOnline: (value: boolean) => {
      online = value;
    },
    install: () => dispatchLifecycle('install'),
    activate: () => dispatchLifecycle('activate'),
    fetch: dispatchFetch,
    message: dispatchMessage,
    seed,
    cache: (name: string) => storage.open(name),
  };
}

function makeRequest(
  pathname: string,
  init: { mode?: string; method?: string; headers?: Record<string, string> } = {},
): FakeRequest {
  return new FakeRequest(pathname, init);
}

function navigate(pathname: string): FakeRequest {
  return makeRequest(pathname, { mode: 'navigate' });
}

describe('generated service worker template', () => {
  it('stays standalone and keeps build placeholders unique', () => {
    expect(TEMPLATE.match(/__VERSION__/g)).toHaveLength(1);
    expect(TEMPLATE.match(/__SHELL__/g)).toHaveLength(1);
    expect(TEMPLATE).not.toMatch(/^\s*(?:import|export)\s/m);
  });

  it('precaches every shell asset, including the boot scripts', async () => {
    const h = createHarness();
    const result = await h.install();

    expect(result.every((entry) => entry.status === 'fulfilled')).toBe(true);
    const cache = await h.cache(SHELL_CACHE);
    expect(cache.entries.size).toBe(SHELL.length);
    expect(cache.hasPath('/index.html')).toBe(true);
    expect(cache.hasPath('/scripts/boot.js')).toBe(true);
    expect(cache.hasPath('/scripts/head.js')).toBe(true);
    expect(h.fetchMock).toHaveBeenCalledTimes(SHELL.length - 1);
  });

  it('rejects install and removes the partial shell cache when an asset fails', async () => {
    const h = createHarness();
    h.routes.set('/assets/index-abc.css', new Error('network down'));

    const result = await h.install();

    expect(result[0]?.status).toBe('rejected');
    expect(await h.storage.has(SHELL_CACHE)).toBe(false);
  });

  it('fetches the root last and caches both document keys without following /index.html redirects', async () => {
    const h = createHarness();

    await h.install();

    const fetchedPaths = h.fetchMock.mock.calls.map(
      (call) => new URL((call[0] as { url: string }).url).pathname,
    );
    expect(fetchedPaths.at(-1)).toBe('/');
    expect(fetchedPaths.slice(0, -1)).not.toContain('/');
    expect(fetchedPaths).not.toContain('/index.html');
    const cache = await h.cache(SHELL_CACHE);
    expect(cache.hasPath('/')).toBe(true);
    expect(cache.hasPath('/index.html')).toBe(true);
    expect(cache.entries.size).toBe(SHELL.length);
  });
});

describe('activate', () => {
  it('drops old shell caches, prunes runtime duplicates and keeps AI/unrelated caches', async () => {
    const h = createHarness();
    await h.install();
    const oldShell = await h.storage.open('cantstop-shell-older');
    await oldShell.put('/index.html', new FakeResponse('old shell'));
    const runtime = await h.storage.open(RUNTIME_CACHE);
    await runtime.put('/assets/index-abc.js', new FakeResponse('duplicate'));
    await runtime.put('/assets/lazy-page.js', new FakeResponse('lazy'));
    await h.storage.open('cantstop-ai-models-v2');
    const other = await h.storage.open('unrelated-cache');
    await other.put('/keep', new FakeResponse('keep'));

    const result = await h.activate();

    expect(result.every((entry) => entry.status === 'fulfilled')).toBe(true);
    expect(await h.storage.has('cantstop-shell-older')).toBe(false);
    expect(await h.storage.has(SHELL_CACHE)).toBe(true);
    expect(runtime.hasPath('/assets/index-abc.js')).toBe(false);
    expect(runtime.hasPath('/assets/lazy-page.js')).toBe(true);
    expect(await h.storage.has('cantstop-ai-models-v2')).toBe(true);
    expect(await h.storage.has('unrelated-cache')).toBe(true);
    expect(h.self.clients.claim).toHaveBeenCalledTimes(1);
  });

  it('rebuilds a missing current shell before claiming clients', async () => {
    const h = createHarness();

    const result = await h.activate();

    expect(result.every((entry) => entry.status === 'fulfilled')).toBe(true);
    expect(await h.storage.has(SHELL_CACHE)).toBe(true);
    const cache = await h.cache(SHELL_CACHE);
    expect(cache.entries.size).toBe(SHELL.length);
    expect(h.self.clients.claim).toHaveBeenCalledTimes(1);
  });

  it('still claims clients when the shell cannot be rebuilt offline', async () => {
    const h = createHarness();
    h.setOnline(false);

    const result = await h.activate();

    expect(result.every((entry) => entry.status === 'fulfilled')).toBe(true);
    expect(await h.storage.has(SHELL_CACHE)).toBe(false);
    expect(h.self.clients.claim).toHaveBeenCalledTimes(1);
  });
});

describe('navigation requests', () => {
  it('serves direct /index.html navigations offline from the shell cache', async () => {
    const h = createHarness();
    await h.install();
    h.setOnline(false);
    h.fetchMock.mockClear();

    const result = await h.fetch(navigate('/index.html'));

    expect(result.responded).toBe(true);
    expect(result.error).toBeNull();
    expect(result.response?.status).toBe(200);
    expect(await result.response?.text()).toContain('Cantstop');
    expect(h.fetchMock).toHaveBeenCalledTimes(1);
  });

  it('falls back to the cached shell for SPA routes offline', async () => {
    const h = createHarness();
    await h.install();
    h.setOnline(false);

    const result = await h.fetch(navigate('/some/deep/route'));

    expect(result.error).toBeNull();
    expect(result.response?.status).toBe(200);
    expect(await result.response?.text()).toContain('Cantstop');
  });

  it('returns the offline fallback page when nothing is cached', async () => {
    const h = createHarness();
    h.setOnline(false);

    const result = await h.fetch(navigate('/some/deep/route'));

    expect(result.responded).toBe(true);
    expect(result.error).toBeNull();
    expect(result.response?.status).toBe(503);
    expect(result.response?.headers.get('cache-control')).toBe('no-store');
    expect(await result.response?.text()).toContain('You are offline');
  });

  it('repairs a missing shell in the background after a successful online navigation', async () => {
    const h = createHarness();
    h.routes.set(
      '/index.html',
      new FakeResponse('<!doctype html><title>Fresh</title>', {
        headers: { 'content-type': 'text/html; charset=utf-8' },
      }),
    );

    const result = await h.fetch(navigate('/index.html'));

    expect(result.error).toBeNull();
    expect(result.response?.status).toBe(200);
    expect(await h.storage.has(SHELL_CACHE)).toBe(true);
    const cache = await h.cache(SHELL_CACHE);
    expect(cache.entries.size).toBe(SHELL.length);
    expect(cache.hasPath('/scripts/boot.js')).toBe(true);
  });

  it('does not overwrite the cached home shell with route-specific HTML', async () => {
    const h = createHarness();
    await h.install();
    const before = await (await h.cache(SHELL_CACHE)).match('/index.html');
    const homeHtml = await before?.text();

    h.routes.set(
      '/calculator',
      new FakeResponse('<!doctype html><title>Advanced Calculator</title>', {
        headers: { 'content-type': 'text/html; charset=utf-8' },
      }),
    );
    const result = await h.fetch(navigate('/calculator'));
    expect(result.error).toBeNull();
    expect(await result.response?.text()).toContain('Advanced Calculator');

    const cached = await (await h.cache(SHELL_CACHE)).match('/index.html');
    expect(await cached?.text()).toBe(homeHtml);
  });

  it('leaves denied paths to the browser', async () => {
    const h = createHarness();
    await h.install();

    for (const pathname of [
      '/robots.txt',
      '/sitemap.xml',
      '/sw.js',
      '/baidu_verify_codeva-abc.html',
    ]) {
      const result = await h.fetch(
        makeRequest(pathname, { mode: pathname.endsWith('.html') ? 'navigate' : 'cors' }),
      );
      expect(result.responded, pathname).toBe(false);
    }
  });
});

describe('fetch routing', () => {
  it('ignores cross-origin and range requests', async () => {
    const h = createHarness();
    await h.install();

    const crossOrigin = await h.fetch(
      makeRequest(`${ORIGIN.replace('https://', 'https://other.')}/x`),
    );
    expect(crossOrigin.responded).toBe(false);

    const range = await h.fetch(
      makeRequest('/assets/index-abc.js', { headers: { range: 'bytes=0-1' } }),
    );
    expect(range.responded).toBe(false);
  });

  it('serves boot scripts from the shell cache offline without duplicating them', async () => {
    const h = createHarness();
    await h.install();
    h.setOnline(false);
    h.fetchMock.mockClear();

    for (const pathname of ['/scripts/boot.js', '/scripts/head.js']) {
      const result = await h.fetch(makeRequest(pathname));
      expect(result.error).toBeNull();
      expect(await result.response?.text()).toBe(`shell:${pathname}`);
    }

    expect(h.fetchMock).not.toHaveBeenCalled();
    expect(await h.storage.has(RUNTIME_CACHE)).toBe(false);
  });

  it('serves hashed shell assets from cache and caches lazy assets in the runtime cache', async () => {
    const h = createHarness();
    await h.install();
    h.fetchMock.mockClear();

    const shellAsset = await h.fetch(makeRequest('/assets/index-abc.js'));
    expect(await shellAsset.response?.text()).toBe('shell:/assets/index-abc.js');
    expect(h.fetchMock).not.toHaveBeenCalled();

    h.routes.set(
      '/assets/lazy-page.js',
      new FakeResponse('lazy-js', { headers: { 'content-type': 'text/javascript' } }),
    );
    const first = await h.fetch(makeRequest('/assets/lazy-page.js'));
    expect(await first.response?.text()).toBe('lazy-js');
    expect(h.fetchMock).toHaveBeenCalledTimes(1);
    const runtime = await h.cache(RUNTIME_CACHE);
    expect(runtime.hasPath('/assets/lazy-page.js')).toBe(true);

    const second = await h.fetch(makeRequest('/assets/lazy-page.js'));
    expect(await second.response?.text()).toBe('lazy-js');
    expect(h.fetchMock).toHaveBeenCalledTimes(1);
  });

  it('returns a real error Response on an offline cache miss for assets', async () => {
    const h = createHarness();
    await h.install();
    h.setOnline(false);

    const result = await h.fetch(makeRequest('/assets/never-cached.js'));

    expect(result.responded).toBe(true);
    expect(result.error).toBeNull();
    expect(result.response).toBeInstanceOf(FakeResponse);
    expect(result.response?.type).toBe('error');
    expect(result.response?.status).toBe(0);
  });

  it('caches /ai/ort/ runtime chunks in the runtime cache and serves them offline', async () => {
    const h = createHarness();
    await h.install();
    const chunkPath = '/ai/ort/1.31.1/ort-wasm-simd-threaded.asyncify.wasm';
    h.routes.set(
      chunkPath,
      new FakeResponse('wasm-bytes', { headers: { 'content-type': 'application/wasm' } }),
    );
    h.fetchMock.mockClear();

    const first = await h.fetch(makeRequest(chunkPath));
    expect(await first.response?.text()).toBe('wasm-bytes');
    expect(h.fetchMock).toHaveBeenCalledTimes(1);
    const runtime = await h.cache(RUNTIME_CACHE);
    expect(runtime.hasPath(chunkPath)).toBe(true);

    h.setOnline(false);
    const second = await h.fetch(makeRequest(chunkPath));
    expect(await second.response?.text()).toBe('wasm-bytes');
    expect(h.fetchMock).toHaveBeenCalledTimes(1);
  });

  it('bypasses /ai/models/ so modelStore cache is the only copy', async () => {
    const h = createHarness();
    await h.install();
    h.routes.set('/ai/models/photo-fp16.onnx', new FakeResponse('onnx'));
    h.fetchMock.mockClear();

    const result = await h.fetch(makeRequest('/ai/models/photo-fp16.onnx'));

    expect(result.responded).toBe(false);
    expect(h.fetchMock).not.toHaveBeenCalled();
    expect(await h.storage.has(RUNTIME_CACHE)).toBe(false);
  });
});

describe('staleWhileRevalidate', () => {
  it('returns a real error Response on a cache miss while offline', async () => {
    const h = createHarness();
    h.setOnline(false);

    const result = await h.fetch(makeRequest('/alipay-tip.jpg'));

    expect(result.responded).toBe(true);
    expect(result.error).toBeNull();
    expect(result.response).toBeInstanceOf(FakeResponse);
    expect(result.response?.type).toBe('error');
    expect(result.response?.status).toBe(0);
  });

  it('serves a cached response offline and tolerates a failed revalidation', async () => {
    const h = createHarness();
    await h.seed(RUNTIME_CACHE, [['/alipay-tip.jpg', new FakeResponse('cached-image')]]);
    h.setOnline(false);

    const result = await h.fetch(makeRequest('/alipay-tip.jpg'));

    expect(result.error).toBeNull();
    expect(result.response?.status).toBe(200);
    expect(await result.response?.text()).toBe('cached-image');
    expect(h.fetchMock).toHaveBeenCalledTimes(1);
  });

  it('returns cached content and refreshes it in the background when online', async () => {
    const h = createHarness();
    await h.seed(RUNTIME_CACHE, [['/alipay-tip.jpg', new FakeResponse('old')]]);
    h.routes.set('/alipay-tip.jpg', new FakeResponse('new'));

    const result = await h.fetch(makeRequest('/alipay-tip.jpg'));

    expect(await result.response?.text()).toBe('old');
    const runtime = await h.cache(RUNTIME_CACHE);
    expect(await (await runtime.match('/alipay-tip.jpg'))?.text()).toBe('new');
    expect(h.fetchMock).toHaveBeenCalledTimes(1);
  });

  it('fetches and caches on a cache miss, but does not cache non-200 responses', async () => {
    const h = createHarness();
    h.routes.set('/fresh.json', new FakeResponse('{"ok":true}'));
    const fresh = await h.fetch(makeRequest('/fresh.json'));
    expect(await fresh.response?.text()).toBe('{"ok":true}');
    const runtime = await h.cache(RUNTIME_CACHE);
    expect(await (await runtime.match('/fresh.json'))?.text()).toBe('{"ok":true}');

    const h2 = createHarness();
    h2.routes.set('/broken.json', new FakeResponse('nope', { status: 500 }));
    const broken = await h2.fetch(makeRequest('/broken.json'));
    expect(broken.response?.status).toBe(500);
    expect(await h2.storage.has(RUNTIME_CACHE)).toBe(false);
  });
});

describe('CACHE_URLS warm-up', () => {
  it('skips shell assets and URLs already present in any cache', async () => {
    const h = createHarness();
    await h.install();
    const runtime = await h.cache(RUNTIME_CACHE);
    await runtime.put('/assets/already-runtime.js', new FakeResponse('cached'));
    h.routes.set('/assets/new-lazy.js', new FakeResponse('new-lazy'));
    h.fetchMock.mockClear();

    const pending = h.message({
      type: 'CACHE_URLS',
      urls: [
        `${ORIGIN}/assets/index-abc.js`,
        `${ORIGIN}/assets/already-runtime.js`,
        `${ORIGIN}/assets/new-lazy.js`,
        `${ORIGIN}/assets/new-lazy.js`,
        'https://other.example/assets/foreign.js',
        `${ORIGIN}/ai/ort/1.31.1/chunk.wasm`,
      ],
    });
    await pending;

    expect(h.fetchMock).toHaveBeenCalledTimes(1);
    expect(h.fetchMock.mock.calls[0]?.[0]).toBe(`${ORIGIN}/assets/new-lazy.js`);
    expect(runtime.hasPath('/assets/index-abc.js')).toBe(false);
    expect(runtime.hasPath('/assets/already-runtime.js')).toBe(true);
    expect(runtime.hasPath('/assets/new-lazy.js')).toBe(true);
    expect(runtime.entries.size).toBe(2);
  });

  it('does not create the runtime cache when every warmed URL is already available', async () => {
    const h = createHarness();
    await h.install();
    h.fetchMock.mockClear();

    await h.message({
      type: 'CACHE_URLS',
      urls: [`${ORIGIN}/assets/index-abc.js`, `${ORIGIN}/assets/index-abc.css`],
    });

    expect(h.fetchMock).not.toHaveBeenCalled();
    expect(await h.storage.has(RUNTIME_CACHE)).toBe(false);
  });

  it('trims the runtime cache to the configured entry limit', async () => {
    const h = createHarness();
    const runtime = await h.cache(RUNTIME_CACHE);
    for (let index = 0; index < 301; index += 1) {
      await runtime.put(`/assets/old-${index}.js`, new FakeResponse('x'));
    }
    h.routes.set('/assets/newest.js', new FakeResponse('newest'));

    await h.fetch(makeRequest('/assets/newest.js'));

    const keys = await runtime.keys();
    expect(keys).toHaveLength(300);
    expect(runtime.hasPath('/assets/newest.js')).toBe(true);
    expect(runtime.hasPath('/assets/old-0.js')).toBe(false);
  });
});

describe('CLEAR_CACHES message', () => {
  it('deletes all cantstop-* caches, rebuilds the shell and replies over the port', async () => {
    const h = createHarness();
    await h.install();
    const oldShell = await h.storage.open('cantstop-shell-older');
    await oldShell.put('/index.html', new FakeResponse('old'));
    const runtime = await h.storage.open(RUNTIME_CACHE);
    await runtime.put('/assets/lazy.js', new FakeResponse('lazy'));
    const aiCache = await h.storage.open('cantstop-ai-models-v2');
    await aiCache.put('/ai/models/photo.onnx', new FakeResponse('model'));
    const other = await h.storage.open('unrelated-cache');
    await other.put('/keep', new FakeResponse('keep'));
    h.fetchMock.mockClear();

    const messages: unknown[] = [];
    const pending = h.message(
      { type: 'CLEAR_CACHES' },
      {
        postMessage: (message: unknown) => {
          messages.push(message);
        },
      },
    );
    // ACK is synchronous, before the async delete/rebuild finishes.
    expect(messages).toEqual([{ type: 'CLEAR_CACHES_ACK' }]);

    await pending;

    expect(messages).toEqual([
      { type: 'CLEAR_CACHES_ACK' },
      { type: 'CLEAR_CACHES_RESULT', ok: true, rebuilt: true, cleared: 4 },
    ]);
    const keys = await h.storage.keys();
    expect(keys.filter((key) => key.startsWith('cantstop-')).sort()).toEqual([SHELL_CACHE]);
    expect(keys).toContain('unrelated-cache');
    expect(await h.storage.has(RUNTIME_CACHE)).toBe(false);
    expect(await h.storage.has('cantstop-ai-models-v2')).toBe(false);
    const shell = await h.cache(SHELL_CACHE);
    expect(shell.entries.size).toBe(SHELL.length);
    expect(h.fetchMock).toHaveBeenCalledTimes(SHELL.length - 1);
  });

  it('reports rebuilt:false and leaves no shell cache when offline', async () => {
    const h = createHarness();
    await h.install();
    await h.storage.open('cantstop-ai-models-v2');
    h.setOnline(false);

    const messages: unknown[] = [];
    await h.message(
      { type: 'CLEAR_CACHES' },
      {
        postMessage: (message: unknown) => {
          messages.push(message);
        },
      },
    );

    expect(messages).toEqual([
      { type: 'CLEAR_CACHES_ACK' },
      { type: 'CLEAR_CACHES_RESULT', ok: true, rebuilt: false, cleared: 2 },
    ]);
    expect(await h.storage.has(SHELL_CACHE)).toBe(false);
    expect(await h.storage.has('cantstop-ai-models-v2')).toBe(false);
  });

  it('handles SKIP_WAITING', async () => {
    const h = createHarness();
    await h.message({ type: 'SKIP_WAITING' });
    expect(h.self.skipWaiting).toHaveBeenCalledTimes(1);
  });
});
