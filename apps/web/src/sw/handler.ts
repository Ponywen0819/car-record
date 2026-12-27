export const PRECACHE_NAME = 'car-record-precache-v1';
export const SHELL_CACHE_NAME = 'car-record-shell-v1';
export const ASSETS_CACHE_NAME = 'car-record-assets-v1';
export const DEFAULT_NAV_TIMEOUT_MS = 3_000;

const INDEX_PATH = '/index.html';
const BYPASS_PREFIXES = ['/api', '/cdn-cgi', '/healthz'] as const;

export interface PrecacheEntry {
  url: string;
  revision: string | null;
}

export type ManifestItem = string | PrecacheEntry;

export interface SwDeps {
  origin: string;
  caches: CacheStorage;
  fetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
  /** Must never be called by handleInstall — activation is user-gated via SKIP_WAITING (see sw.ts). */
  skipWaiting?: () => Promise<void> | void;
  clientsClaim?: () => Promise<void> | void;
  navTimeoutMs?: number;
}

export interface SwHandler {
  handleInstall(): Promise<void>;
  handleActivate(): Promise<void>;
  /** Returns a response promise if intercepted, or null for Network-Only pass-through. */
  handleFetch(request: Request, waitUntil?: (p: Promise<unknown>) => void): Promise<Response> | null;
}

export function shouldBypass(url: URL, origin: string, method: string): boolean {
  if (method !== 'GET') return true;
  if (url.origin !== origin) return true;
  return BYPASS_PREFIXES.some((prefix) => url.pathname === prefix || url.pathname.startsWith(`${prefix}/`));
}

export function isCacheableResponse(res: Response): boolean {
  return res.status === 200 && res.type === 'basic' && !res.redirected;
}

export function isCacheableHtml(res: Response): boolean {
  if (!isCacheableResponse(res)) return false;
  return (res.headers.get('content-type') ?? '').toLowerCase().includes('text/html');
}

