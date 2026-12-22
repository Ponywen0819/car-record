import { useState } from 'react';
import { Spinner } from '@ponywen0819/ui-kit';
import { useSyncStatus } from '../../app/services';
import { firstRunState, firstRunView } from './firstRun';
import { OnboardingPage } from './OnboardingPage';
import { SyncFailedPage } from './SyncFailedPage';

/**
 * What a user with no local vehicle sees on first run. Waits for the first sync
 * instead of inviting a possibly-duplicate vehicle; when the server cannot be
 * reached, explains and offers a way out (retry, token, or proceed offline).
 */
export function FirstRunGate() {
  const status = useSyncStatus();
  const [proceedOffline, setProceedOffline] = useState(false);
  const view = firstRunView(firstRunState(status), proceedOffline);

  if (view === 'syncFailed') {
    return <SyncFailedPage onProceedOffline={() => setProceedOffline(true)} />;
  }
  if (view === 'initializing') {
    return (
      <div className="splash">
        <Spinner />
        <p className="muted" style={{ marginTop: 12 }}>
          正在載入車輛資料…
        </p>
      </div>
    );
  }
  return <OnboardingPage />;
}