import { describe, expect, it } from 'vitest';
import { activeNav, NAV_ITEMS } from './navigation';

describe('NAV_ITEMS', () => {
  it('lists the desktop side-nav pages in order', () => {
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

describe('activeNav', () => {
  it('maps a pathname to its nav item', () => {
    expect(activeNav('/home')).toBe('home');
    expect(activeNav('/records')).toBe('records');
    expect(activeNav('/records/fuel/abc')).toBe('records');
    expect(activeNav('/stats')).toBe('stats');
    expect(activeNav('/reminders')).toBe('reminders');
    expect(activeNav('/settings')).toBe('settings');
  });

  it('returns null for anything else', () => {
    expect(activeNav('/')).toBeNull();
    expect(activeNav('/add/fuel')).toBeNull();
    expect(activeNav('/homepage')).toBeNull();
  });
});
