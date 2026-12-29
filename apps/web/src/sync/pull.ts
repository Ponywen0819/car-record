import { TABLES, type AnyRecord, type TableName } from '@car-record/shared';
import { META_CURSOR, META_CURSOR_ID, type CarDB } from '../db/db';
import { outboxEntry } from '../db/repository';
import { hasLocalIntent, push, recordTables, type SyncContext } from './push';
import { readJson, SyncFailure } from './transport';

interface Change {
  table: TableName;
  record: AnyRecord;
}

interface Page {
  changes: Change[];
  cursor: number;
  cursorId: string | undefined;
  hasMore: boolean;
  reset: boolean;
}

const KNOWN_TABLES: ReadonlySet<string> = new Set(TABLES);

function isKnownChange(change: unknown): change is Change {
  const c = change as { table?: unknown; record?: { id?: unknown } } | null | undefined;
  return typeof c?.table === 'string' && KNOWN_TABLES.has(c.table) && typeof c.record?.id === 'string';
}

async function fetchPage(ctx: SyncContext, since: number, at: string | undefined): Promise<Page> {
  const query = at === undefined ? '' : `&at=${encodeURIComponent(at)}`;
  const res = await ctx.request(`/api/sync/pull?since=${since}&limit=${ctx.pullLimit}${query}`);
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
  return {
    changes: body.changes.filter(isKnownChange),
    cursor: body.cursor,
    cursorId: typeof body.cursorId === 'string' ? body.cursorId : undefined,
    hasMore: body.hasMore,
    reset: body.reset === true,
  };
}

async function readCursor(db: CarDB) {
  const stored = (await db.meta.get(META_CURSOR))?.value;
  const cursor = typeof stored === 'number' && Number.isSafeInteger(stored) && stored >= 0 ? stored : 0;
  const storedId = (await db.meta.get(META_CURSOR_ID))?.value;
  return { cursor, cursorId: typeof storedId === 'string' ? storedId : undefined };
}

async function saveCursor(db: CarDB, page: Page): Promise<void> {
  await db.meta.put({ key: META_CURSOR, value: page.cursor });
  await db.meta.put({ key: META_CURSOR_ID, value: page.cursorId });
}

async function applyChange(db: CarDB, { table: tableName, record }: Change): Promise<void> {
  if (await hasLocalIntent(db, tableName, record.id)) return;
  const table = db.tableFor(tableName);
  const cached = await table.get(record.id);
  if (cached?.rev !== undefined && typeof record.rev === 'number' && cached.rev > record.rev) return;
  await table.put(record as never);
}

async function applyPage(db: CarDB, page: Page): Promise<void> {
  await db.transaction('rw', [db.outbox, db.meta, ...recordTables(db)], async () => {
    for (const change of page.changes) await applyChange(db, change);
    await saveCursor(db, page);
  });
}

async function downloadAll(ctx: SyncContext) {
  const remote = new Map<string, Change>();
  let page = await fetchPage(ctx, 0, undefined);
  for (;;) {
    if (page.reset) throw new SyncFailure('invalid', 'server changed during reset');
    for (const change of page.changes) remote.set(`${change.table}:${change.record.id}`, change);
    if (!page.hasMore) return { remote, lastPage: page };
    page = await fetchPage(ctx, page.cursor, page.cursorId);
  }
}

async function requeueNewerLocal({ db, now }: SyncContext, remote: Map<string, Change>): Promise<void> {
  for (const tableName of TABLES) {
    for (const cached of await db.tableFor(tableName).toArray()) {
      const server = remote.get(`${tableName}:${cached.id}`)?.record;
      if (server && server.updatedAt >= cached.updatedAt) continue;
      if (await hasLocalIntent(db, tableName, cached.id)) continue;
      const { rev: _stale, ...record } = cached;
      await db.tableFor(tableName).put(record as never);
      await db.outbox.add(outboxEntry(tableName, record as AnyRecord, now()));
    }
  }
}

async function applySnapshot(db: CarDB, remote: Map<string, Change>): Promise<void> {
  for (const { table, record } of remote.values()) {
    if (!(await hasLocalIntent(db, table, record.id))) await db.tableFor(table).put(record as never);
  }
}

async function reconcile(ctx: SyncContext): Promise<void> {
  const { db } = ctx;
  const { remote, lastPage } = await downloadAll(ctx);
  await db.transaction('rw', [db.outbox, db.meta, ...recordTables(db)], async () => {
    await requeueNewerLocal(ctx, remote);
    await applySnapshot(db, remote);
    await saveCursor(db, lastPage);
  });
  await push(ctx);
}

export async function pull(ctx: SyncContext): Promise<void> {
  let { cursor, cursorId } = await readCursor(ctx.db);
  for (;;) {
    const page = await fetchPage(ctx, cursor, cursorId);
    if (page.reset) return reconcile(ctx);
    await applyPage(ctx.db, page);
    if (!page.hasMore) return;
    cursor = page.cursor;
    cursorId = page.cursorId;
  }
}
