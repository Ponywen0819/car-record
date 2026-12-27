import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  confirmSwUpdate,
  hasWaitingUpdate,
  registerServiceWorker,
  SW_UPDATE_EVENT,
} from './registerServiceWorker';

interface FakeWorker extends EventTarget {
  state: ServiceWorkerState;
  postMessage: ReturnType<typeof vi.fn>;
}

interface FakeContainer extends EventTarget {
  controller: object | null;
  register: ReturnType<typeof vi.fn>;
}

function makeWorker(state: ServiceWorkerState = 'installing'): FakeWorker {
  const target = new EventTarget() as FakeWorker;
  target.state = state;
  target.postMessage = vi.fn();
  return target;
}

function fakeSw(opts: { hasController: boolean; waiting?: boolean }) {
  const container = new EventTarget() as FakeContainer;
  const listeners: Record<string, ((e: Event) => void)[]> = {};
  const reg = {
    update: vi.fn(async () => {}),
    addEventListener: vi.fn((type: string, cb: (e: Event) => void) => {
      (listeners[type] ??= []).push(cb);
    }),
    installing: null as FakeWorker | null,
    waiting: (opts.waiting ? makeWorker('installed') : null) as FakeWorker | null,
  };
  Object.assign(container, {
    controller: opts.hasController ? {} : null,
    register: vi.fn(async () => reg),
  });
  return { container, reg, listeners };
}

describe('registerServiceWorker', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('registers /sw.js with root scope', async () => {
    const { container } = fakeSw({ hasController: false });
    await registerServiceWorker({ serviceWorker: container } as unknown as Navigator, () => {});
    expect(container.register).toHaveBeenCalledWith('/sw.js', { scope: '/' });
  });

  it('is a no-op without service worker support (plain HTTP)', async () => {
    await expect(registerServiceWorker({} as Navigator, () => {})).resolves.toBeUndefined();
  });

  it('does not reload on the very first install', async () => {
    const { container } = fakeSw({ hasController: false });
    const reload = vi.fn();
    await registerServiceWorker({ serviceWorker: container } as unknown as Navigator, reload);
    container.dispatchEvent(new Event('controllerchange'));
    expect(reload).not.toHaveBeenCalled();
  });

  it('does not reload when a worker takes control without user confirmation', async () => {
    const { container } = fakeSw({ hasController: true });
    const reload = vi.fn();
    await registerServiceWorker({ serviceWorker: container } as unknown as Navigator, reload);
    container.dispatchEvent(new Event('controllerchange'));
    expect(reload).not.toHaveBeenCalled();
  });

  it('reloads once after the user confirms a waiting update', async () => {
    const { container, reg } = fakeSw({ hasController: true, waiting: true });
    const reload = vi.fn();
    await registerServiceWorker({ serviceWorker: container } as unknown as Navigator, reload);
    expect(confirmSwUpdate()).toBe(true);
    expect(reg.waiting!.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' });
    container.dispatchEvent(new Event('controllerchange'));
    container.dispatchEvent(new Event('controllerchange'));
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('reloads after confirming an update that appeared during the very first session', async () => {
    // hadController is false at registration (first-ever visit), but an update
    // installs and the user confirms it in the same session — the page must still
    // reload, otherwise the old bundle keeps running against a worker that has
    // already purged the chunks it lazy-loads.
    const { container } = fakeSw({ hasController: false, waiting: true });
    const reload = vi.fn();
    await registerServiceWorker({ serviceWorker: container } as unknown as Navigator, reload);
    expect(confirmSwUpdate()).toBe(true);
    container.dispatchEvent(new Event('controllerchange'));
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('hasWaitingUpdate reports whether a worker is waiting right now', async () => {
    const waiting = fakeSw({ hasController: true, waiting: true });
    await registerServiceWorker({ serviceWorker: waiting.container } as unknown as Navigator, () => {});
    expect(hasWaitingUpdate()).toBe(true);
    const idle = fakeSw({ hasController: true });
    await registerServiceWorker({ serviceWorker: idle.container } as unknown as Navigator, () => {});
    expect(hasWaitingUpdate()).toBe(false);
  });

  it('confirmSwUpdate is false without a waiting worker', async () => {
    const { container } = fakeSw({ hasController: true });
    await registerServiceWorker({ serviceWorker: container } as unknown as Navigator, () => {});
    expect(confirmSwUpdate()).toBe(false);
  });

  it('announces an update already waiting at startup', async () => {
    const { container } = fakeSw({ hasController: true, waiting: true });
    const seen = vi.fn();
    window.addEventListener(SW_UPDATE_EVENT, seen);
    try {
      await registerServiceWorker({ serviceWorker: container } as unknown as Navigator, () => {});
      expect(seen).toHaveBeenCalledTimes(1);
    } finally {
      window.removeEventListener(SW_UPDATE_EVENT, seen);
    }
  });

  it('announces an update found while the page is open via installing.statechange (even after >30s)', async () => {
    vi.useFakeTimers();
    const { container, reg, listeners } = fakeSw({ hasController: true });
    const seen = vi.fn();
    window.addEventListener(SW_UPDATE_EVENT, seen);
    try {
      await registerServiceWorker({ serviceWorker: container } as unknown as Navigator, () => {});
      expect(seen).not.toHaveBeenCalled();
      const worker = makeWorker('installing');
      reg.installing = worker;
      listeners['updatefound']![0]!(new Event('updatefound'));
      await vi.advanceTimersByTimeAsync(60_000);
      expect(seen).not.toHaveBeenCalled(); // still installing, even past 30s
      worker.state = 'installed';
      reg.waiting = worker;
      worker.dispatchEvent(new Event('statechange'));
      expect(seen).toHaveBeenCalledTimes(1);
    } finally {
      window.removeEventListener(SW_UPDATE_EVENT, seen);
    }
  });

  it('does not announce on first install (no existing controller) or failed install (redundant)', async () => {
    const { container, reg, listeners } = fakeSw({ hasController: false });
    const seen = vi.fn();
    window.addEventListener(SW_UPDATE_EVENT, seen);
    try {
      await registerServiceWorker({ serviceWorker: container } as unknown as Navigator, () => {});
      const first = makeWorker('installing');
      reg.installing = first;
      listeners['updatefound']![0]!(new Event('updatefound'));
      first.state = 'installed';
      first.dispatchEvent(new Event('statechange'));
      expect(seen).not.toHaveBeenCalled();

      // Failed install with controller
      container.controller = {};
      const failed = makeWorker('installing');
      reg.installing = failed;
      listeners['updatefound']![0]!(new Event('updatefound'));
      failed.state = 'redundant';
      failed.dispatchEvent(new Event('statechange'));
      expect(seen).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener(SW_UPDATE_EVENT, seen);
    }
  });

  it('allows confirming reload even after another tab already activated the waiting worker', async () => {
    const { container, reg } = fakeSw({ hasController: true, waiting: true });
    const reload = vi.fn();
    await registerServiceWorker({ serviceWorker: container } as unknown as Navigator, reload);
    // Another tab confirms SKIP_WAITING: reg.waiting clears and controllerchange fires here.
    reg.waiting = null;
    container.dispatchEvent(new Event('controllerchange'));
    expect(reload).not.toHaveBeenCalled(); // did not interrupt this tab
    expect(hasWaitingUpdate()).toBe(true);
    // User later clicks 立即更新 in this tab -> reloads cleanly.
    expect(confirmSwUpdate()).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
  });
});