export function normalizeManifest(entries: readonly ManifestItem[], origin: string): PrecacheEntry[] {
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

export function precacheKey(entry: PrecacheEntry, origin: string): string {
  const base = `${origin}${entry.url}`;
  return entry.revision !== null ? `${base}?__WB_REVISION__=${encodeURIComponent(entry.revision)}` : base;
}

export function createSwHandler(manifest: readonly ManifestItem[], deps: SwDeps): SwHandler {
  const { origin, caches } = deps;
  const navTimeoutMs = deps.navTimeoutMs ?? DEFAULT_NAV_TIMEOUT_MS;
  const entries = normalizeManifest(manifest, origin);
  const entryByPath = new Map(entries.map((e) => [e.url, e]));
  const validPrecacheKeys = new Set(entries.map((e) => precacheKey(e, origin)));
  const shellUrl = `${origin}${INDEX_PATH}`;

  async function matchShell(): Promise<Response | undefined> {
    if (await caches.has(SHELL_CACHE_NAME)) {
      const hit = await (await caches.open(SHELL_CACHE_NAME)).match(shellUrl);
      if (hit) return hit;
    }
    const indexEntry = entryByPath.get(INDEX_PATH);
    if (indexEntry && (await caches.has(PRECACHE_NAME))) {
      return (await caches.open(PRECACHE_NAME)).match(precacheKey(indexEntry, origin));
    }
    return undefined;
  }

  async function saveShell(res: Response): Promise<void> {
    try {
      const cache = await caches.open(SHELL_CACHE_NAME);
      await cache.put(shellUrl, res);
    } catch {
      // Cache write errors (e.g. storage quota) must never break navigation.
    }
  }

  async function handleInstall(): Promise<void> {
    const cache = await caches.open(PRECACHE_NAME);
    await Promise.all(
      entries.map(async (entry) => {
        const key = precacheKey(entry, origin);
        if (await cache.match(key)) return;
        const req = entry.revision !== null
          ? new Request(`${origin}${entry.url}`, { cache: 'reload' })
          : new Request(`${origin}${entry.url}`);
        const res = await deps.fetch(req);
        if (!isCacheableResponse(res)) {
          throw new Error(`Precache failed for ${entry.url}: status=${res.status} type=${res.type}`);
        }
        await cache.put(key, res);
      }),
    );
    // No skipWaiting here on purpose: the new worker must wait so an open page is never
    // reloaded under the user. Activation happens via the SKIP_WAITING message (sw.ts)
    // after the user confirms the update prompt (registerServiceWorker.confirmSwUpdate).
  }

  async function handleActivate(): Promise<void> {
    const names = await caches.keys();
    for (const name of names) {
      if (name === SHELL_CACHE_NAME || name === ASSETS_CACHE_NAME) {
        await caches.delete(name);
      } else if (name !== PRECACHE_NAME && (name.startsWith('workbox-') || name.startsWith('car-record-'))) {
        await caches.delete(name);
      }
    }
    if (await caches.has(PRECACHE_NAME)) {
      const cache = await caches.open(PRECACHE_NAME);
      const cachedRequests = await cache.keys();
      for (const req of cachedRequests) {
        if (!validPrecacheKeys.has(req.url)) {
          await cache.delete(req);
        }
      }
    }
    await deps.clientsClaim?.();
  }

  async function handleNavigate(
    request: Request,
    waitUntil?: (p: Promise<unknown>) => void,
  ): Promise<Response> {
    // Forward the original Request untouched (no init argument) so mode:'navigate' and
    // redirect:'manual' are preserved — a 302 from an auth proxy arrives as opaqueredirect
    // and lets the browser perform the full-page redirect naturally.
    const networkPromise = deps.fetch(request);

    type RaceOutcome =
      | { kind: 'response'; response: Response }
      | { kind: 'error'; error: unknown }
      | { kind: 'timeout' };

    let timer: ReturnType<typeof setTimeout> | undefined;
    const outcome = await new Promise<RaceOutcome>((resolve) => {
      timer = setTimeout(() => resolve({ kind: 'timeout' }), navTimeoutMs);
      networkPromise.then(
        (response) => {
          clearTimeout(timer);
          resolve({ kind: 'response', response });
        },
        (error) => {
          clearTimeout(timer);
          resolve({ kind: 'error', error });
        },
      );
    });

    // 5xx = the gateway is up but the server isn't: same as offline, so fall through to the cache.
    const serverDown = outcome.kind === 'response' && outcome.response.status >= 500;
    if (outcome.kind === 'response' && !serverDown) {
      if (isCacheableHtml(outcome.response)) {
        const update = saveShell(outcome.response.clone());
        if (waitUntil) waitUntil(update);
        else await update;
      }
      return outcome.response;
    }

    const cached = await matchShell();
    if (outcome.kind === 'timeout') {
      if (cached) {
        // Keep the in-flight request attached so late rejections are caught and late 200 HTML refreshes cache.
        const settle = networkPromise
          .then((res) => (isCacheableHtml(res) ? saveShell(res.clone()) : undefined))
          .catch(() => {});
        waitUntil?.(settle);
        return cached;
      }
      // Nothing cached yet: wait for the network response instead of failing.
      const res = await networkPromise;
      if (isCacheableHtml(res)) {
        const update = saveShell(res.clone());
        if (waitUntil) waitUntil(update);
        else await update;
      }
      return res;
    }

    if (cached) return cached;
    if (outcome.kind === 'response') return outcome.response;
    throw outcome.error;
  }

  async function handlePrecachedAsset(entry: PrecacheEntry, request: Request): Promise<Response> {
    const key = precacheKey(entry, origin);
    if (await caches.has(PRECACHE_NAME)) {
      const hit = await (await caches.open(PRECACHE_NAME)).match(key);
      if (hit) return hit;
    }
    const res = await deps.fetch(request);
    if (isCacheableResponse(res)) {
      try {
        await (await caches.open(PRECACHE_NAME)).put(key, res.clone());
      } catch {
        // Ignore storage write errors.
      }
    }
    return res;
  }

  async function handleHashedAsset(url: URL, request: Request): Promise<Response> {
    if (await caches.has(ASSETS_CACHE_NAME)) {
      const hit = await (await caches.open(ASSETS_CACHE_NAME)).match(url.href);
      if (hit) return hit;
    }
    const res = await deps.fetch(request);
    if (isCacheableResponse(res)) {
      try {
        await (await caches.open(ASSETS_CACHE_NAME)).put(url.href, res.clone());
      } catch {
        // Ignore storage write errors.
      }
    }
    return res;
  }

  function handleFetch(
    request: Request,
    waitUntil?: (p: Promise<unknown>) => void,
  ): Promise<Response> | null {
    const url = new URL(request.url, origin);
    if (shouldBypass(url, origin, request.method)) return null;

    if (request.mode === 'navigate') {
      return handleNavigate(request, waitUntil);
    }

    // Never serve index.html Cache-First for non-navigate requests.
    if (url.pathname === INDEX_PATH) return null;

    const precached = entryByPath.get(url.pathname);
    if (precached) {
      return handlePrecachedAsset(precached, request);
    }

    if (url.pathname.startsWith('/assets/')) {
      return handleHashedAsset(url, request);
    }

    return null;
  }

  return { handleInstall, handleActivate, handleFetch };
}
