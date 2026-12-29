import crypto from 'node:crypto';
import { Hono, type Context, type MiddlewareHandler } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { compress } from 'hono/compress';
import { HTTPException } from 'hono/http-exception';
import {
  PULL_DEFAULT_LIMIT,
  PULL_MAX_LIMIT,
  PUSH_MAX_MUTATIONS,
  type PullResponse,
  type PushResponse,
} from '@car-record/shared';
import type { Database } from './database';
import { applyPush } from './push';
import { Store } from './store';
import { serveStatic } from './static';

export interface CreateAppOptions {
  database: Database;
  apiToken?: string;
  staticDir?: string;
  now?: () => number;
}

export interface ServerApp {
  app: Hono;
  store: Store;
  close(): Promise<void>;
}

const PUSH_MAX_BYTES = 10 * 1024 * 1024;
const NON_NEG_INT_RE = /^\d+$/;

const jsonError = (c: Context, status: 400 | 401 | 404 | 413 | 415 | 500 | 503, error: string) =>
  c.json({ error }, status);

function tokensEqual(a: string, b: string): boolean {
  const ha = crypto.createHash('sha256').update(a).digest();
  const hb = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

function parseNonNegInt(raw: string | undefined, fallback: number): number | null {
  if (raw === undefined) return fallback;
  if (!NON_NEG_INT_RE.test(raw)) return null;
  const n = Number(raw);
  return Number.isSafeInteger(n) ? n : null;
}

function registerHealthCheck(app: Hono, store: Store): void {
  app.get('/healthz', async (c) => {
    try {
      await store.ping();
      return c.json({ ok: true });
    } catch {
      return c.json({ ok: false, error: 'database unavailable' }, 503);
    }
  });
}

function requireBearerToken(apiToken: string): MiddlewareHandler {
  return async (c, next) => {
    const match = /^Bearer (.+)$/.exec(c.req.header('Authorization') ?? '');
    if (!match || !tokensEqual(match[1]!, apiToken)) return jsonError(c, 401, 'Unauthorized');
    await next();
  };
}

async function handlePush(c: Context, store: Store): Promise<Response> {
  if (!c.req.header('Content-Type')?.startsWith('application/json')) {
    return jsonError(c, 415, 'Content-Type must be application/json');
  }
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return jsonError(c, 400, 'Malformed JSON body');
  }
  const mutations = (body as { mutations?: unknown } | null)?.mutations;
  if (!Array.isArray(mutations)) return jsonError(c, 400, 'Body must be { mutations: [...] }');
  if (mutations.length > PUSH_MAX_MUTATIONS) {
    return jsonError(c, 413, `Too many mutations (max ${PUSH_MAX_MUTATIONS})`);
  }
  return c.json({ results: await applyPush(store, mutations) } satisfies PushResponse);
}

async function handlePull(c: Context, store: Store): Promise<Response> {
  const since = parseNonNegInt(c.req.query('since'), 0);
  if (since === null) return jsonError(c, 400, 'since must be a non-negative integer');
  const limit = parseNonNegInt(c.req.query('limit'), PULL_DEFAULT_LIMIT);
  if (limit === null || limit < 1) return jsonError(c, 400, 'limit must be a positive integer');
  const page = await store.pull(since, Math.min(limit, PULL_MAX_LIMIT), c.req.query('at'));
  return c.json(page satisfies PullResponse);
}

export async function createApp(opts: CreateAppOptions): Promise<ServerApp> {
  const store = await Store.open(opts.database, opts.now);
  const app = new Hono();

  app.use(compress());
  registerHealthCheck(app, store);
  if (opts.apiToken) app.use('/api/*', requireBearerToken(opts.apiToken));
  app.post(
    '/api/sync/push',
    bodyLimit({ maxSize: PUSH_MAX_BYTES, onError: (c) => jsonError(c, 413, 'Request body too large') }),
    (c) => handlePush(c, store),
  );
  app.get('/api/sync/pull', (c) => handlePull(c, store));
  app.all('/api', (c) => jsonError(c, 404, 'Not found'));
  app.all('/api/*', (c) => jsonError(c, 404, 'Not found'));

  const { staticDir } = opts;
  if (staticDir) app.get('*', async (c, next) => (await serveStatic(c, staticDir)) ?? next());

  app.notFound((c) => jsonError(c, 404, 'Not found'));
  app.onError((err, c) => {
    if (err instanceof HTTPException) return err.getResponse();
    console.error(err);
    return jsonError(c, 500, 'Internal server error');
  });

  return {
    app,
    store,
    close: () => store.close(),
  };
}
