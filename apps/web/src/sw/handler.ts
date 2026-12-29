const BYPASS_PREFIXES = ['/api', '/cdn-cgi', '/healthz'] as const;

export interface PrecacheEntry {
  url: string;
  revision: string | null;
}

export type ManifestItem = string | PrecacheEntry;

function shouldBypass(url: URL, origin: string, method: string): boolean {
  if (method !== 'GET') return true;
  if (url.origin !== origin) return true;
  return BYPASS_PREFIXES.some((prefix) => url.pathname === prefix || url.pathname.startsWith(`${prefix}/`));
}

function isCacheableResponse(res: Response): boolean {
  return res.status === 200 && res.type === 'basic' && !res.redirected;
}

function isCacheableHtml(res: Response): boolean {
  if (!isCacheableResponse(res)) return false;
  return (res.headers.get('content-type') ?? '').toLowerCase().includes('text/html');
}

function normalizeManifest(entries: readonly ManifestItem[], origin: string): PrecacheEntry[] {
  const byPath = new Map<string, PrecacheEntry>();
  for (const item of entries) {
    const rawUrl = typeof item === 'string' ? item : item.url;
    const revision = typeof item === 'string' ? null : item.revision;
    const pathname = new URL(rawUrl, origin).pathname;
    const existing = byPath.get(pathname);
    if (!existing || (existing.revision === null && revision !== null)) {
      byPath.set(pathname, { url: pathname, revision });
    }
  }
  return [...byPath.values()];
}

function precacheKey(entry: PrecacheEntry, origin: string): string {
  const base = `${origin}${entry.url}`;
  return entry.revision !== null ? `${base}?__WB_REVISION__=${encodeURIComponent(entry.revision)}` : base;
}

export const PRECACHE_NAME = 'car-record-precache-v1';
export const SHELL_CACHE_NAME = 'car-record-shell-v1';
export const ASSETS_CACHE_NAME = 'car-record-assets-v1';

interface SwDeps {
  origin: string;
  caches: CacheStorage;
  fetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
  skipWaiting?: () => Promise<void> | void;
  clientsClaim?: () => Promise<void> | void;
  navTimeoutMs?: number;
}

type WaitUntil = (p: Promise<unknown>) => void;

async function matchIfExists(caches: CacheStorage, cacheName: string, key: string): Promise<Response | undefined> {
  if (!(await caches.has(cacheName))) return undefined;
  return (await caches.open(cacheName)).match(key);
}

async function cacheFirst(
  { caches, fetch }: SwDeps,
  cacheName: string,
  key: string,
  request: Request,
): Promise<Response> {
  const hit = await matchIfExists(caches, cacheName, key);
  if (hit) return hit;
  const res = await fetch(request);
  if (isCacheableResponse(res)) {
    try {
      await (await caches.open(cacheName)).put(key, res.clone());
    } catch {
    }
  }
  return res;
}

async function precacheEntry(deps: SwDeps, cache: Cache, entry: PrecacheEntry): Promise<void> {
  const key = precacheKey(entry, deps.origin);
  if (await cache.match(key)) return;
  const url = `${deps.origin}${entry.url}`;
  const req = entry.revision !== null ? new Request(url, { cache: 'reload' }) : new Request(url);
  const res = await deps.fetch(req);
  if (!isCacheableResponse(res)) {
    throw new Error(`Precache failed for ${entry.url}: status=${res.status} type=${res.type}`);
  }
  await cache.put(key, res);
}

async function install(deps: SwDeps, entries: PrecacheEntry[]): Promise<void> {
  const cache = await deps.caches.open(PRECACHE_NAME);
  await Promise.all(entries.map((entry) => precacheEntry(deps, cache, entry)));
}

async function deleteOutdatedCaches(caches: CacheStorage): Promise<void> {
  for (const name of await caches.keys()) {
    const ours = name.startsWith('workbox-') || name.startsWith('car-record-');
    if (ours && name !== PRECACHE_NAME) await caches.delete(name);
  }
}

async function prunePrecache(caches: CacheStorage, validKeys: ReadonlySet<string>): Promise<void> {
  if (!(await caches.has(PRECACHE_NAME))) return;
  const cache = await caches.open(PRECACHE_NAME);
  for (const req of await cache.keys()) {
    if (!validKeys.has(req.url)) await cache.delete(req);
  }
}

