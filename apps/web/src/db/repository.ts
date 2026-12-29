import { recordSchemas, TABLES, uuidv7 } from '@car-record/shared';
import type { AnyRecord, TableName, TableRecordMap } from '@car-record/shared';
import type { CarDB, OutboxEntry } from './db';

export const localWrites: EventTarget = new EventTarget();

export type Draft<T extends TableName> = Omit<TableRecordMap[T], 'id' | 'createdAt' | 'updatedAt' | 'rev'> & {
  id?: string;
  createdAt?: number;
};

const DATED_TABLES: ReadonlySet<TableName> = new Set<TableName>(['maintenance', 'fuel', 'expenses']);

function notifyWrite(): void {
  localWrites.dispatchEvent(new Event('write'));
}

function withoutRev<R extends object>(record: R): Omit<R, 'rev'> {
  const { rev: _rev, ...rest } = record as R & { rev?: unknown };
  return rest;
}

function validate<T extends TableName>(table: T, record: object): TableRecordMap[T] {
  const schema = recordSchemas[table] as unknown as { parse(v: unknown): TableRecordMap[T] };
  return schema.parse(withoutRev(record));
}

export function outboxEntry(table: TableName, record: AnyRecord, now: number): OutboxEntry {
  return {
    mutationId: uuidv7(now),
    table,
    recordId: record.id,
    record,
    createdAt: now,
    attempts: 0,
    status: 'pending',
  };
}

function cacheCopy<T extends TableName>(record: TableRecordMap[T], rev: number | undefined): TableRecordMap[T] {
  return rev === undefined ? record : { ...record, rev };
}

async function writeInTx<T extends TableName>(
  db: CarDB,
  table: T,
  record: TableRecordMap[T],
  now: number,
): Promise<TableRecordMap[T]> {
  const t = db.tableFor(table);
  const cached = await t.get(record.id);
  const stored = cacheCopy(record, cached?.rev);
  await t.put(stored);
  await db.outbox
    .where('recordId')
    .equals(record.id)
    .filter((e) => e.table === table)
    .delete();
  await db.outbox.add(outboxEntry(table, record, now));
  return stored;
}

export async function saveRecord<T extends TableName>(
  db: CarDB,
  table: T,
  draft: Draft<T>,
  now: number = Date.now(),
): Promise<TableRecordMap[T]> {
  const record = validate(table, {
    ...draft,
    id: draft.id ?? uuidv7(now),
    createdAt: draft.createdAt ?? now,
    updatedAt: now,
  });
  const stored = await db.transaction('rw', [db.tableFor(table), db.outbox], () =>
    writeInTx(db, table, record, now),
  );
  notifyWrite();
  return stored;
}

async function mutateExisting<T extends TableName>(
  db: CarDB,
  table: T,
  id: string,
  now: number,
  change: (record: TableRecordMap[T]) => object,
): Promise<TableRecordMap[T]> {
  const t = db.tableFor(table);
  const stored = await db.transaction('rw', [t, db.outbox], async () => {
    const cached = await t.get(id);
    if (!cached) throw new Error(`${table} record not found: ${id}`);
    const record = validate(table, { ...change(cached), updatedAt: now });
    return writeInTx(db, table, record, now);
  });
  notifyWrite();
  return stored;
}

export async function softDelete<T extends TableName>(
  db: CarDB,
  table: T,
  id: string,
  now: number = Date.now(),
): Promise<TableRecordMap[T]> {
  return mutateExisting(db, table, id, now, (r) => ({ ...r, deletedAt: now }));
}

export async function restoreRecord<T extends TableName>(
  db: CarDB,
  table: T,
  id: string,
  now: number = Date.now(),
): Promise<TableRecordMap[T]> {
  return mutateExisting(db, table, id, now, (r) => {
    const { deletedAt: _deletedAt, ...rest } = r as TableRecordMap[T] & { deletedAt?: number };
    return rest;
  });
}

