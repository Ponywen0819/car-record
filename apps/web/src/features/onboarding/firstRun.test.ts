import { describe, expect, it } from 'vitest';
import { firstRunState, firstRunView } from './firstRun';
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

  it('keeps showing the create-vehicle form during a background re-sync once one sync succeeded', () => {
    // A background re-sync (interval timer, visibilitychange, online) must not bounce
    // back to the spinner and wipe the form the user is filling in. Once one sync has
    // succeeded, an empty local list is a fact, not a loading state.
    expect(firstRunState(s({ state: 'syncing', lastSyncAt: 1_000 }))).toBe('noVehicles');
  });

  it('shows onboarding when local is empty but an earlier session already synced (even offline now)', () => {
    expect(firstRunState(s({ state: 'offline', lastSyncAt: 1_000 }))).toBe('noVehicles');
    expect(firstRunState(s({ state: 'error', lastSyncAt: 1_000 }))).toBe('noVehicles');
  });
});

describe('firstRunView', () => {
  it('keeps the create-vehicle form mounted once the user proceeds offline, even while a retry syncs', () => {
    // The offline-retry backoff flips the engine to 'syncing' (→ 'initializing'); the
    // form the user is filling in must stay mounted rather than being swapped for a
    // spinner and wiped.
    expect(firstRunView('initializing', true)).toBe('onboarding');
    expect(firstRunView('syncFailed', true)).toBe('onboarding');
  });

  it('shows the failure page when sync failed and the user has not proceeded offline', () => {
    expect(firstRunView('syncFailed', false)).toBe('syncFailed');
  });

  it('shows the spinner during the first sync and the form once there are no vehicles', () => {
    expect(firstRunView('initializing', false)).toBe('initializing');
    expect(firstRunView('noVehicles', false)).toBe('onboarding');
  });
});