import type { SyncStatus } from '../../sync/engine';

/**
 * What the first-run screen should show while the local vehicle list is empty.
 * An empty local list is not proof the account is empty: the first pull may not
 * have finished (initializing) or may keep failing (syncFailed). Only after one
 * successful sync is "no vehicles" a fact worth showing the create-vehicle form for.
 */
export type FirstRunState = 'initializing' | 'syncFailed' | 'noVehicles';

export function firstRunState(sync: SyncStatus): FirstRunState {
  if (sync.state === 'syncing') return 'initializing';
  if (sync.lastSyncAt === undefined) {
    // Never synced successfully on this install. A reported failure means the user
    // can act on it (network, token); plain idle just means the engine has not run yet.
    return sync.state === 'offline' || sync.state === 'error' ? 'syncFailed' : 'initializing';
  }
  // At least one sync completed (this session or an earlier one — lastSyncAt is
  // persisted in db.meta), so an empty local list really means no vehicles.
  return 'noVehicles';
}