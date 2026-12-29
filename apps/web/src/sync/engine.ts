import {
  PULL_DEFAULT_LIMIT,
  PUSH_MAX_MUTATIONS,
  pushResponseSchema,
  TABLES,
  type AnyRecord,
  type PushResult,
  type TableName,
} from '@car-record/shared';
import { META_CURSOR, META_CURSOR_ID, META_LAST_SYNC_AT, type CarDB, type OutboxEntry } from '../db/db';
import { localWrites, outboxEntry } from '../db/repository';

export type SyncState = 'idle' | 'syncing' | 'offline' | 'error';

export interface SyncStatus {
  state: SyncState;
  pending: number;
  failed: number;
  lastSyncAt?: number;
  lastError?: string;
}

export interface SyncEngineOptions {
  db: CarDB;
  baseUrl?: string;
  fetch?: typeof fetch;
  getToken?: () => string | undefined;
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

export const DEFAULT_SYNC_INTERVAL_MS = 5 * 60_000;
export const DEFAULT_SYNC_DEBOUNCE_MS = 2_000;
export const BACKOFF_BASE_MS = 1_000;
export const BACKOFF_MAX_MS = 5 * 60_000;
const REQUEST_TIMEOUT_MS = 60_000;

export function backoffDelay(failures: number): number {
  if (failures <= 0) return 0;
  return Math.min(BACKOFF_BASE_MS * 2 ** (failures - 1), BACKOFF_MAX_MS);
}


class SyncFailure extends Error {
  constructor(
    readonly kind: 'network' | 'unauthorized' | 'server' | 'invalid',
    message: string,
  ) {
    super(message);
  }
  get state(): SyncState {
    return this.kind === 'network' ? 'offline' : 'error';
  }
  get retry(): boolean {
    return this.kind === 'network' || this.kind === 'server' || this.kind === 'invalid';
  }
}

const KNOWN_TABLES: ReadonlySet<string> = new Set(TABLES);

function defaultOnline(): boolean {
  return typeof navigator === 'undefined' || navigator.onLine !== false;
}

function sameStatus(a: SyncStatus, b: SyncStatus): boolean {
  return (
    a.state === b.state &&
    a.pending === b.pending &&
    a.failed === b.failed &&
    a.lastSyncAt === b.lastSyncAt &&
    a.lastError === b.lastError
  );
}

export function createSyncEngine(options: SyncEngineOptions): SyncEngine {
  const { db } = options;
  const baseUrl = (options.baseUrl ?? '').replace(/\/+$/, '');
  const doFetch: typeof fetch = options.fetch ?? ((input, init) => globalThis.fetch(input, init));
  const getToken = options.getToken ?? (() => undefined);
  const now = options.now ?? (() => Date.now());
  const online = options.online ?? defaultOnline;
  const intervalMs = options.intervalMs ?? DEFAULT_SYNC_INTERVAL_MS;
  const debounceMs = options.debounceMs ?? DEFAULT_SYNC_DEBOUNCE_MS;
  const pullLimit = options.pullLimit ?? PULL_DEFAULT_LIMIT;
  const recordTables = TABLES.map((t) => db.tableFor(t));

  let status: SyncStatus = { state: 'idle', pending: 0, failed: 0 };
  const listeners = new Set<(s: SyncStatus) => void>();

  let inFlight: Promise<SyncStatus> | null = null;
  let rerunRequested = false;
  let failures = 0;

  let started = false;
  let intervalTimer: ReturnType<typeof setInterval> | null = null;
  let debounceTimer: ReturnType<typeof setTimeout> | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;


  function snapshot(): SyncStatus {
    const s: SyncStatus = { state: status.state, pending: status.pending, failed: status.failed };
    if (status.lastSyncAt !== undefined) s.lastSyncAt = status.lastSyncAt;
    if (status.lastError !== undefined) s.lastError = status.lastError;
    return s;
  }

  function setStatus(patch: Partial<SyncStatus>): void {
    const next: SyncStatus = { ...status, ...patch };
    if (next.lastError === undefined) delete next.lastError;
    if (next.lastSyncAt === undefined) delete next.lastSyncAt;
    if (sameStatus(next, status)) return;
    status = next;
    const snap = snapshot();
    for (const l of [...listeners]) {
      try {
        l(snap);
      } catch {
      }
    }
  }

  async function refreshCounts(): Promise<void> {
    try {
      const [pending, failed] = await Promise.all([
        db.outbox.where('status').equals('pending').count(),
        db.outbox.where('status').equals('failed').count(),
      ]);
      const patch: Partial<SyncStatus> = { pending, failed };
      if (status.lastSyncAt === undefined) {
        const last = (await db.meta.get(META_LAST_SYNC_AT))?.value;
        if (typeof last === 'number') patch.lastSyncAt = last;
      }
      setStatus(patch);
    } catch {
    }
  }


  async function request(path: string, init: RequestInit = {}): Promise<Response> {
    const headers = new Headers(init.headers);
    const token = getToken();
    if (token) headers.set('Authorization', `Bearer ${token}`);
    let res: Response;
    try {
      res = await doFetch(`${baseUrl}${path}`, {
        ...init,
        headers,
        redirect: 'manual',
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (err) {
      throw new SyncFailure('network', err instanceof Error ? err.message : 'network error');
    }
    if (res.type === 'opaqueredirect') throw new SyncFailure('unauthorized', 'login-required');
    if (res.status === 401) throw new SyncFailure('unauthorized', 'unauthorized');
    if (res.status === 408 || res.status === 429 || res.status >= 500) {
      throw new SyncFailure('server', `server error ${res.status}`);
    }
    return res;
  }

  async function readJson(res: Response, what: string): Promise<unknown> {
    try {
      return await res.json();
    } catch {
      throw new SyncFailure('invalid', `invalid ${what} response`);
    }
  }


  async function bumpAttempts(seqs: number[]): Promise<void> {
    await db.outbox
      .where('seq')
      .anyOf(seqs)
      .modify((e) => {
        e.attempts += 1;
      });
  }

  async function push(): Promise<void> {
    let afterSeq = 0;
    for (;;) {
      const batch = await db.outbox
        .where('seq')
        .above(afterSeq)
        .filter((e) => e.status === 'pending')
        .limit(PUSH_MAX_MUTATIONS)
        .toArray();
      if (batch.length === 0) return;
      const seqs = batch.map((e) => e.seq!);
      afterSeq = seqs[seqs.length - 1]!;

      let res: Response;
      try {
        res = await request('/api/sync/push', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mutations: batch.map((e) => ({ mutationId: e.mutationId, table: e.table, record: e.record })),
          }),
        });
      } catch (err) {
        if (err instanceof SyncFailure && err.retry) await bumpAttempts(seqs);
        throw err;
      }

      if (!res.ok) {
        const text = await res.text().catch(() => '');
        const error = `HTTP ${res.status}${text ? `: ${text.slice(0, 200)}` : ''}`;
        await db.outbox
          .where('seq')
          .anyOf(seqs)
          .modify((e) => {
            e.status = 'failed';
            e.attempts += 1;
            e.lastError = error;
          });
        continue;
      }

      const parsed = pushResponseSchema.safeParse(await readJson(res, 'push').catch(async (err) => {
        await bumpAttempts(seqs);
        throw err;
      }));
      if (!parsed.success) {
        await bumpAttempts(seqs);
        throw new SyncFailure('invalid', 'invalid push response');
      }
      await applyPushResults(batch, parsed.data.results);
    }
  }

  async function applyPushResults(batch: OutboxEntry[], results: PushResult[]): Promise<void> {
    const byId = new Map(results.map((r) => [r.mutationId, r]));
    await db.transaction('rw', [db.outbox, ...recordTables], async () => {
      for (const entry of batch) {
        const result = byId.get(entry.mutationId);
        const seq = entry.seq!;
        if (!result) {
          await db.outbox.update(seq, { attempts: entry.attempts + 1 });
          continue;
        }
        if (result.status === 'rejected') {
          await db.outbox.update(seq, {
            status: 'failed',
            attempts: entry.attempts + 1,
            lastError: result.error ?? 'rejected by server',
          });
          continue;
        }
        await db.outbox.delete(seq);
        if (result.rev === undefined) continue;
        const newer = await db.outbox
          .where('recordId')
          .equals(entry.recordId)
          .filter((e) => e.table === entry.table && e.seq! > seq)
          .count();
        if (newer > 0) continue;
        const table = db.tableFor(entry.table);
        const cached = await table.get(entry.recordId);
        if (cached && (cached.rev === undefined || cached.rev < result.rev)) {
          await table.update(entry.recordId, { rev: result.rev });
        }
      }
    });
  }


  interface Page {
    changes: { table: TableName; record: AnyRecord }[];
    cursor: number;
    cursorId: string | undefined;
    hasMore: boolean;
    reset: boolean;
  }

  async function fetchPage(since: number, at: string | undefined): Promise<Page> {
    const query = at === undefined ? '' : `&at=${encodeURIComponent(at)}`;
    const res = await request(`/api/sync/pull?since=${since}&limit=${pullLimit}${query}`);
    if (!res.ok) throw new SyncFailure('invalid', `pull failed: HTTP ${res.status}`);
    const body = (await readJson(res, 'pull')) as Record<string, unknown> | null;
    if (
      !body ||
      !Array.isArray(body.changes) ||
      typeof body.cursor !== 'number' ||
      !Number.isInteger(body.cursor) ||
      typeof body.hasMore !== 'boolean'
    ) {
      throw new SyncFailure('invalid', 'invalid pull response');
    }
    if (body.hasMore && body.cursor <= since) throw new SyncFailure('invalid', 'pull cursor did not advance');
    const changes = (body.changes as { table?: unknown; record?: { id?: unknown } }[]).filter(
      (c) => typeof c?.table === 'string' && KNOWN_TABLES.has(c.table) && typeof c.record?.id === 'string',
    ) as Page['changes'];
    return {
      changes,
      cursor: body.cursor,
      cursorId: typeof body.cursorId === 'string' ? body.cursorId : undefined,
      hasMore: body.hasMore,
      reset: body.reset === true,
    };
  }

  async function hasLocalIntent(table: TableName, recordId: string): Promise<boolean> {
    const count = await db.outbox
      .where('recordId')
      .equals(recordId)
      .filter((e) => e.table === table)
      .count();
    return count > 0;
  }

  async function saveCursor(page: Page): Promise<void> {
    await db.meta.put({ key: META_CURSOR, value: page.cursor });
    await db.meta.put({ key: META_CURSOR_ID, value: page.cursorId });
  }

  async function pull(): Promise<void> {
    const stored = (await db.meta.get(META_CURSOR))?.value;
    let cursor = typeof stored === 'number' && Number.isSafeInteger(stored) && stored >= 0 ? stored : 0;
    const storedId = (await db.meta.get(META_CURSOR_ID))?.value;
    let cursorId = typeof storedId === 'string' ? storedId : undefined;
    for (;;) {
      const page = await fetchPage(cursor, cursorId);
      if (page.reset) return reconcile();

      await db.transaction('rw', [db.outbox, db.meta, ...recordTables], async () => {
        for (const { table: tableName, record } of page.changes) {
          if (await hasLocalIntent(tableName, record.id)) continue;
          const table = db.tableFor(tableName);
          const cached = await table.get(record.id);
          if (cached?.rev !== undefined && typeof record.rev === 'number' && cached.rev > record.rev) continue;
          await table.put(record as never);
        }
        await saveCursor(page);
      });

      if (!page.hasMore) return;
      cursor = page.cursor;
      cursorId = page.cursorId;
    }
  }

  async function reconcile(): Promise<void> {
    const remote = new Map<string, Page['changes'][number]>();
    let page = await fetchPage(0, undefined);
    for (;;) {
      if (page.reset) throw new SyncFailure('invalid', 'server changed during reset');
      for (const change of page.changes) remote.set(`${change.table}:${change.record.id}`, change);
      if (!page.hasMore) break;
      page = await fetchPage(page.cursor, page.cursorId);
    }

    await db.transaction('rw', [db.outbox, db.meta, ...recordTables], async () => {
      for (const tableName of TABLES) {
        for (const cached of await db.tableFor(tableName).toArray()) {
          const server = remote.get(`${tableName}:${cached.id}`)?.record;
          if (server && server.updatedAt >= cached.updatedAt) continue;
          if (await hasLocalIntent(tableName, cached.id)) continue;
          const { rev: _stale, ...record } = cached;
          await db.tableFor(tableName).put(record as never);
          await db.outbox.add(outboxEntry(tableName, record as AnyRecord, now()));
        }
      }
      for (const { table, record } of remote.values()) {
        if (!(await hasLocalIntent(table, record.id))) await db.tableFor(table).put(record as never);
      }
      await saveCursor(page);
    });
    await push();
  }


  async function run(): Promise<SyncStatus> {
    if (!online()) {
      await refreshCounts();
      setStatus({ state: 'offline' });
      return snapshot();
    }
    try {
      await push();
      await pull();
      const at = now();
      await db.meta.put({ key: META_LAST_SYNC_AT, value: at });
      failures = 0;
      clearRetry();
      await refreshCounts();
      setStatus({
        state: 'idle',
        lastSyncAt: at,
        lastError: undefined,
      });
    } catch (err) {
      const failure =
        err instanceof SyncFailure ? err : new SyncFailure('invalid', err instanceof Error ? err.message : String(err));
      await refreshCounts();
      setStatus({ state: failure.state, lastError: failure.message });
      if (failure.retry) {
        failures += 1;
        scheduleRetry();
      }
    }
    return snapshot();
  }

  function syncNow(): Promise<SyncStatus> {
    if (inFlight) return inFlight;
    if (online()) setStatus({ state: 'syncing' });
    const p = run()
      .catch(() => snapshot())
      .finally(() => {
        inFlight = null;
        if (rerunRequested) {
          rerunRequested = false;
          if (started) autoSync();
        }
      });
    inFlight = p;
    return p;
  }


  function autoSync(): void {
    if (!started || retryTimer !== null) return;
    if (inFlight) {
      rerunRequested = true;
      return;
    }
    void syncNow();
  }

  function clearRetry(): void {
    if (retryTimer !== null) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
  }

  function scheduleRetry(): void {
    clearRetry();
    if (!started) return;
    retryTimer = setTimeout(() => {
      retryTimer = null;
      autoSync();
    }, backoffDelay(failures));
  }

  const onOnline = (): void => {
    failures = 0;
    clearRetry();
    autoSync();
  };
  const onOffline = (): void => {
    if (!inFlight) setStatus({ state: 'offline' });
  };
  const onVisibility = (): void => {
    if (typeof document !== 'undefined' && document.visibilityState === 'visible') autoSync();
  };
  const onWrite = (): void => {
    void refreshCounts();
    if (debounceTimer !== null) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      debounceTimer = null;
      autoSync();
    }, debounceMs);
  };

  function start(): void {
    if (started) return;
    started = true;
    if (typeof window !== 'undefined') {
      window.addEventListener('online', onOnline);
      window.addEventListener('offline', onOffline);
    }
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibility);
    localWrites.addEventListener('write', onWrite);
    intervalTimer = setInterval(autoSync, intervalMs);
    autoSync();
  }

  function stop(): void {
    if (!started) return;
    started = false;
    rerunRequested = false;
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    }
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibility);
    localWrites.removeEventListener('write', onWrite);
    if (intervalTimer !== null) clearInterval(intervalTimer);
    intervalTimer = null;
    if (debounceTimer !== null) clearTimeout(debounceTimer);
    debounceTimer = null;
    clearRetry();
  }

  async function retryFailed(): Promise<SyncStatus> {
    try {
      await db.transaction('rw', [db.outbox, ...recordTables], async () => {
        const failed = await db.outbox.where('status').equals('failed').toArray();
        const stale: number[] = [];
        const retry: number[] = [];
        for (const e of failed) {
          const cached = await db.tableFor(e.table).get(e.recordId);
          if (cached && cached.updatedAt > e.record.updatedAt) stale.push(e.seq!);
          else retry.push(e.seq!);
        }
        if (stale.length > 0) await db.outbox.where('seq').anyOf(stale).delete();
        if (retry.length > 0)
          await db.outbox.where('seq').anyOf(retry).modify((obj) => {
            obj.status = 'pending';
            delete obj.lastError;
          });
      });
    } catch {
    }
    if (inFlight) await inFlight;
    return syncNow();
  }

  return {
    syncNow,
    start,
    stop,
    getStatus: snapshot,
    subscribe(listener) {
      listeners.add(listener);
      listener(snapshot());
      return () => {
        listeners.delete(listener);
      };
    },
    retryFailed,
  };
}
