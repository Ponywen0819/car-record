import type { SyncStatus } from '../../sync/engine';

export type FirstRunState = 'initializing' | 'syncFailed' | 'noVehicles';

export function firstRunState(sync: SyncStatus): FirstRunState {
  if (sync.lastSyncAt !== undefined) return 'noVehicles';
  if (sync.state === 'offline' || sync.state === 'error') return 'syncFailed';
  return 'initializing';
}

export type FirstRunView = 'syncFailed' | 'initializing' | 'onboarding';

export function firstRunView(state: FirstRunState, proceedOffline: boolean): FirstRunView {
  if (proceedOffline) return 'onboarding';
  if (state === 'syncFailed') return 'syncFailed';
  if (state === 'initializing') return 'initializing';
  return 'onboarding';
}