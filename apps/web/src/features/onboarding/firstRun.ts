import type { SyncStatus } from '../../sync/engine';

/**
 * What the first-run screen should show while the local vehicle list is empty.
 * An empty local list is not proof the account is empty: the first pull may not
 * have finished (initializing) or may keep failing (syncFailed). Only after one
 * successful sync is "no vehicles" a fact worth showing the create-vehicle form for.
 */
export type FirstRunState = 'initializing' | 'syncFailed' | 'noVehicles';

export function firstRunState(sync: SyncStatus): FirstRunState {
  // At least one sync completed (this session or an earlier one — lastSyncAt is
  // persisted in db.meta), so an empty local list really means no vehicles: show the
  // create-vehicle form. A background re-sync in flight (interval timer,
  // visibilitychange, online) must NOT bounce back to the spinner — that would unmount
  // the form and wipe what the user typed.
  if (sync.lastSyncAt !== undefined) return 'noVehicles';
  // Never synced successfully on this install. A reported failure means the user can
  // act on it (network, token); syncing or plain idle (engine not run yet) is the first
  // sync still in progress.
  if (sync.state === 'offline' || sync.state === 'error') return 'syncFailed';
  return 'initializing';
}

export type FirstRunView = 'syncFailed' | 'initializing' | 'onboarding';

/**
 * Which view to render, given the sync-derived state and whether the user chose to
 * proceed offline. Proceeding offline is a commitment to the create-vehicle form: keep
 * it mounted regardless of background sync churn (the offline-retry backoff flips the
 * engine back to 'syncing') so a retry never unmounts the form and wipes input.
 */
export function firstRunView(state: FirstRunState, proceedOffline: boolean): FirstRunView {
  if (proceedOffline) return 'onboarding';
  if (state === 'syncFailed') return 'syncFailed';
  if (state === 'initializing') return 'initializing';
  return 'onboarding';
}