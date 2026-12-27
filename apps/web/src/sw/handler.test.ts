import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ASSETS_CACHE_NAME,
  createSwHandler,
  PRECACHE_NAME,
  SHELL_CACHE_NAME,
  type PrecacheEntry,
} from './handler';

const ORIGIN = 'https://car-record.ponygames.net';

const MANIFEST: PrecacheEntry[] = [
  { url: 'index.html', revision: 'rev-html-1' },
  { url: 'theme-init.js', revision: 'rev-theme-1' },
  { url: 'manifest.webmanifest', revision: 'rev-manifest-1' },
  { url: 'icons/icon-192.png', revision: 'rev-icon-1' },
  // Duplicate entry (vite-plugin-pwa can emit includeAssets + globPatterns duplicates)
  { url: 'icons/icon-192.png', revision: null },
  { url: 'assets/index-abc123.js', revision: null },
  { url: 'assets/index-abc123.css', revision: null },
  { url: 'assets/zxing_reader-xyz.wasm', revision: null },
];

interface FakeResponseInit {
  body?: string;
  status?: number;
  type?: ResponseType;
  redirected?: boolean;
  contentType?: string;
}

function fakeResponse(init: FakeResponseInit = {}): Response {
  const {
    body = '',
    status = 200,
    type = 'basic',
    redirected = false,
    contentType = 'text/html; charset=utf-8',
  } = init;
  const headers = new Headers(contentType ? { 'content-type': contentType } : undefined);
  const res = new Response(status === 0 || status === 204 || status === 304 ? null : body, {
    status: status === 0 ? 200 : status,
    headers,
  });
  Object.defineProperties(res, {
    status: { value: status, configurable: true },
    type: { value: type, configurable: true },
    redirected: { value: redirected, configurable: true },
    ok: { value: status >= 200 && status < 300, configurable: true },
    clone: {
      value: () => fakeResponse(init),
      configurable: true,
    },
  });
  return res;
}

function fakeRequest(
  pathOrUrl: string,
  opts: { mode?: RequestMode; method?: string } = {},
): Request {
  const url = pathOrUrl.startsWith('http') ? pathOrUrl : `${ORIGIN}${pathOrUrl}`;
  const req = new Request(url, { method: opts.method ?? 'GET' });
  if (opts.mode !== undefined) {
    Object.defineProperty(req, 'mode', { value: opts.mode, configurable: true });
  }
  return req;
}

class MemoryCache implements Cache {
  readonly entries = new Map<string, Response>();

  private keyOf(request: RequestInfo | URL): string {
    if (typeof request === 'string') return new URL(request, ORIGIN).href;
    if (request instanceof URL) return request.href;
    return request.url;
  }

  async match(request: RequestInfo | URL): Promise<Response | undefined> {
    const found = this.entries.get(this.keyOf(request));
    return found ? found.clone() : undefined;
  }

  async put(request: RequestInfo | URL, response: Response): Promise<void> {
    this.entries.set(this.keyOf(request), response.clone());
  }

  async delete(request: RequestInfo | URL): Promise<boolean> {
    return this.entries.delete(this.keyOf(request));
  }

  async keys(): Promise<readonly Request[]> {
    return [...this.entries.keys()].map((url) => new Request(url));
  }

  async add(): Promise<void> {
    throw new Error('not implemented');
  }
  async addAll(): Promise<void> {
    throw new Error('not implemented');
  }
  async matchAll(): Promise<readonly Response[]> {
    throw new Error('not implemented');
  }
}

class MemoryCacheStorage implements CacheStorage {
  readonly buckets = new Map<string, MemoryCache>();

  async open(cacheName: string): Promise<Cache> {
    let bucket = this.buckets.get(cacheName);
    if (!bucket) {
      bucket = new MemoryCache();
      this.buckets.set(cacheName, bucket);
    }
    return bucket;
  }

  async has(cacheName: string): Promise<boolean> {
    return this.buckets.has(cacheName);
  }

  async delete(cacheName: string): Promise<boolean> {
    return this.buckets.delete(cacheName);
  }

  async keys(): Promise<string[]> {
    return [...this.buckets.keys()];
  }

  async match(request: RequestInfo | URL): Promise<Response | undefined> {
    for (const bucket of this.buckets.values()) {
      const hit = await bucket.match(request);
      if (hit) return hit;
    }
    return undefined;
  }
}

