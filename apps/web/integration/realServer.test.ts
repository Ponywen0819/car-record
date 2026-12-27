import 'fake-indexeddb/auto';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { uuidv7 } from '@car-record/shared';
import { createApp, type ServerApp } from '../../server/src/app';
import { closeSharedPglite, createTestDatabase, type TestDatabase } from '../../server/src/testing/testDatabase';
import { createDb, type CarDB } from '../src/db/db';
import { getRecord, listActive, saveRecord, softDelete } from '../src/db/repository';
import { createSyncEngine, type SyncEngine } from '../src/sync/engine';

interface Device {
  db: CarDB;
  engine: SyncEngine;
}

let testDb: TestDatabase;
let server: ServerApp;
let online = true;
const devices: CarDB[] = [];

async function startServer(apiToken?: string): Promise<ServerApp> {
  return createApp({ apiToken, database: await testDb.open() });
}

/** fetch → in-process Hono app; throws like a real network failure when offline. */
function serverFetch(): typeof fetch {
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    if (!online) throw new TypeError('Failed to fetch');
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    return server.app.request(url, init);
  }) as typeof fetch;
}

function device(token?: string): Device {
  const db = createDb(`it-${uuidv7()}`);
  devices.push(db);
  const engine = createSyncEngine({
    db,
    fetch: serverFetch(),
    getToken: () => token,
    online: () => online,
  });
  return { db, engine };
}

beforeEach(async () => {
  online = true;
  testDb = await createTestDatabase();
  server = await startServer();
});

afterEach(async () => {
  for (const db of devices.splice(0)) {
    db.close();
    await db.delete();
  }
  await server.close();
  await testDb.dispose();
});

afterAll(closeSharedPglite);

async function addVehicleAndFuel(db: CarDB) {
  const vehicle = await saveRecord(db, 'vehicles', { name: '小白', fuelType: 'gasoline' });
  const fuel = await saveRecord(db, 'fuel', {
    vehicleId: vehicle.id,
    date: '2026-11-20',
    odometer: 52000,
    amount: 40,
    unitPrice: 30.1,
    cost: 1204,
    isFull: true,
  });
  return { vehicle, fuel };
}

describe('client ↔ real server', () => {
  it('pushes local records, assigns server revs, and another device pulls them', async () => {
    const a = device();
    const b = device();
    const { vehicle, fuel } = await addVehicleAndFuel(a.db);

    const sa = await a.engine.syncNow();
    expect(sa).toMatchObject({ state: 'idle', pending: 0, failed: 0 });
    expect((await getRecord(a.db, 'fuel', fuel.id))?.rev).toBeGreaterThan(0);

    await b.engine.syncNow();
    expect((await getRecord(b.db, 'vehicles', vehicle.id))?.name).toBe('小白');
    expect((await listActive(b.db, 'fuel', vehicle.id)).map((r) => r.odometer)).toEqual([52000]);
  });

  it('queues writes while offline and delivers them once back online', async () => {
    const a = device();
    const b = device();
    online = false;
    const { fuel } = await addVehicleAndFuel(a.db);
    const offline = await a.engine.syncNow();
    expect(offline.state).toBe('offline');
    expect(offline.pending).toBe(2);

    online = true;
    expect(await a.engine.syncNow()).toMatchObject({ state: 'idle', pending: 0 });
    await b.engine.syncNow();
    expect(await getRecord(b.db, 'fuel', fuel.id)).toBeDefined();
  });

  it('propagates soft deletes and edits in both directions', async () => {
    const a = device();
    const b = device();
    const { vehicle, fuel } = await addVehicleAndFuel(a.db);
    await a.engine.syncNow();
    await b.engine.syncNow();

    await saveRecord(b.db, 'vehicles', { ...vehicle, name: '小白 2 號' });
    await softDelete(b.db, 'fuel', fuel.id);
    await b.engine.syncNow();
    await a.engine.syncNow();

    expect((await getRecord(a.db, 'vehicles', vehicle.id))?.name).toBe('小白 2 號');
    expect((await getRecord(a.db, 'fuel', fuel.id))?.deletedAt).toBeDefined();
    expect(await listActive(a.db, 'fuel', vehicle.id)).toEqual([]);
  });

  it('resolves conflicting offline edits by server receive order and keeps history', async () => {
    const a = device();
    const b = device();
    const { vehicle } = await addVehicleAndFuel(a.db);
    await a.engine.syncNow();
    await b.engine.syncNow();

    online = false;
    await saveRecord(a.db, 'vehicles', { ...vehicle, name: 'A 改的' });
    await saveRecord(b.db, 'vehicles', { ...vehicle, name: 'B 改的' });
    online = true;
    await a.engine.syncNow();
    await b.engine.syncNow(); // B pushed last → wins
    await a.engine.syncNow();

    expect((await getRecord(a.db, 'vehicles', vehicle.id))?.name).toBe('B 改的');
    expect((await getRecord(b.db, 'vehicles', vehicle.id))?.name).toBe('B 改的');

    const history = await server.store.history('vehicles', vehicle.id);
    expect(history.map((h) => (h.data as { name: string }).name)).toContain('A 改的');
  });

  it('syncs the e-invoice number of a scanned fuel record to the other device', async () => {
    const a = device();
    const b = device();
    const { vehicle, fuel } = await addVehicleAndFuel(a.db);
    await saveRecord(a.db, 'fuel', { ...fuel, invoiceNumber: 'QZ87654321' });
    await a.engine.syncNow();
    await b.engine.syncNow();
    const [synced] = await listActive(b.db, 'fuel', vehicle.id);
    expect(synced?.invoiceNumber).toBe('QZ87654321');
    expect(b.db.tables.map((t) => t.name)).not.toContain('photos');
  });

  it('data survives a server restart; a brand-new device gets everything', async () => {
    const a = device();
    const { vehicle, fuel } = await addVehicleAndFuel(a.db);
    await a.engine.syncNow();

    await server.close();
    server = await startServer();

    const fresh = device();
    await fresh.engine.syncNow();
    expect(await getRecord(fresh.db, 'vehicles', vehicle.id)).toBeDefined();
    expect(await getRecord(fresh.db, 'fuel', fuel.id)).toBeDefined();
  });

  it('respects the API token', async () => {
    await server.close();
    server = await startServer('secret');

    const noToken = device();
    await addVehicleAndFuel(noToken.db);
    const denied = await noToken.engine.syncNow();
    expect(denied.state).toBe('error');
    expect(denied.lastError).toBe('unauthorized');
    expect(denied.pending).toBe(2);

    const withToken = device('secret');
    await addVehicleAndFuel(withToken.db);
    expect(await withToken.engine.syncNow()).toMatchObject({ state: 'idle', pending: 0 });
  });
});

