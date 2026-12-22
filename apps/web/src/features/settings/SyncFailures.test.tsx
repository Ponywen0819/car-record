import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { OutboxEntry } from '../../db/db';
import { SyncFailures, describeFailedEntry } from './SyncFailures';

function failedEntry(
  table: OutboxEntry['table'],
  record: object,
  extra: Partial<OutboxEntry> = {},
): OutboxEntry {
  return {
    mutationId: 'm-1',
    recordId: (record as { id?: string }).id ?? 'r-1',
    table,
    record: record as OutboxEntry['record'],
    createdAt: 1,
    attempts: 1,
    status: 'failed',
    ...extra,
  };
}

describe('describeFailedEntry', () => {
  it('names the record by date for dated tables', () => {
    expect(
      describeFailedEntry(failedEntry('fuel', { id: 'f1', date: '2026-01-10' }, { lastError: 'HTTP 400: bad' })),
    ).toEqual({ title: '加油 · 2026-01-10', error: 'HTTP 400: bad' });
    expect(describeFailedEntry(failedEntry('maintenance', { id: 'm1', date: '2026-02-01' })).title).toBe(
      '保養 · 2026-02-01',
    );
    expect(describeFailedEntry(failedEntry('expenses', { id: 'e1', date: '2026-03-01' })).title).toBe(
      '費用 · 2026-03-01',
    );
  });

  it('names vehicles by name and rules/deadlines by label', () => {
    expect(describeFailedEntry(failedEntry('vehicles', { id: 'v1', name: 'My Car' })).title).toBe('車輛 · My Car');
    expect(describeFailedEntry(failedEntry('reminderRules', { id: 'r1', label: '機油芯' })).title).toBe(
      '提醒規則 · 機油芯',
    );
    expect(describeFailedEntry(failedEntry('deadlines', { id: 'd1', label: '強制險' })).title).toBe(
      '到期提醒 · 強制險',
    );
  });

  it('marks deleted records', () => {
    expect(
      describeFailedEntry(failedEntry('fuel', { id: 'f1', date: '2026-01-10', deletedAt: 5 })).title,
    ).toBe('加油 · 2026-01-10（已刪除）');
  });

  it('falls back gracefully for records missing the usual fields', () => {
    const d = describeFailedEntry(failedEntry('fuel', { id: 'f-x' }));
    expect(d.title).toContain('加油');
    expect(d.error).toBeUndefined();
  });
});

describe('<SyncFailures>', () => {
  it('renders nothing when there are no failures', () => {
    const { container } = render(<SyncFailures entries={[]} onRetry={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('lists each failed record with its error and offers a retry', async () => {
    const onRetry = vi.fn();
    render(
      <SyncFailures
        entries={[
          failedEntry('fuel', { id: 'f1', date: '2026-01-10' }, { lastError: 'HTTP 400: 日期格式錯誤' }),
          failedEntry('vehicles', { id: 'v1', name: 'My Car' }, { lastError: 'HTTP 413' }),
        ]}
        onRetry={onRetry}
      />,
    );
    expect(screen.getByText('加油 · 2026-01-10')).toBeTruthy();
    expect(screen.getByText('HTTP 400: 日期格式錯誤')).toBeTruthy();
    expect(screen.getByText('車輛 · My Car')).toBeTruthy();
    expect(screen.getByText(/重試會重新送出/)).toBeTruthy();
    await userEvent.click(screen.getByText('重試全部失敗變更'));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});