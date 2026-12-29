
export const SW_UPDATE_EVENT = 'car-record:sw-update';

let registration: ServiceWorkerRegistration | null = null;
let confirmed = false;
let activatedWhileOpen = false;
let reloadFn: (() => void) | null = null;
let removeVisibilityListener: (() => void) | null = null;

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

export function hasWaitingUpdate(): boolean {
  return registration?.waiting != null || activatedWhileOpen;
}

function watchForUpdates(reg: ServiceWorkerRegistration, sw: ServiceWorkerContainer): void {
  const announce = () => window.dispatchEvent(new Event(SW_UPDATE_EVENT));
  if (reg.waiting) announce();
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
  const onVisibility = () => {
    if (document.visibilityState === 'visible') void reg.update?.().catch(() => {});
  };
  document.addEventListener('visibilitychange', onVisibility);
  removeVisibilityListener = () => document.removeEventListener('visibilitychange', onVisibility);
}

export async function registerServiceWorker(
  nav: Navigator = navigator,
  reload: () => void = () => window.location.reload(),
): Promise<void> {
  const sw = nav.serviceWorker;
  if (!sw) return;
  confirmed = false;
  activatedWhileOpen = false;
  reloadFn = reload;
  removeVisibilityListener?.();
  removeVisibilityListener = null;

  const hadController = sw.controller != null;
  let reloading = false;
  sw.addEventListener('controllerchange', () => {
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
    watchForUpdates(reg, sw);
  } catch (e) {
    console.warn('service worker registration failed', e);
  }
}