import { homeOutline, listOutline, notificationsOutline, settingsOutline, statsChartOutline } from 'ionicons/icons';

export type NavKey = 'home' | 'records' | 'stats' | 'reminders' | 'settings';

export interface NavItem {
  key: NavKey;
  path: string;
  label: string;
  icon: string;
  /** Second key of the "G <key>" keyboard shortcut. */
  shortcut: string;
}

/** Desktop side navigation (the phone keeps its bottom tab bar). */
export const NAV_ITEMS: readonly NavItem[] = [
  { key: 'home', path: '/home', label: '首頁', icon: homeOutline, shortcut: 'h' },
  { key: 'records', path: '/records', label: '紀錄', icon: listOutline, shortcut: 'r' },
  { key: 'stats', path: '/stats', label: '統計', icon: statsChartOutline, shortcut: 's' },
  { key: 'reminders', path: '/reminders', label: '提醒', icon: notificationsOutline, shortcut: 't' },
  { key: 'settings', path: '/settings', label: '設定', icon: settingsOutline, shortcut: 'c' },
];

export function activeNav(pathname: string): NavKey | null {
  const item = NAV_ITEMS.find((n) => pathname === n.path || pathname.startsWith(`${n.path}/`));
  return item?.key ?? null;
}
