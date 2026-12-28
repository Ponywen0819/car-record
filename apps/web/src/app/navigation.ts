/** The portal listing every self-hosted service. */
export const PORTAL = { href: 'https://home.ponygames.net/', label: 'ponygames' };

export type NavKey = 'home' | 'records' | 'stats' | 'reminders' | 'settings';

export interface NavItem {
  key: NavKey;
  path: string;
  label: string;
  /** Second key of the "G <key>" keyboard shortcut. */
  shortcut: string;
}

/** Desktop top navigation (the phone keeps its bottom tab bar). */
export const NAV_ITEMS: readonly NavItem[] = [
  { key: 'home', path: '/home', label: '首頁', shortcut: 'h' },
  { key: 'records', path: '/records', label: '紀錄', shortcut: 'r' },
  { key: 'stats', path: '/stats', label: '統計', shortcut: 's' },
  { key: 'reminders', path: '/reminders', label: '提醒', shortcut: 't' },
  { key: 'settings', path: '/settings', label: '設定', shortcut: 'c' },
];