/** What pg_dump / pg_restore round-trips, for the tables sync depends on. */
async function backup() {
  const all = async (table: string) => (await server.store.db.query(`SELECT * FROM ${table}`)).rows;
  const tables = { meta: await all('meta'), records: await all('records'), applied_mutations: await all('applied_mutations') };
  return async function restore() {
    for (const [table, rows] of Object.entries(tables)) {
      await server.store.db.query(`DELETE FROM ${table}`);
      for (const row of rows) {
        const cols = Object.keys(row);
        await server.store.db.query(
          `INSERT INTO ${table} (${cols.join()}) VALUES (${cols.map((_, i) => `$${i + 1}`).join()})`,
          cols.map((c) => (c === 'data' ? JSON.stringify(row[c]) : row[c])),
        );
      }
    }
  };
}

describe('after the server database is restored from an older backup', () => {
  it('uploads what the backup lacks, and still receives new changes once revs pass the old cursor', async () => {
    const a = device();
    const b = device();
    const { vehicle, fuel } = await addVehicleAndFuel(a.db);
    await a.engine.syncNow();
    await b.engine.syncNow();
    const restore = await backup();

    // After the backup: a new record, an edit and a delete, all synced to A.
    const later = await saveRecord(a.db, 'fuel', { ...fuel, id: undefined, odometer: 53000 }, Date.now() + 1);
    await saveRecord(a.db, 'vehicles', { ...vehicle, name: '備份後改名' }, Date.now() + 1);
    await softDelete(a.db, 'fuel', fuel.id, Date.now() + 1);
    await a.engine.syncNow();

    await restore();
    // B writes enough that the server's rev passes A's cursor.
    const fromB = [];
    for (let i = 0; i < 6; i++) {
      fromB.push(await saveRecord(b.db, 'fuel', { ...fuel, id: undefined, odometer: 60000 + i }));
      await b.engine.syncNow();
    }

    expect(await a.engine.syncNow()).toMatchObject({ state: 'idle', pending: 0, failed: 0 });
    for (const r of fromB) expect(await getRecord(a.db, 'fuel', r.id)).toBeDefined();

    const fresh = device();
    await fresh.engine.syncNow();
    expect((await getRecord(fresh.db, 'vehicles', vehicle.id))?.name).toBe('備份後改名');
    expect(await getRecord(fresh.db, 'fuel', later.id)).toBeDefined();
    expect((await getRecord(fresh.db, 'fuel', fuel.id))?.deletedAt).toBeDefined();
  });

  it('a newer server version wins over the older copy on the phone', async () => {
    const a = device();
    const b = device();
    const { vehicle } = await addVehicleAndFuel(a.db);
    const restore = await backup(); // empty server
    await a.engine.syncNow();
    await b.engine.syncNow();

    await restore();
    await saveRecord(b.db, 'vehicles', { ...vehicle, name: '還原後改的' }, Date.now() + 1);
    await b.engine.syncNow();
    await a.engine.syncNow();

    expect((await getRecord(a.db, 'vehicles', vehicle.id))?.name).toBe('還原後改的');
  });

  it('refills an emptied database from the phone', async () => {
    const a = device();
    const { fuel } = await addVehicleAndFuel(a.db);
    const restore = await backup();
    await a.engine.syncNow();

    await restore();
    await a.engine.syncNow();

    const fresh = device();
    await fresh.engine.syncNow();
    expect(await getRecord(fresh.db, 'fuel', fuel.id)).toBeDefined();
  });
});
