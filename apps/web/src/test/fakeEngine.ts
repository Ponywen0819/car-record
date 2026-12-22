import { vi } from 'vitest';
import type { SyncEngine, SyncStatus } from '../sync/engine';

/**
 * vi.fn()-based SyncEngine for UI tests: fixed status, spy methods.
 * `subscribe` delivers the status immediately, like the real engine does on subscribe.
 */
export function fakeEngine(status: Partial<SyncStatus> = {}): SyncEngine {
  const full: SyncStatus = { state: 'idle', pending: 0, failed: 0, ...status };
  return {
    syncNow: vi.fn(async () => full),
    retryFailed: vi.fn(async () => full),
    start: vi.fn(),
    stop: vi.fn(),
    getStatus: () => full,
    subscribe: (listener) => {
      listener(full);
      return () => {};
    },
  };
}