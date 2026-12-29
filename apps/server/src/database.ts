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

interface RowSource {
  query(sql: string, params: unknown[]): Promise<{ rows: unknown[] }>;
}

export function queryableFrom(source: RowSource): Queryable {
  return {
    async query<T>(sql: string, params: readonly unknown[] = []) {
      const res = await source.query(sql, params as unknown[]);
      return { rows: res.rows as T[] };
    },
  };
}

function createPool(config: string | pg.PoolConfig, searchPath: string | undefined): pg.Pool {
  const pool = new pg.Pool({
    max: 10,
    ...(typeof config === 'string' ? { connectionString: config } : config),
    types,
  });
  pool.on('error', (err) => console.error('postgres pool error:', err.message));
  if (searchPath) {
    const ident = `"${searchPath.replaceAll('"', '""')}"`;
    pool.on('connect', (client) => void client.query(`SET search_path TO ${ident}`).catch(() => {}));
  }
  return pool;
}

async function rollbackAndRelease(client: pg.PoolClient): Promise<void> {
  try {
    await client.query('ROLLBACK');
    client.release();
  } catch {
    client.release(true);
  }
}

async function runInTransaction<T>(pool: pg.Pool, fn: (tx: Queryable) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(queryableFrom(client));
    await client.query('COMMIT');
    client.release();
    return result;
  } catch (err) {
    await rollbackAndRelease(client);
    throw err;
  }
}

export function createPgDatabase(config: string | pg.PoolConfig, opts: { searchPath?: string } = {}): Database {
  const pool = createPool(config, opts.searchPath);
  let closed: Promise<void> | undefined;
  return {
    ...queryableFrom(pool),
    transaction: (fn) => runInTransaction(pool, fn),
    close() {
      closed ??= pool.end();
      return closed;
    },
  };
}
