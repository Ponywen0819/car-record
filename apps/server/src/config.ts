import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

interface ServerConfig {
  port: number;
  databaseUrl: string;
  apiToken?: string;
  staticDir?: string;
}

function defaultStaticDir(moduleUrl: string): string {
  const moduleDir = path.dirname(fileURLToPath(moduleUrl));
  const candidates = [path.resolve(moduleDir, '../../web/dist'), path.resolve(moduleDir, '../public')];
  return candidates.find((d) => fs.existsSync(path.join(d, 'index.html'))) ?? candidates[0]!;
}

function resolveStaticDir(staticDir: string | undefined, moduleUrl: string, cwd: string): string | undefined {
  if (staticDir === undefined) return defaultStaticDir(moduleUrl);
  return staticDir ? path.resolve(cwd, staticDir) : undefined;
}

export function loadConfig(
  env: Record<string, string | undefined>,
  moduleUrl: string,
  cwd: string = process.cwd(),
): ServerConfig {
  const rawPort = env.PORT ?? '8080';
  const port = /^\d+$/.test(rawPort) ? Number(rawPort) : NaN;
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid PORT: ${JSON.stringify(rawPort)}`);
  }
  const databaseUrl = (env.DATABASE_URL ?? '').trim();
  if (!databaseUrl) throw new Error('DATABASE_URL is required, e.g. postgres://user:password@host:5432/car_record');
  if (!/^postgres(ql)?:\/\/\S+$/.test(databaseUrl)) {
    throw new Error('DATABASE_URL must be a postgres:// or postgresql:// connection string');
  }
  return {
    port,
    databaseUrl,
    apiToken: env.API_TOKEN || undefined,
    staticDir: resolveStaticDir(env.STATIC_DIR, moduleUrl, cwd),
  };
}
