import crypto from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import pg from 'pg';
import { createPgDatabase, type Database } from '../database';
import { pgliteDatabase } from './pglite';

export interface TestDatabase {
  kind: 'pglite' | 'postgres';
  schema: string;
  open(): Promise<Database>;
  dispose(): Promise<void>;
}

let sharedPglite: Promise<PGlite> | undefined;

function getPglite(): Promise<PGlite> {
  sharedPglite ??= PGlite.create({ parsers: { 20: Number } });
  return sharedPglite;
}

export async function closeSharedPglite(): Promise<void> {
  const p = sharedPglite;
  sharedPglite = undefined;
  if (p) await (await p).close();
}

export async function createTestDatabase(): Promise<TestDatabase> {
  const schema = `t_${crypto.randomBytes(8).toString('hex')}`;
  const url = process.env.TEST_DATABASE_URL;
  const handles: Database[] = [];

  if (url) {
    const admin = new pg.Pool({ connectionString: url, max: 1 });
    await admin.query(`CREATE SCHEMA "${schema}"`);
    return {
      kind: 'postgres',
      schema,
      async open() {
        const db = createPgDatabase(url, { searchPath: schema });
        handles.push(db);
        return db;
      },
      async dispose() {
        for (const h of handles) await h.close();
        try {
          await admin.query(`DROP SCHEMA "${schema}" CASCADE`);
        } finally {
          await admin.end();
        }
      },
    };
  }

  const lite = await getPglite();
  await lite.exec(`CREATE SCHEMA "${schema}"`);
  return {
    kind: 'pglite',
    schema,
    async open() {
      await lite.exec(`SET search_path TO "${schema}"`);
      const db = pgliteDatabase(lite);
      handles.push(db);
      return db;
    },
    async dispose() {
      for (const h of handles) await h.close();
      await lite.exec(`DROP SCHEMA "${schema}" CASCADE; SET search_path TO public`);
    },
  };
}
