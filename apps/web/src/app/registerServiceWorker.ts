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

let registration: ServiceWorkerRegistration | null = null;
let confirmed = false;
let activatedWhileOpen = false;
let reloadFn: (() => void) | null = null;
let removeVisibilityListener: (() => void) | null = null;

/**
 * The user confirmed the pending update: tell the waiting worker to take control.
 * The controllerchange handler then reloads this page once.
 * If another tab already activated the waiting worker while this tab stayed open,
 * reload immediately so this tab doesn't stay stuck on stale JS.
 */
export function confirmSwUpdate(): boolean {
  const waiting = registration?.waiting;
  if (waiting) {
    confirmed = true;
    waiting.postMessage({ type: 'SKIP_WAITING' });
    return true;
  }
  if (activatedWhileOpen) {
    confirmed = true;
    activatedWhileOpen = false;
    reloadFn?.();
    return true;
  }
  return false;
}

/** True when a worker is waiting to take control (or was activated by another tab). */
export function hasWaitingUpdate(): boolean {
  return registration?.waiting != null || activatedWhileOpen;
}

export async function registerServiceWorker(
  nav: Navigator = navigator,
  reload: () => void = () => window.location.reload(),
): Promise<void> {
  const sw = nav.serviceWorker;
  if (!sw) return;
  confirmed = false; // a fresh registration means a fresh consent state
  activatedWhileOpen = false;
  reloadFn = reload;
  removeVisibilityListener?.();
  removeVisibilityListener = null;

  const hadController = sw.controller != null;
  let reloading = false;
  sw.addEventListener('controllerchange', () => {
    // Only reload for an update the user confirmed here; never destroy a form silently.
    // `confirmed` is per-tab and starts false, so a first install (no update to
    // confirm) and an activation caused by another tab both leave it false → no reload.
    if (reloading) return;
    if (!confirmed) {
      if (hadController) activatedWhileOpen = true;
      return;
    }
    reloading = true;
    activatedWhileOpen = false;
    reload();
  });
  try {
    const reg = await sw.register('/sw.js', { scope: '/' });
    registration = reg;
    const announce = () => window.dispatchEvent(new Event(SW_UPDATE_EVENT));
    // An update may already be waiting from a previous session.
    if (reg.waiting) announce();
    // Watch installing workers via statechange (works on slow networks, never leaks timers).
    reg.addEventListener('updatefound', () => {
      const installing = reg.installing;
      if (!installing) return;
      const onState = () => {
        if (installing.state === 'installed' && sw.controller) {
          announce();
        }
      };
      if (installing.state === 'installed') onState();
      else installing.addEventListener('statechange', onState);
    });
    // Check for updates when the app comes back to the foreground.
    const onVisibility = () => {
      if (document.visibilityState === 'visible') void reg.update?.().catch(() => {});
    };
    document.addEventListener('visibilitychange', onVisibility);
    removeVisibilityListener = () => document.removeEventListener('visibilitychange', onVisibility);
  } catch (e) {
    console.warn('service worker registration failed', e);
  }
}