export async function getRecord<T extends TableName>(
  db: CarDB,
  table: T,
  id: string,
): Promise<TableRecordMap[T] | undefined> {
  return db.tableFor(table).get(id);
}

export async function listActive<T extends TableName>(
  db: CarDB,
  table: T,
  vehicleId?: string,
): Promise<TableRecordMap[T][]> {
  const t = db.tableFor(table);
  const scoped = vehicleId !== undefined && table !== 'vehicles';
  const rows = scoped ? await t.where('vehicleId').equals(vehicleId).toArray() : await t.toArray();
  const active = rows.filter((r) => r.deletedAt === undefined || r.deletedAt === null);
  if (DATED_TABLES.has(table)) {
    type Dated = { date: string; createdAt: number };
    return active.sort((a, b) => {
      const x = a as unknown as Dated;
      const y = b as unknown as Dated;
      if (x.date !== y.date) return x.date < y.date ? 1 : -1;
      return y.createdAt - x.createdAt;
    });
  }
  return active.sort((a, b) => a.createdAt - b.createdAt);
}

export async function importRecords(
  db: CarDB,
  tables: Partial<{ [T in TableName]: TableRecordMap[T][] }>,
  now: number = Date.now(),
): Promise<number> {
  const items: { table: TableName; record: AnyRecord }[] = [];
  for (const table of TABLES) {
    for (const raw of tables[table] ?? []) {
      items.push({ table, record: validate(table, raw) });
    }
  }
  if (items.length === 0) return 0;

  const touched = [...new Set(items.map((i) => i.table))].map((t) => db.tableFor(t));
  await db.transaction('rw', [...touched, db.outbox], async () => {
    for (const { table, record } of items) {
      await writeInTx(db, table, record as TableRecordMap[typeof table], now);
    }
  });
  notifyWrite();
  return items.length;
}

export async function saveVehicleWithRules(
  db: CarDB,
  vehicleDraft: Draft<'vehicles'>,
  buildRules: (vehicle: TableRecordMap['vehicles']) => Draft<'reminderRules'>[],
  now: number = Date.now(),
): Promise<TableRecordMap['vehicles']> {
  const vehicle = validate('vehicles', {
    ...vehicleDraft,
    id: vehicleDraft.id ?? uuidv7(now),
    createdAt: vehicleDraft.createdAt ?? now,
    updatedAt: now,
  });
  const rules = buildRules(vehicle).map((r) =>
    validate('reminderRules', {
      ...r,
      id: r.id ?? uuidv7(now),
      createdAt: r.createdAt ?? now,
      updatedAt: now,
    }),
  );
  const stored = await db.transaction('rw', [db.vehicles, db.reminderRules, db.outbox], async () => {
    const saved = await writeInTx(db, 'vehicles', vehicle, now);
    for (const rule of rules) {
      await writeInTx(db, 'reminderRules', rule, now);
    }
    return saved;
  });
  notifyWrite();
  return stored;
}

const INVOICE_TABLES = ['fuel', 'maintenance', 'expenses'] as const;
export type InvoiceTable = (typeof INVOICE_TABLES)[number];

export async function findInvoiceDuplicate(
  db: CarDB,
  invoiceNumber: string,
  excludeId?: string,
): Promise<{ table: InvoiceTable; record: TableRecordMap[InvoiceTable] } | undefined> {
  if (!invoiceNumber) return undefined;
  const activeVehicles = await listActive(db, 'vehicles');
  const activeVehicleIds = new Set(activeVehicles.map((v) => v.id));
  for (const table of INVOICE_TABLES) {
    const rows = await listActive(db, table);
    const match = rows.find(
      (r) =>
        r.id !== excludeId &&
        r.invoiceNumber === invoiceNumber &&
        activeVehicleIds.has(r.vehicleId),
    );
    if (match) return { table, record: match };
  }
  return undefined;
}