function makeHarness(
  fetchImpl?: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>,
  opts: { manifest?: PrecacheEntry[]; navTimeoutMs?: number } = {},
) {
  const caches = new MemoryCacheStorage();
  const fetchSpy = vi.fn(
    fetchImpl ??
      (async (input: RequestInfo | URL) => {
        const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
        if (url.endsWith('.js')) return fakeResponse({ body: '/* js */', contentType: 'text/javascript' });
        if (url.endsWith('.css')) return fakeResponse({ body: '/* css */', contentType: 'text/css' });
        if (url.endsWith('.wasm')) return fakeResponse({ body: 'WASM', contentType: 'application/wasm' });
        if (url.endsWith('.png')) return fakeResponse({ body: 'PNG', contentType: 'image/png' });
        if (url.endsWith('.webmanifest')) return fakeResponse({ body: '{}', contentType: 'application/manifest+json' });
        return fakeResponse({ body: '<html>precached-v1</html>', contentType: 'text/html; charset=utf-8' });
      }),
  );
  const skipWaiting = vi.fn(async () => {});
  const clientsClaim = vi.fn(async () => {});
  const handler = createSwHandler(opts.manifest ?? MANIFEST, {
    origin: ORIGIN,
    caches,
    fetch: fetchSpy,
    skipWaiting,
    clientsClaim,
    navTimeoutMs: opts.navTimeoutMs ?? 3_000,
  });
  return { caches, fetchSpy, skipWaiting, clientsClaim, handler };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('SW install & activate', () => {
  it('precaches deduplicated manifest entries and leaves the new worker waiting', async () => {
    const { caches, fetchSpy, skipWaiting, handler } = makeHarness();
    await handler.handleInstall();

    const precache = caches.buckets.get(PRECACHE_NAME)!;
    expect(precache.entries.size).toBe(7); // 8 entries minus 1 duplicate icon
    expect(precache.entries.has(`${ORIGIN}/index.html?__WB_REVISION__=rev-html-1`)).toBe(true);
    expect(precache.entries.has(`${ORIGIN}/assets/index-abc123.js`)).toBe(true);
    expect(fetchSpy).toHaveBeenCalledTimes(7);
    expect(skipWaiting).not.toHaveBeenCalled();
  });

  it('reuses already-cached entries on subsequent installs without re-fetching them', async () => {
    const { caches, fetchSpy, handler } = makeHarness();
    await handler.handleInstall();
    fetchSpy.mockClear();

    const updatedManifest: PrecacheEntry[] = [
      { url: 'index.html', revision: 'rev-html-2' },
      { url: 'theme-init.js', revision: 'rev-theme-1' },
      { url: 'manifest.webmanifest', revision: 'rev-manifest-1' },
      { url: 'icons/icon-192.png', revision: 'rev-icon-1' },
      { url: 'assets/index-new999.js', revision: null },
      { url: 'assets/index-abc123.css', revision: null },
      { url: 'assets/zxing_reader-xyz.wasm', revision: null },
    ];
    const nextHandler = createSwHandler(updatedManifest, {
      origin: ORIGIN,
      caches,
      fetch: fetchSpy,
    });
    await nextHandler.handleInstall();

    // Only index.html (new revision) and assets/index-new999.js (new hash) should be fetched.
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it('aborts install without caching if a precache response is a redirect or non-200', async () => {
    const { caches, skipWaiting, handler } = makeHarness(async () =>
      fakeResponse({ status: 0, type: 'opaqueredirect' }),
    );
    await expect(handler.handleInstall()).rejects.toThrow();
    expect(caches.buckets.get(PRECACHE_NAME)?.entries.size ?? 0).toBe(0);
    expect(skipWaiting).not.toHaveBeenCalled();
  });

  it('cleans up legacy workbox caches, runtime caches, and stale precache entries on activate', async () => {
    const { caches, clientsClaim, handler } = makeHarness();
    await handler.handleInstall();

    // Seed legacy Workbox cache, old runtime caches, and a stale precache entry.
    await (await caches.open('workbox-precache-v2-https://car-record.ponygames.net/')).put(
      `${ORIGIN}/index.html`,
      fakeResponse({ body: 'old workbox' }),
    );
    await (await caches.open(SHELL_CACHE_NAME)).put(`${ORIGIN}/index.html`, fakeResponse({ body: 'old shell' }));
    await (await caches.open(ASSETS_CACHE_NAME)).put(
      `${ORIGIN}/assets/stale-000.js`,
      fakeResponse({ body: 'old asset', contentType: 'text/javascript' }),
    );
    await (await caches.open(PRECACHE_NAME)).put(
      `${ORIGIN}/assets/old-chunk-000.js`,
      fakeResponse({ body: 'stale precache', contentType: 'text/javascript' }),
    );
    // An unrelated cache (neither workbox- nor car-record-) should be left untouched.
    await (await caches.open('other-cache')).put(`${ORIGIN}/foo`, fakeResponse({ body: 'keep' }));

    await handler.handleActivate();

    expect(await caches.has('workbox-precache-v2-https://car-record.ponygames.net/')).toBe(false);
    expect(await caches.has(SHELL_CACHE_NAME)).toBe(false);
    expect(await caches.has(ASSETS_CACHE_NAME)).toBe(false);
    expect(await caches.has('other-cache')).toBe(true);
    const precache = caches.buckets.get(PRECACHE_NAME)!;
    expect(precache.entries.has(`${ORIGIN}/assets/old-chunk-000.js`)).toBe(false);
    expect(precache.entries.has(`${ORIGIN}/assets/index-abc123.js`)).toBe(true);
    expect(clientsClaim).toHaveBeenCalledTimes(1);
  });
});

describe('SW bypass rules (Network-Only)', () => {
  it.each([
    ['/api/sync/push', 'POST', 'cors'],
    ['/api/sync/pull?since=0', 'GET', 'cors'],
    ['/api/sync/pull', 'GET', 'navigate'],
    ['/api', 'GET', 'navigate'],
    ['/cdn-cgi/access/login', 'GET', 'navigate'],
    ['/cdn-cgi/trace', 'GET', 'cors'],
    ['/healthz', 'GET', 'navigate'],
    ['/healthz', 'GET', 'cors'],
    ['/add/fuel', 'POST', 'cors'],
    ['https://ponygames.cloudflareaccess.com/cdn-cgi/access/login', 'GET', 'navigate'],
    ['https://example.com/assets/index-abc123.js', 'GET', 'cors'],
  ] as const)('does not intercept %s (%s, mode=%s)', (url, method, mode) => {
    const { handler } = makeHarness();
    const result = handler.handleFetch(fakeRequest(url, { method, mode }));
    expect(result).toBeNull();
  });
});

describe('SW navigation (Network-First)', () => {
  it('serves the cached shell when the server is down behind the gateway (5xx)', async () => {
    const caches = new MemoryCacheStorage();
    await (await caches.open(SHELL_CACHE_NAME)).put(`${ORIGIN}/index.html`, fakeResponse({ body: 'shell' }));
    const handler = createSwHandler(MANIFEST, {
      origin: ORIGIN,
      caches,
      fetch: async () => fakeResponse({ body: 'bad gateway', status: 502 }),
    });
    const res = await handler.handleFetch(fakeRequest('/', { mode: 'navigate' }))!;
    expect(await res.text()).toBe('shell');
  });

  it('fetches the original request directly, returns fresh HTML, and updates the shell cache', async () => {
    const { caches, fetchSpy, handler } = makeHarness();
    await handler.handleInstall();
    fetchSpy.mockReset();
    fetchSpy.mockResolvedValueOnce(fakeResponse({ body: '<html>fresh-v2</html>' }));

    const navReq = fakeRequest('/', { mode: 'navigate' });
    const pending: Promise<unknown>[] = [];
    const res = await handler.handleFetch(navReq, (p) => pending.push(p));
    await Promise.all(pending);

    expect(res).not.toBeNull();
    expect(await res!.text()).toBe('<html>fresh-v2</html>');
    // Must pass the original Request directly with no init argument (preserves mode:navigate & redirect:manual).
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy.mock.calls[0]).toHaveLength(1);
    expect(fetchSpy.mock.calls[0]![0]).toBe(navReq);

    const cachedShell = await (await caches.open(SHELL_CACHE_NAME)).match(`${ORIGIN}/index.html`);
    expect(await cachedShell?.text()).toBe('<html>fresh-v2</html>');
  });

  it('passes through opaqueredirect (Cloudflare Access 302) untouched and never caches it', async () => {
    const { caches, fetchSpy, handler } = makeHarness();
    await handler.handleInstall();
    fetchSpy.mockReset();
    const opaqueRedirect = fakeResponse({ status: 0, type: 'opaqueredirect', contentType: '' });
    fetchSpy.mockResolvedValueOnce(opaqueRedirect);

    const navReq = fakeRequest('/records', { mode: 'navigate' });
    const pending: Promise<unknown>[] = [];
    const res = await handler.handleFetch(navReq, (p) => pending.push(p));
    await Promise.all(pending);

    expect(res).toBe(opaqueRedirect);
    expect(res!.type).toBe('opaqueredirect');
    expect(res!.status).toBe(0);
    expect(fetchSpy).toHaveBeenCalledWith(navReq);
    expect(await caches.has(SHELL_CACHE_NAME)).toBe(false);
  });

  it('does not cache redirected, non-200, non-basic, or non-HTML navigation responses', async () => {
    const cases: FakeResponseInit[] = [
      { status: 200, type: 'basic', redirected: true, body: '<html>redirected</html>' },
      { status: 404, type: 'basic', redirected: false, body: '<html>not found</html>' },
      { status: 502, type: 'basic', redirected: false, body: '<html>bad gateway</html>' },
      { status: 200, type: 'cors', redirected: false, body: '<html>cors</html>' },
      { status: 200, type: 'basic', redirected: false, body: 'PNG', contentType: 'image/png' },
    ];

    for (const c of cases) {
      const { caches, fetchSpy, handler } = makeHarness();
      await handler.handleInstall();
      fetchSpy.mockReset();
      fetchSpy.mockResolvedValueOnce(fakeResponse(c));

      const pending: Promise<unknown>[] = [];
      const res = await handler.handleFetch(fakeRequest('/', { mode: 'navigate' }), (p) => pending.push(p));
      await Promise.all(pending);

      // 5xx falls back to the precached shell; everything else passes through.
      expect(res!.status).toBe(c.status! >= 500 ? 200 : c.status);
      expect(await caches.has(SHELL_CACHE_NAME)).toBe(false);
    }
  });

  it('falls back to cached index.html on network error (offline), including deep links like /add/fuel', async () => {
    const { fetchSpy, handler } = makeHarness();
    await handler.handleInstall();
    fetchSpy.mockReset();
    fetchSpy.mockRejectedValue(new TypeError('Failed to fetch'));

    const res = await handler.handleFetch(fakeRequest('/add/fuel', { mode: 'navigate' }));
    expect(res).not.toBeNull();
    expect(await res!.text()).toBe('<html>precached-v1</html>');
  });

  it('prefers the fresher shell-cached index.html over precache when going offline later', async () => {
    const { fetchSpy, handler } = makeHarness();
    await handler.handleInstall();
    fetchSpy.mockReset();

    // First: online navigation updates shell cache.
    fetchSpy.mockResolvedValueOnce(fakeResponse({ body: '<html>fresh-v2</html>' }));
    const pending: Promise<unknown>[] = [];
    await handler.handleFetch(fakeRequest('/', { mode: 'navigate' }), (p) => pending.push(p));
    await Promise.all(pending);

    // Next: offline navigation falls back to fresh-v2.
    fetchSpy.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    const offlineRes = await handler.handleFetch(fakeRequest('/settings', { mode: 'navigate' }));
    expect(await offlineRes!.text()).toBe('<html>fresh-v2</html>');
  });

  it('falls back to cached index.html when network exceeds timeout, and updates cache if network finishes later', async () => {
    vi.useFakeTimers();
    const { caches, fetchSpy, handler } = makeHarness(undefined, { navTimeoutMs: 3_000 });
    await handler.handleInstall();
    fetchSpy.mockReset();

    let resolveLate!: (res: Response) => void;
    fetchSpy.mockReturnValueOnce(
      new Promise<Response>((resolve) => {
        resolveLate = resolve;
      }),
    );

    const pending: Promise<unknown>[] = [];
    const navPromise = handler.handleFetch(fakeRequest('/', { mode: 'navigate' }), (p) => pending.push(p))!;
    await vi.advanceTimersByTimeAsync(3_000);
    const res = await navPromise;
    expect(await res.text()).toBe('<html>precached-v1</html>');

    // Late network response refreshes shell cache in the background without throwing.
    resolveLate(fakeResponse({ body: '<html>late-v3</html>' }));
    await Promise.all(pending);
    const cachedShell = await (await caches.open(SHELL_CACHE_NAME)).match(`${ORIGIN}/index.html`);
    expect(await cachedShell?.text()).toBe('<html>late-v3</html>');
  });

  it('swallows late network rejection after timeout fallback (no unhandled rejection)', async () => {
    vi.useFakeTimers();
    const { fetchSpy, handler } = makeHarness(undefined, { navTimeoutMs: 2_000 });
    await handler.handleInstall();
    fetchSpy.mockReset();

    let rejectLate!: (err: Error) => void;
    fetchSpy.mockReturnValueOnce(
      new Promise<Response>((_, reject) => {
        rejectLate = reject;
      }),
    );

    const pending: Promise<unknown>[] = [];
    const navPromise = handler.handleFetch(fakeRequest('/', { mode: 'navigate' }), (p) => pending.push(p))!;
    await vi.advanceTimersByTimeAsync(2_000);
    expect(await (await navPromise).text()).toBe('<html>precached-v1</html>');

    rejectLate(new TypeError('socket hang up'));
    await expect(Promise.all(pending)).resolves.toBeDefined();
  });

  it('waits for the network if timeout fires with nothing cached yet', async () => {
    vi.useFakeTimers();
    const { fetchSpy, handler } = makeHarness(undefined, { navTimeoutMs: 2_000 });
    // Note: handleInstall NOT called, so cache is empty.
    let resolveLate!: (res: Response) => void;
    fetchSpy.mockReturnValueOnce(
      new Promise<Response>((resolve) => {
        resolveLate = resolve;
      }),
    );

    const navPromise = handler.handleFetch(fakeRequest('/', { mode: 'navigate' }))!;
    await vi.advanceTimersByTimeAsync(2_500);
    resolveLate(fakeResponse({ body: '<html>eventual</html>' }));
    expect(await (await navPromise).text()).toBe('<html>eventual</html>');
  });
});

describe('SW static assets (Cache-First)', () => {
  it('serves precached /assets/* and icons directly from cache without hitting the network', async () => {
    const { fetchSpy, handler } = makeHarness();
    await handler.handleInstall();
    fetchSpy.mockReset();

    const jsRes = await handler.handleFetch(fakeRequest('/assets/index-abc123.js', { mode: 'cors' }));
    const iconRes = await handler.handleFetch(fakeRequest('/icons/icon-192.png', { mode: 'no-cors' }));

    expect(await jsRes!.text()).toBe('/* js */');
    expect(await iconRes!.text()).toBe('PNG');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('fetches and caches unprecached hashed /assets/* (e.g. from newly fetched index.html) only if 200 basic', async () => {
    const { caches, fetchSpy, handler } = makeHarness();
    await handler.handleInstall();
    fetchSpy.mockReset();

    fetchSpy.mockResolvedValueOnce(fakeResponse({ body: '/* v2 bundle */', contentType: 'text/javascript' }));
    const first = await handler.handleFetch(fakeRequest('/assets/index-new999.js', { mode: 'cors' }));
    expect(await first!.text()).toBe('/* v2 bundle */');
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    // Second request hits the assets cache without fetching again.
    const second = await handler.handleFetch(fakeRequest('/assets/index-new999.js', { mode: 'cors' }));
    expect(await second!.text()).toBe('/* v2 bundle */');
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(await (await caches.open(ASSETS_CACHE_NAME)).match(`${ORIGIN}/assets/index-new999.js`)).toBeDefined();
  });

  it('does not cache non-200 or redirected /assets/* responses', async () => {
    const { caches, fetchSpy, handler } = makeHarness();
    await handler.handleInstall();
    fetchSpy.mockReset();

    fetchSpy.mockResolvedValueOnce(fakeResponse({ status: 404, body: 'not found', contentType: 'text/plain' }));
    const res = await handler.handleFetch(fakeRequest('/assets/missing-123.js', { mode: 'cors' }));
    expect(res!.status).toBe(404);
    expect(await caches.has(ASSETS_CACHE_NAME)).toBe(false);
  });

  it('never serves /index.html Cache-First for non-navigate requests', async () => {
    const { handler } = makeHarness();
    await handler.handleInstall();
    expect(handler.handleFetch(fakeRequest('/index.html', { mode: 'cors' }))).toBeNull();
  });

  it('does not intercept unknown non-asset paths (passes through to network)', async () => {
    const { handler } = makeHarness();
    await handler.handleInstall();
    expect(handler.handleFetch(fakeRequest('/robots.txt', { mode: 'cors' }))).toBeNull();
  });
});
