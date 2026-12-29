const REQUEST_TIMEOUT_MS = 60_000;

export class SyncFailure extends Error {
  constructor(
    readonly kind: 'network' | 'unauthorized' | 'server' | 'invalid',
    message: string,
  ) {
    super(message);
  }
  get state(): 'offline' | 'error' {
    return this.kind === 'network' ? 'offline' : 'error';
  }
  get retry(): boolean {
    return this.kind !== 'unauthorized';
  }
}

export interface TransportOptions {
  baseUrl?: string;
  fetch?: typeof fetch;
  getToken?: () => string | undefined;
}

export type SyncRequest = (path: string, init?: RequestInit) => Promise<Response>;

function assertUsable(res: Response): void {
  if (res.type === 'opaqueredirect') throw new SyncFailure('unauthorized', 'login-required');
  if (res.status === 401) throw new SyncFailure('unauthorized', 'unauthorized');
  if (res.status === 408 || res.status === 429 || res.status >= 500) {
    throw new SyncFailure('server', `server error ${res.status}`);
  }
}

export function createRequest(options: TransportOptions): SyncRequest {
  const baseUrl = (options.baseUrl ?? '').replace(/\/+$/, '');
  const doFetch: typeof fetch = options.fetch ?? ((input, init) => globalThis.fetch(input, init));
  const getToken = options.getToken ?? (() => undefined);

  return async (path, init = {}) => {
    const headers = new Headers(init.headers);
    const token = getToken();
    if (token) headers.set('Authorization', `Bearer ${token}`);
    let res: Response;
    try {
      res = await doFetch(`${baseUrl}${path}`, {
        ...init,
        headers,
        redirect: 'manual',
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (err) {
      throw new SyncFailure('network', err instanceof Error ? err.message : 'network error');
    }
    assertUsable(res);
    return res;
  };
}

export async function readJson(res: Response, what: string): Promise<unknown> {
  try {
    return await res.json();
  } catch {
    throw new SyncFailure('invalid', `invalid ${what} response`);
  }
}
