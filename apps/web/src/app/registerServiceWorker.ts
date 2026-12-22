/**
 * Registers the service worker built from src/sw.ts by vite-plugin-pwa (injectManifest):
 * Network-First navigation with offline index.html fallback, Cache-First precached assets.
 * We register it by hand instead of `virtual:pwa-register` because that needs the
 * `workbox-window` package, which is not a dependency of this app.
 *
 * Updates are never applied silently: a new worker installs and waits; when it becomes
 * `waiting` (or already was from a previous session) we fire `SW_UPDATE_EVENT` so the UI
 * can ask the user. Only after `confirmSwUpdate()` — SKIP_WAITING, the worker takes
 * control — does this module reload the page. An activation from elsewhere (another tab,
 * browser lifecycle) must not destroy an open form.
 * Service workers need HTTPS; over plain HTTP this does nothing (SPEC §4.4).
 */

export const SW_UPDATE_EVENT = 'car-record:sw-update';

/** Poll cadence/timeout while a found worker installs (no "ready" event exists). */
const POLL_MS = 250;
const POLL_TIMEOUT_MS = 30_000;

let registration: ServiceWorkerRegistration | null = null;
let confirmed = false;
let pollTimer: ReturnType<typeof setInterval> | undefined;

/**
 * The user confirmed the pending update: tell the waiting worker to take control.
 * The controllerchange handler then reloads this page once.
 */
export function confirmSwUpdate(): boolean {
  const waiting = registration?.waiting;
  if (!waiting) return false;
  confirmed = true;
  waiting.postMessage({ type: 'SKIP_WAITING' });
  return true;
}

/** True when a worker is waiting to take control — an update the user can confirm. */
export function hasWaitingUpdate(): boolean {
  return registration?.waiting != null;
}

export async function registerServiceWorker(
  nav: Navigator = navigator,
  reload: () => void = () => window.location.reload(),
): Promise<void> {
  const sw = nav.serviceWorker;
  if (!sw) return;
  confirmed = false; // a fresh registration means a fresh consent state
  let reloading = false;
  sw.addEventListener('controllerchange', () => {
    // Only reload for an update the user confirmed here; never destroy a form silently.
    // `confirmed` is per-tab and starts false, so a first install (no update to
    // confirm) and an activation caused by another tab both leave it false → no reload.
    if (reloading || !confirmed) return;
    reloading = true;
    reload();
  });
  try {
    const reg = await sw.register('/sw.js', { scope: '/' });
    registration = reg;
    const announce = () => window.dispatchEvent(new Event(SW_UPDATE_EVENT));
    // An update may already be waiting from a previous session.
    if (reg.waiting) announce();
    // Otherwise watch for a new worker and announce once its install finished.
    reg.addEventListener('updatefound', () => {
      if (pollTimer !== undefined) clearInterval(pollTimer);
      const started = Date.now();
      pollTimer = setInterval(() => {
        if (reg.waiting) {
          clearInterval(pollTimer);
          pollTimer = undefined;
          announce();
        } else if (Date.now() - started > POLL_TIMEOUT_MS) {
          clearInterval(pollTimer);
          pollTimer = undefined;
        }
      }, POLL_MS);
    });
    // Check for updates when the app comes back to the foreground.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') void reg.update?.().catch(() => {});
    });
  } catch (e) {
    console.warn('service worker registration failed', e);
  }
}