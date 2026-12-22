import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { OverlayProvider } from '@ponywen0819/ui-kit';
import { FirstRunGate } from './FirstRunGate';
import { ServicesProvider } from '../../app/services';
import { VehicleSelectionProvider } from '../../app/vehicleContext';
import { fakeEngine } from '../../test/fakeEngine';
import { makeTestDb, disposeDb } from '../../db/__tests__/fixtures';
import type { CarDB } from '../../db/db';
import type { SyncStatus } from '../../sync/engine';

function setup(status: Partial<SyncStatus>) {
  const db: CarDB = makeTestDb();
  const engine = fakeEngine(status);
  render(
    <ServicesProvider services={{ db, engine }}>
      <OverlayProvider>
        <VehicleSelectionProvider loading={null}>
          <FirstRunGate />
        </VehicleSelectionProvider>
      </OverlayProvider>
    </ServicesProvider>,
  );
  return { db, engine };
}

afterEach(() => vi.restoreAllMocks());

describe('FirstRunGate', () => {
  it('waits with a loading hint while the first sync runs (no duplicate-vehicle invitation)', async () => {
    const { db } = setup({ state: 'syncing' });
    expect(await screen.findByText('正在載入車輛資料…')).toBeInTheDocument();
    expect(screen.queryByText('歡迎使用車輛記錄')).not.toBeInTheDocument();
    await disposeDb(db);
  });

  it('shows the sync-failed page when the first sync cannot reach the server', async () => {
    const { db, engine } = setup({ state: 'offline', lastError: 'network error' });
    expect(await screen.findByText('無法連線到伺服器')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '重試' }));
    expect(engine.syncNow).toHaveBeenCalledTimes(1);
    await disposeDb(db);
  });

  it('proceeding offline anyway opens the create-vehicle form', async () => {
    const { db } = setup({ state: 'offline' });
    fireEvent.click(await screen.findByRole('button', { name: '仍要離線建立車輛' }));
    expect(await screen.findByText('歡迎使用車輛記錄')).toBeInTheDocument();
    await disposeDb(db);
  });

  it('shows onboarding directly once one sync succeeded and the account is empty', async () => {
    const { db } = setup({ state: 'idle', lastSyncAt: 1_000 });
    expect(await screen.findByText('歡迎使用車輛記錄')).toBeInTheDocument();
    await disposeDb(db);
  });
});