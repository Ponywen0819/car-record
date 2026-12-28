import { describe, expect, it } from 'vitest';
import { NAV_ITEMS } from './navigation';

describe('NAV_ITEMS', () => {
  it('lists the desktop top-nav pages in order', () => {
    expect(NAV_ITEMS.map((n) => [n.key, n.path, n.label])).toEqual([
      ['home', '/home', '首頁'],
      ['records', '/records', '紀錄'],
      ['stats', '/stats', '統計'],
      ['reminders', '/reminders', '提醒'],
      ['settings', '/settings', '設定'],
    ]);
  });

  it('gives every page a "G <key>" shortcut', () => {
    expect(NAV_ITEMS.map((n) => n.shortcut)).toEqual(['h', 'r', 's', 't', 'c']);
  });
});
