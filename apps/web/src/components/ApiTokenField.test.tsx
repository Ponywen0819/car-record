import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { OverlayProvider } from '@ponywen0819/ui-kit';
import { ApiTokenField } from './ApiTokenField';
import { ServicesProvider } from '../app/services';
import { getApiToken, setApiToken } from '../app/prefs';
import { fakeEngine } from '../test/fakeEngine';
import type { CarDB } from '../db/db';
import type { SyncEngine } from '../sync/engine';

function setup(engine: SyncEngine = fakeEngine()) {
  render(
    <ServicesProvider services={{ db: {} as CarDB, engine }}>
      <OverlayProvider>
        <ApiTokenField />
      </OverlayProvider>
    </ServicesProvider>,
  );
  return engine;
}

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe('ApiTokenField', () => {
  it('saves the typed token, confirms with a toast, and re-syncs', () => {
    const engine = setup();
    fireEvent.change(screen.getByLabelText('API Token'), { target: { value: 'sekrit' } });
    fireEvent.click(screen.getByRole('button', { name: '儲存' }));
    expect(getApiToken()).toBe('sekrit');
    expect(screen.getByRole('status')).toHaveTextContent('已儲存 Token');
    expect(engine.syncNow).toHaveBeenCalledTimes(1);
  });

  it('rejects a token with non-ASCII characters instead of saving or syncing', () => {
    const engine = setup();
    fireEvent.change(screen.getByLabelText('API Token'), { target: { value: 'tokén' } });
    fireEvent.click(screen.getByRole('button', { name: '儲存' }));
    expect(getApiToken()).toBeUndefined();
    expect(engine.syncNow).not.toHaveBeenCalled();
    expect(screen.getByRole('status')).toHaveTextContent('非 ASCII');
  });

  it('saves an empty field as "no token" and says so', () => {
    setApiToken('old-token');
    setup();
    fireEvent.change(screen.getByLabelText('API Token'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: '儲存' }));
    expect(getApiToken()).toBeUndefined();
    expect(screen.getByRole('status')).toHaveTextContent('已清除 Token');
  });

  it('never displays the token in clear text', () => {
    setup();
    expect(screen.getByLabelText('API Token')).toHaveAttribute('type', 'password');
  });
});