import { describe, expect, it } from 'vitest';
import { firstRunState } from './firstRun';
import type { SyncStatus } from '../../sync/engine';

const s = (over: Partial<SyncStatus>): SyncStatus => ({ state: 'idle', pending: 0, failed: 0, ...over });

describe('firstRunState', () => {
  it('shows loading while the first sync is running', () => {
    expect(firstRunState(s({ state: 'syncing' }))).toBe('initializing');
  });

  it('shows loading before the engine ever ran (idle, never synced)', () => {
    expect(firstRunState(s({}))).toBe('initializing');
  });

  it('shows the sync-failed state when the first sync cannot reach the server', () => {
    expect(firstRunState(s({ state: 'offline' }))).toBe('syncFailed');
    expect(firstRunState(s({ state: 'error', lastError: 'unauthorized' }))).toBe('syncFailed');
  });

  it('shows onboarding once one sync succeeded and there are still no vehicles', () => {
    expect(firstRunState(s({ lastSyncAt: 1_000 }))).toBe('noVehicles');
  });

  it('keeps showing loading while syncing even if a previous session synced', () => {
    expect(firstRunState(s({ state: 'syncing', lastSyncAt: 1_000 }))).toBe('initializing');
  });

  it('shows onboarding when local is empty but an earlier session already synced (even offline now)', () => {
    expect(firstRunState(s({ state: 'offline', lastSyncAt: 1_000 }))).toBe('noVehicles');
    expect(firstRunState(s({ state: 'error', lastSyncAt: 1_000 }))).toBe('noVehicles');
  });
});