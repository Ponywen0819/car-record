import { createSwHandler, type ManifestItem } from './sw/handler';

interface SwExtendableEvent extends Event {
  waitUntil(promise: Promise<unknown>): void;
}

interface SwFetchEvent extends SwExtendableEvent {
  readonly request: Request;
  respondWith(response: Response | Promise<Response>): void;
}

interface SwGlobal extends EventTarget {
  readonly __WB_MANIFEST: readonly ManifestItem[];
  readonly location: Location;
  readonly caches: CacheStorage;
  readonly clients: { claim(): Promise<void> };
  fetch: typeof fetch;
  skipWaiting(): Promise<void>;
}

const sw = self as unknown as SwGlobal;
// Keep literal `self.__WB_MANIFEST` so workbox-build injectManifest finds the injection point.
const manifest = (self as unknown as SwGlobal).__WB_MANIFEST ?? [];

const handler = createSwHandler(manifest, {
  origin: sw.location.origin,
  caches: sw.caches,
  fetch: (input, init) => (init === undefined ? sw.fetch(input) : sw.fetch(input, init)),
  skipWaiting: () => sw.skipWaiting(),
  clientsClaim: () => sw.clients.claim(),
});

sw.addEventListener('install', (event) => {
  (event as SwExtendableEvent).waitUntil(handler.handleInstall());
});

sw.addEventListener('activate', (event) => {
  (event as SwExtendableEvent).waitUntil(handler.handleActivate());
});

sw.addEventListener('fetch', (event) => {
  const fe = event as SwFetchEvent;
  const response = handler.handleFetch(fe.request, (p) => fe.waitUntil(p));
  if (response) fe.respondWith(response);
});

sw.addEventListener('message', (event) => {
  const data = (event as MessageEvent<{ type?: string } | null>).data;
  if (data?.type === 'SKIP_WAITING') void sw.skipWaiting();
});
