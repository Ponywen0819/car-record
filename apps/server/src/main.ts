import fs from 'node:fs';
import { serve } from '@hono/node-server';
import { createApp, type ServerApp } from './app';
import { loadConfig } from './config';
import { createPgDatabase } from './database';

function loadConfigOrExit(): ReturnType<typeof loadConfig> {
  try {
    return loadConfig(process.env, import.meta.url);
  } catch (err) {
    console.error(`car-record: ${(err as Error).message}`);
    process.exit(1);
  }
}

async function createAppOrExit(databaseUrl: string, apiToken?: string, staticDir?: string): Promise<ServerApp> {
  const database = createPgDatabase(databaseUrl);
  try {
    return await createApp({ database, apiToken, staticDir });
  } catch (err) {
    console.error(`car-record: cannot start, database error: ${(err as Error).message}`);
    await database.close();
    process.exit(1);
  }
}

function describeDatabase(databaseUrl: string): string {
  try {
    const u = new URL(databaseUrl);
    return `${u.hostname}${u.port ? `:${u.port}` : ''}${u.pathname}`;
  } catch {
    return 'postgres';
  }
}

function shutdownOnSignals(http: ReturnType<typeof serve>, close: () => Promise<void>): void {
  let shuttingDown = false;
  function shutdown(signal: string) {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`${signal} received, shutting down`);
    const force = setTimeout(() => {
      void close().finally(() => process.exit(1));
    }, 5000);
    force.unref();
    http.close(() => {
      void close().finally(() => process.exit(0));
    });
    (http as { closeIdleConnections?: () => void }).closeIdleConnections?.();
  }

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

const config = loadConfigOrExit();
const staticDir = config.staticDir && fs.existsSync(config.staticDir) ? config.staticDir : undefined;
const { app, close } = await createAppOrExit(config.databaseUrl, config.apiToken, staticDir);

const http = serve({ fetch: app.fetch, port: config.port }, (info) => {
  const missingStaticDir = config.staticDir ? ` — ${config.staticDir} not found` : '';
  console.log(
    `car-record server listening on http://0.0.0.0:${info.port} ` +
      `(db: ${describeDatabase(config.databaseUrl)}, static: ${staticDir ?? `none${missingStaticDir}`}, ` +
      `auth: ${config.apiToken ? 'bearer token' : 'off'})`,
  );
});

shutdownOnSignals(http, close);
