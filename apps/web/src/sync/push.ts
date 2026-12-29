import { PUSH_MAX_MUTATIONS, pushResponseSchema, TABLES, type AnyRecord, type PushResult, type TableName } from '@car-record/shared';
import type { CarDB, OutboxEntry } from '../db/db';
import { SyncFailure, type SyncRequest } from './transport';

export interface SyncContext {
  db: CarDB;
  request: SyncRequest;
  now: () => number;
  pullLimit: number;
}

export function recordTables(db: CarDB) {
  return TABLES.map((table) => db.tableFor(table));
}

const isSuperseded = (cached: AnyRecord | undefined, entry: OutboxEntry): boolean =>
  cached !== undefined && cached.updatedAt > entry.record.updatedAt;

export async function hasLocalIntent(db: CarDB, table: TableName, recordId: string): Promise<boolean> {
  const cached = await db.tableFor(table).get(recordId);
  const count = await db.outbox
    .where('recordId')
    .equals(recordId)
    .filter((e) => e.table === table && !(e.status === 'failed' && isSuperseded(cached, e)))
    .count();
  return count > 0;
}

const nextBatch = (db: CarDB, afterSeq: number) =>
  db.outbox
    .where('seq')
    .above(afterSeq)
    .filter((e) => e.status === 'pending')
    .limit(PUSH_MAX_MUTATIONS)
    .toArray();

async function bumpAttempts(db: CarDB, seqs: number[]): Promise<void> {
  await db.outbox
    .where('seq')
    .anyOf(seqs)
    .modify((e) => {
      e.attempts += 1;
    });
}

async function sendBatch(db: CarDB, request: SyncRequest, batch: OutboxEntry[], seqs: number[]): Promise<Response> {
  try {
    return await request('/api/sync/push', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mutations: batch.map((e) => ({ mutationId: e.mutationId, table: e.table, record: e.record })),
      }),
    });
  } catch (err) {
    if (err instanceof SyncFailure && err.retry) await bumpAttempts(db, seqs);
    throw err;
  }
}

async function markBatchFailed(db: CarDB, seqs: number[], res: Response): Promise<void> {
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
}

async function readResults(db: CarDB, res: Response, seqs: number[]): Promise<PushResult[]> {
  const parsed = pushResponseSchema.safeParse(await res.json().catch(() => undefined));
  if (!parsed.success) {
    await bumpAttempts(db, seqs);
    throw new SyncFailure('invalid', 'invalid push response');
  }
  return parsed.data.results;
}

async function adoptServerRev(db: CarDB, entry: OutboxEntry, rev: number): Promise<void> {
  const newer = await db.outbox
    .where('recordId')
    .equals(entry.recordId)
    .filter((e) => e.table === entry.table && e.seq! > entry.seq!)
    .count();
  if (newer > 0) return;
  const table = db.tableFor(entry.table);
  const cached = await table.get(entry.recordId);
  if (cached && (cached.rev === undefined || cached.rev < rev)) {
    await table.update(entry.recordId, { rev });
  }
}

async function applyResult(db: CarDB, entry: OutboxEntry, result: PushResult | undefined): Promise<void> {
  const seq = entry.seq!;
  if (!result) {
    await db.outbox.update(seq, { attempts: entry.attempts + 1 });
  } else if (result.status === 'rejected') {
    await db.outbox.update(seq, {
      status: 'failed',
      attempts: entry.attempts + 1,
      lastError: result.error ?? 'rejected by server',
    });
  } else {
    await db.outbox.delete(seq);
    if (result.rev !== undefined) await adoptServerRev(db, entry, result.rev);
  }
}

async function applyResults(db: CarDB, batch: OutboxEntry[], results: PushResult[]): Promise<void> {
  const byId = new Map(results.map((r) => [r.mutationId, r]));
  await db.transaction('rw', [db.outbox, ...recordTables(db)], async () => {
    for (const entry of batch) await applyResult(db, entry, byId.get(entry.mutationId));
  });
}

export async function push({ db, request }: SyncContext): Promise<void> {
  let afterSeq = 0;
  for (;;) {
    const batch = await nextBatch(db, afterSeq);
    if (batch.length === 0) return;
    const seqs = batch.map((e) => e.seq!);
    afterSeq = seqs[seqs.length - 1]!;

    const res = await sendBatch(db, request, batch, seqs);
    if (!res.ok) {
      await markBatchFailed(db, seqs, res);
      continue;
    }
    await applyResults(db, batch, await readResults(db, res, seqs));
  }
}

async function partitionFailed(db: CarDB) {
  const failed = await db.outbox.where('status').equals('failed').toArray();
  const stale: number[] = [];
  const retry: number[] = [];
  for (const e of failed) {
    const cached = await db.tableFor(e.table).get(e.recordId);
    if (isSuperseded(cached, e)) stale.push(e.seq!);
    else retry.push(e.seq!);
  }
  return { stale, retry };
}

export async function requeueFailed(db: CarDB): Promise<void> {
  await db
    .transaction('rw', [db.outbox, ...recordTables(db)], async () => {
      const { stale, retry } = await partitionFailed(db);
      if (stale.length > 0) await db.outbox.where('seq').anyOf(stale).delete();
      if (retry.length === 0) return;
      await db.outbox.where('seq').anyOf(retry).modify((obj) => {
        obj.status = 'pending';
        delete obj.lastError;
      });
    })
    .catch(() => {});
}
