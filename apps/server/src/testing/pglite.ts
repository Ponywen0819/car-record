import type { PGlite, Transaction } from '@electric-sql/pglite';
import type { Database, Queryable } from '../database';

function wrap(q: PGlite | Transaction): Queryable {
  return {
    async query<T>(sql: string, params: readonly unknown[] = []) {
      const res = await q.query<T>(sql, params as unknown[]);
      return { rows: res.rows };
    },
  };
}

export function pgliteDatabase(pg: PGlite, onClose: () => Promise<void> = async () => {}): Database {
  let closed = false;
  return {
    ...wrap(pg),
    transaction: (fn) => pg.transaction((tx) => fn(wrap(tx))),
    async close() {
      if (closed) return;
      closed = true;
      await onClose();
    },
  };
}
