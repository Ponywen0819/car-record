import pg from 'pg';

export interface Queryable {
  query<T = Record<string, unknown>>(sql: string, params?: readonly unknown[]): Promise<{ rows: T[] }>;
}

export interface Database extends Queryable {
  transaction<T>(fn: (tx: Queryable) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

const INT8_OID = 20;

const types = {
  getTypeParser: ((oid: number, format?: 'text' | 'binary') =>
    oid === INT8_OID ? (v: string) => Number(v) : pg.types.getTypeParser(oid, format)) as typeof pg.types.getTypeParser,
};

export interface PgDatabaseOptions {
  searchPath?: string;
}

export function createPgDatabase(config: string | pg.PoolConfig, opts: PgDatabaseOptions = {}): Database {
  const pool = new pg.Pool({
    max: 10,
    ...(typeof config === 'string' ? { connectionString: config } : config),
    types,
  });
  pool.on('error', (err) => console.error('postgres pool error:', err.message));
  if (opts.searchPath) {
    const ident = `"${opts.searchPath.replaceAll('"', '""')}"`;
    pool.on('connect', (client) => void client.query(`SET search_path TO ${ident}`).catch(() => {}));
  }

  let closed: Promise<void> | undefined;
  return {
    async query<T>(sql: string, params: readonly unknown[] = []) {
      const res = await pool.query(sql, params as unknown[]);
      return { rows: res.rows as T[] };
    },
    async transaction(fn) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const result = await fn({
          async query<T>(sql: string, params: readonly unknown[] = []) {
            const res = await client.query(sql, params as unknown[]);
            return { rows: res.rows as T[] };
          },
        });
        await client.query('COMMIT');
        client.release();
        return result;
      } catch (err) {
        try {
          await client.query('ROLLBACK');
          client.release();
        } catch {
          client.release(true);
        }
        throw err;
      }
    },
    close() {
      closed ??= pool.end();
      return closed;
    },
  };
}
