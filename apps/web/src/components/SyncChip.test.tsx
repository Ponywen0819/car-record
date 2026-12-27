import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SyncChip, syncChipInfo } from './SyncChip';
import type { SyncStatus } from '../sync/engine';

const s = (p: Partial<SyncStatus>): SyncStatus => ({ state: 'idle', pending: 0, failed: 0, ...p });

describe('syncChipInfo', () => {
  it('shows synced when idle with nothing pending', () => {
    expect(syncChipInfo(s({}))).toEqual({ label: '✓ 已同步', tone: 'success' });
  });
  it('shows the pending count', () => {
    expect(syncChipInfo(s({ pending: 3 })).label).toBe('↑ 3 筆待上傳');
  });
  it('shows offline (with pending count when any)', () => {
    expect(syncChipInfo(s({ state: 'offline' })).label).toBe('離線');
    expect(syncChipInfo(s({ state: 'offline', pending: 2 })).label).toBe('離線 · 2 筆待上傳');
  });
  it('shows errors and failed entries', () => {
    expect(syncChipInfo(s({ state: 'error' }))).toEqual({ label: '同步錯誤', tone: 'danger' });
    expect(syncChipInfo(s({ state: 'error', lastError: 'unauthorized' })).label).toBe('同步錯誤：未授權');
    expect(syncChipInfo(s({ failed: 1 })).label).toBe('⚠ 1 筆上傳失敗');
  });
  it('keeps the expired-login label short enough for the phone header', () => {
    expect(syncChipInfo(s({ state: 'error', lastError: 'login-required' })).label).toBe('請重新登入');
  });
  it('shows syncing', () => {
    expect(syncChipInfo(s({ state: 'syncing' })).label).toBe('同步中…');
  });
});

describe('<SyncChip>', () => {
  it('renders the label and triggers sync on tap', async () => {
    const onTap = vi.fn();
    render(<SyncChip status={s({ pending: 1 })} onTap={onTap} />);
    const btn = screen.getByRole('button', { name: /1 筆待上傳/ });
    await userEvent.click(btn);
    expect(onTap).toHaveBeenCalledTimes(1);
  });

  it('failed state: the tap aria-label offers the failure details instead of "sync now"', () => {
    render(<SyncChip status={s({ failed: 2 })} onTap={vi.fn()} />);
    const btn = screen.getByRole('button', { name: /2 筆上傳失敗/ });
    expect(btn.getAttribute('aria-label')).toContain('查看');
  });

  it('non-failed states keep the sync-now aria-label', () => {
    render(<SyncChip status={s({ pending: 1 })} onTap={vi.fn()} />);
    expect(screen.getByRole('button').getAttribute('aria-label')).toContain('立即同步');
  });
});

describe('expired login', () => {
  it('says so, and tapping reloads so the auth proxy can show its login page', async () => {
    const reload = vi.fn();
    const onTap = vi.fn();
    render(<SyncChip status={s({ state: 'error', lastError: 'login-required' })} onTap={onTap} reload={reload} />);
    await userEvent.click(screen.getByRole('button', { name: /重新登入/ }));
    expect(reload).toHaveBeenCalledOnce();
    expect(onTap).not.toHaveBeenCalled();
  });
});