async function activate(deps: SwDeps, entries: PrecacheEntry[]): Promise<void> {
  const validKeys = new Set(entries.map((e) => precacheKey(e, deps.origin)));
  await deleteOutdatedCaches(deps.caches);
  await prunePrecache(deps.caches, validKeys);
  await deps.clientsClaim?.();
}

const DEFAULT_NAV_TIMEOUT_MS = 3_000;

type RaceOutcome =
  | { kind: 'response'; response: Response }
  | { kind: 'error'; error: unknown }
  | { kind: 'timeout' };

function raceTimeout(response: Promise<Response>, timeoutMs: number): Promise<RaceOutcome> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve({ kind: 'timeout' }), timeoutMs);
    response.then(
      (res) => {
        clearTimeout(timer);
        resolve({ kind: 'response', response: res });
      },
      (error) => {
        clearTimeout(timer);
        resolve({ kind: 'error', error });
      },
    );
  });
}

function createShell({ origin, caches }: SwDeps, indexEntry: PrecacheEntry | undefined) {
  const shellUrl = `${origin}/index.html`;

  async function match(): Promise<Response | undefined> {
    const hit = await matchIfExists(caches, SHELL_CACHE_NAME, shellUrl);
    if (hit || !indexEntry) return hit;
    return matchIfExists(caches, PRECACHE_NAME, precacheKey(indexEntry, origin));
  }

  async function save(res: Response): Promise<void> {
    try {
      const cache = await caches.open(SHELL_CACHE_NAME);
      await cache.put(shellUrl, res);
    } catch {
    }
  }

  async function refresh(res: Response, waitUntil?: WaitUntil): Promise<void> {
    if (!isCacheableHtml(res)) return;
    const update = save(res.clone());
    if (waitUntil) waitUntil(update);
    else await update;
  }

  return { match, refresh };
}

function createNavigationHandler(deps: SwDeps, indexEntry: PrecacheEntry | undefined) {
  const navTimeoutMs = deps.navTimeoutMs ?? DEFAULT_NAV_TIMEOUT_MS;
  const shell = createShell(deps, indexEntry);

  return async function handleNavigate(request: Request, waitUntil?: WaitUntil): Promise<Response> {
    const network = deps.fetch(request);
    const outcome = await raceTimeout(network, navTimeoutMs);

    if (outcome.kind === 'response' && outcome.response.status < 500) {
      await shell.refresh(outcome.response, waitUntil);
      return outcome.response;
    }

    const cached = await shell.match();
    if (cached) {
      if (outcome.kind === 'timeout') {
        const settle = network.then((res) => shell.refresh(res)).catch(() => {});
        waitUntil?.(settle);
      }
      return cached;
    }
    if (outcome.kind === 'response') return outcome.response;
    if (outcome.kind === 'error') throw outcome.error;
    const res = await network;
    await shell.refresh(res, waitUntil);
    return res;
  };
}

export function createSwHandler(manifest: readonly ManifestItem[], deps: SwDeps) {
  const { origin } = deps;
  const entries = normalizeManifest(manifest, origin);
  const entryByPath = new Map(entries.map((e) => [e.url, e]));
  const handleNavigate = createNavigationHandler(deps, entryByPath.get('/index.html'));

  function handleFetch(request: Request, waitUntil?: WaitUntil): Promise<Response> | null {
    const url = new URL(request.url, origin);
    if (shouldBypass(url, origin, request.method)) return null;
    if (request.mode === 'navigate') return handleNavigate(request, waitUntil);
    if (url.pathname === '/index.html') return null;

    const precached = entryByPath.get(url.pathname);
    if (precached) return cacheFirst(deps, PRECACHE_NAME, precacheKey(precached, origin), request);
    if (url.pathname.startsWith('/assets/')) return cacheFirst(deps, ASSETS_CACHE_NAME, url.href, request);
    return null;
  }

  return {
    handleInstall: () => install(deps, entries),
    handleActivate: () => activate(deps, entries),
    handleFetch,
  };
}
