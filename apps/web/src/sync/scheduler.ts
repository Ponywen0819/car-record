import { localWrites } from '../db/repository';

const BACKOFF_BASE_MS = 1_000;
const BACKOFF_MAX_MS = 5 * 60_000;
const DEFAULT_SYNC_INTERVAL_MS = 5 * 60_000;
const DEFAULT_SYNC_DEBOUNCE_MS = 2_000;

export function backoffDelay(failures: number): number {
  if (failures <= 0) return 0;
  return Math.min(BACKOFF_BASE_MS * 2 ** (failures - 1), BACKOFF_MAX_MS);
}

interface Timing {
  intervalMs?: number;
  debounceMs?: number;
}

interface SchedulerHooks {
  sync: () => Promise<unknown>;
  isSyncing: () => boolean;
  onWrite: () => void;
  onOffline: () => void;
}

function createTimer(action: () => void) {
  let id: ReturnType<typeof setTimeout> | null = null;
  const cancel = (): void => {
    if (id !== null) clearTimeout(id);
    id = null;
  };
  const restart = (delayMs: number): void => {
    cancel();
    id = setTimeout(() => {
      id = null;
      action();
    }, delayMs);
  };
  return { restart, cancel, isPending: () => id !== null };
}

interface Triggers {
  onOnline: () => void;
  onOffline: () => void;
  onActive: () => void;
  onWrite: () => void;
  intervalMs: number;
}

function watch({ onOnline, onOffline, onActive, onWrite, intervalMs }: Triggers): () => void {
  const win = typeof window !== 'undefined' ? window : undefined;
  const doc = typeof document !== 'undefined' ? document : undefined;
  const onVisibility = (): void => {
    if (doc?.visibilityState === 'visible') onActive();
  };
  const bindings: [EventTarget | undefined, string, () => void][] = [
    [win, 'online', onOnline],
    [win, 'offline', onOffline],
    [doc, 'visibilitychange', onVisibility],
    [localWrites, 'write', onWrite],
  ];
  for (const [target, type, listener] of bindings) target?.addEventListener(type, listener);
  const interval = setInterval(onActive, intervalMs);
  return () => {
    for (const [target, type, listener] of bindings) target?.removeEventListener(type, listener);
    clearInterval(interval);
  };
}

function createGate({ isSyncing, sync }: SchedulerHooks, isStarted: () => boolean) {
  let rerunRequested = false;
  let failures = 0;
  const retry = createTimer(() => trigger());

  function trigger(): void {
    if (!isStarted() || retry.isPending()) return;
    if (isSyncing()) rerunRequested = true;
    else void sync();
  }
  const forget = (): void => {
    rerunRequested = false;
    retry.cancel();
  };
  const runFinished = (): void => {
    if (!rerunRequested) return;
    rerunRequested = false;
    trigger();
  };
  const resetBackoff = (): void => {
    failures = 0;
    retry.cancel();
  };
  const retryLater = (): void => {
    failures += 1;
    retry.cancel();
    if (isStarted()) retry.restart(backoffDelay(failures));
  };
  return { trigger, forget, runFinished, resetBackoff, retryLater };
}

export function createScheduler(timing: Timing, hooks: SchedulerHooks) {
  const { intervalMs = DEFAULT_SYNC_INTERVAL_MS, debounceMs = DEFAULT_SYNC_DEBOUNCE_MS } = timing;
  let teardown: (() => void) | null = null;
  const gate = createGate(hooks, () => teardown !== null);
  const debounce = createTimer(gate.trigger);

  const triggers: Triggers = {
    onOnline: () => {
      gate.resetBackoff();
      gate.trigger();
    },
    onOffline: hooks.onOffline,
    onActive: gate.trigger,
    onWrite: () => {
      hooks.onWrite();
      debounce.restart(debounceMs);
    },
    intervalMs,
  };

  return {
    start(): void {
      if (teardown) return;
      teardown = watch(triggers);
      gate.trigger();
    },
    stop(): void {
      if (!teardown) return;
      teardown();
      teardown = null;
      gate.forget();
      debounce.cancel();
    },
    resetBackoff: gate.resetBackoff,
    retryLater: gate.retryLater,
    runFinished: gate.runFinished,
  };
}
