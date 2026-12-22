import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { OverlayProvider } from '@ponywen0819/ui-kit';
import { SyncFailedPage } from './SyncFailedPage';
import { ServicesProvider } from '../../app/services';
import { fakeEngine } from '../../test/fakeEngine';
import type { CarDB } from '../../db/db';
import type { SyncEngine } from '../../sync/engine';

function setup(engine: SyncEngine = fakeEngine({ state: 'offline', lastError: 'network error' })) {
  const onProceedOffline = vi.fn();
  render(
    <ServicesProvider services={{ db: {} as CarDB, engine }}>
      <OverlayProvider>
        <SyncFailedPage onProceedOffline={onProceedOffline} />
      </OverlayProvider>
    </ServicesProvider>,
  );
  return { onProceedOffline, engine };
}

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe('SyncFailedPage', () => {
  it('explains why no vehicle form is shown and includes the server error', () => {
    setup();
    expect(screen.getByText('無法連線到伺服器')).toBeInTheDocument();
    expect(screen.getByText(/network error/)).toBeInTheDocument();
    expect(screen.queryByText('歡迎使用車輛記錄')).not.toBeInTheDocument();
  });

  it('offers a retry that runs the sync engine', () => {
    const { engine } = setup();
    fireEvent.click(screen.getByRole('button', { name: '重試' }));
    expect(engine.syncNow).toHaveBeenCalledTimes(1);
  });

  it('offers the API token entry right here (settings is unreachable before a vehicle exists)', () => {
    setup();
    expect(screen.getByLabelText('API Token')).toBeInTheDocument();
  });

  it('lets the user proceed offline anyway instead of dead-ending', () => {
    const { onProceedOffline } = setup();
    fireEvent.click(screen.getByRole('button', { name: '仍要離線建立車輛' }));
    expect(onProceedOffline).toHaveBeenCalledTimes(1);
  });
});