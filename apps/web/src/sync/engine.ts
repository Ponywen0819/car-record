import { PULL_DEFAULT_LIMIT } from '@car-record/shared';
import { META_LAST_SYNC_AT, type CarDB } from '../db/db';
import { pull } from './pull';
import { push, requeueFailed, type SyncContext } from './push';
import { createScheduler } from './scheduler';
import { createRequest, SyncFailure, type TransportOptions } from './transport';

export { backoffDelay } from './scheduler';

type SyncState = 'idle' | 'syncing' | 'offline' | 'error';

export interface SyncStatus {
  state: SyncState;
  pending: number;
  failed: number;
  lastSyncAt?: number;
  lastError?: string;
}

type Listener = (status: SyncStatus) => void;

type StatusStore = ReturnType<typeof createStatusStore>;

const STATUS_KEYS = ['state', 'pending', 'failed', 'lastSyncAt', 'lastError'] as const;

const sameStatus = (a: SyncStatus, b: SyncStatus): boolean => STATUS_KEYS.every((key) => a[key] === b[key]);

function createStatusStore() {
  let status: SyncStatus = { state: 'idle', pending: 0, failed: 0 };
  const listeners = new Set<Listener>();
  const snapshot = (): SyncStatus => ({ ...status });

  function notify(): void {
    const current = snapshot();
    for (const listener of [...listeners]) {
      try {
        listener(current);
      } catch {
      }
    }
  }

  function set(patch: Partial<SyncStatus>): void {
    const next: SyncStatus = { ...status, ...patch };
    if (next.lastError === undefined) delete next.lastError;
    if (next.lastSyncAt === undefined) delete next.lastSyncAt;
    if (sameStatus(next, status)) return;
    status = next;
    notify();
  }

  function subscribe(listener: Listener): () => void {
    listeners.add(listener);
    listener(snapshot());
    return () => {
      listeners.delete(listener);
    };
  }

  return { snapshot, set, subscribe };
}

async function refreshCounts(db: CarDB, store: StatusStore): Promise<void> {
  try {
    const [pending, failed] = await Promise.all([
      db.outbox.where('status').equals('pending').count(),
      db.outbox.where('status').equals('failed').count(),
    ]);
    const patch: Partial<SyncStatus> = { pending, failed };
    if (store.snapshot().lastSyncAt === undefined) {
      const last = (await db.meta.get(META_LAST_SYNC_AT))?.value;
      if (typeof last === 'number') patch.lastSyncAt = last;
    }
    store.set(patch);
  } catch {
  }
}

export interface SyncEngineOptions extends TransportOptions {
  db: CarDB;
  now?: () => number;
  online?: () => boolean;
  intervalMs?: number;
  debounceMs?: number;
  pullLimit?: number;
}

export interface SyncEngine {
  syncNow(): Promise<SyncStatus>;
  start(): void;
  stop(): void;
  getStatus(): SyncStatus;
  subscribe(listener: (status: SyncStatus) => void): () => void;
  retryFailed(): Promise<SyncStatus>;
}

function defaultOnline(): boolean {
  return typeof navigator === 'undefined' || navigator.onLine !== false;
}

type Scheduler = ReturnType<typeof createScheduler>;

async function runSync(
  ctx: SyncContext,
  status: StatusStore,
  scheduler: Scheduler,
  online: () => boolean,
): Promise<SyncStatus> {
  if (!online()) {
    await refreshCounts(ctx.db, status);
    status.set({ state: 'offline' });
    return status.snapshot();
  }
  try {
    await push(ctx);
    await pull(ctx);
    const at = ctx.now();
    await ctx.db.meta.put({ key: META_LAST_SYNC_AT, value: at });
    scheduler.resetBackoff();
    await refreshCounts(ctx.db, status);
    status.set({ state: 'idle', lastSyncAt: at, lastError: undefined });
  } catch (err) {
    const failure =
      err instanceof SyncFailure ? err : new SyncFailure('invalid', err instanceof Error ? err.message : String(err));
    await refreshCounts(ctx.db, status);
    status.set({ state: failure.state, lastError: failure.message });
    if (failure.retry) scheduler.retryLater();
  }
  return status.snapshot();
}

export function createSyncEngine(options: SyncEngineOptions): SyncEngine {
  const { db, online = defaultOnline, now = () => Date.now(), pullLimit = PULL_DEFAULT_LIMIT } = options;
  const ctx = { db, now, pullLimit, request: createRequest(options) };
  const status = createStatusStore();
  let inFlight: Promise<SyncStatus> | null = null;
  const scheduler = createScheduler(options, {
    sync: () => syncNow(),
    isSyncing: () => inFlight !== null,
    onWrite: () => void refreshCounts(db, status),
    onOffline: () => {
      if (!inFlight) status.set({ state: 'offline' });
    },
  });

  function syncNow(): Promise<SyncStatus> {
    if (inFlight) return inFlight;
    if (online()) status.set({ state: 'syncing' });
    inFlight = runSync(ctx, status, scheduler, online)
      .catch(() => status.snapshot())
      .finally(() => {
        inFlight = null;
        scheduler.runFinished();
      });
    return inFlight;
  }

  return {
    syncNow,
    start: scheduler.start,
    stop: scheduler.stop,
    getStatus: status.snapshot,
    subscribe: status.subscribe,
    async retryFailed() {
      await requeueFailed(db);
      if (inFlight) await inFlight;
      return syncNow();
    },
  };
}
