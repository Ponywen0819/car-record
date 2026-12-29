import type { PGlite } from '@electric-sql/pglite';
import { queryableFrom, type Database } from '../database';

export function pgliteDatabase(pg: PGlite): Database {
  return {
    ...queryableFrom(pg),
    transaction: (fn) => pg.transaction((tx) => fn(queryableFrom(tx))),
    close: async () => {},
  };
}
