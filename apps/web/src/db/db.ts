import Dexie, { type Table } from 'dexie';
import type {
  AnyRecord,
  Deadline,
  ExpenseRecord,
  FuelRecord,
  MaintenanceRecord,
  ReminderRule,
  TableName,
  Vehicle,
} from '@car-record/shared';

export interface OutboxEntry {
  seq?: number;
  mutationId: string;
  table: TableName;
  recordId: string;
  record: AnyRecord;
  createdAt: number;
  attempts: number;
  status: 'pending' | 'failed';
  lastError?: string;
}

export interface MetaEntry {
  key: string;
  value: unknown;
}

export class CarDB extends Dexie {
  vehicles!: Table<Vehicle, string>;
  maintenance!: Table<MaintenanceRecord, string>;
  fuel!: Table<FuelRecord, string>;
  expenses!: Table<ExpenseRecord, string>;
  reminderRules!: Table<ReminderRule, string>;
  deadlines!: Table<Deadline, string>;
  outbox!: Table<OutboxEntry, number>;
  meta!: Table<MetaEntry, string>;

  constructor(name = 'car-record') {
    super(name);
    this.version(1).stores({
      vehicles: 'id',
      maintenance: 'id, vehicleId, date',
      fuel: 'id, vehicleId, date',
      expenses: 'id, vehicleId, date',
      reminderRules: 'id, vehicleId',
      deadlines: 'id, vehicleId, dueDate',
      outbox: '++seq, &mutationId, recordId, status',
      photos: 'id, status',
      meta: 'key',
    });
    this.version(2).stores({
      photos: null,
    });
  }

  tableFor<T extends TableName>(table: T): Table<import('@car-record/shared').TableRecordMap[T], string> {
    return this.table(table);
  }
}

export const META_CURSOR = 'cursor';
export const META_CURSOR_ID = 'cursorId';
export const META_LAST_SYNC_AT = 'lastSyncAt';

export function createDb(name?: string): CarDB {
  return new CarDB(name);
}
