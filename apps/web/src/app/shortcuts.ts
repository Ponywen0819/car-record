import { NAV_ITEMS } from './navigation';
import type { AddKind } from './deepLink';

export interface ShortcutKeyEvent {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  repeat?: boolean;
  target: EventTarget | null;
}

export interface ShortcutOptions {
  onAdd: (kind: AddKind) => void;
  onNavigate: (path: string) => void;
  /** True while a dialog / menu is open (keys belong to it). */
  isBlocked: () => boolean;
  now?: () => number;
}

const PREFIX_MS = 1500;

function isEditable(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable || target.contentEditable === 'true') return true;
  return ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
}

/**
 * Desktop keyboard shortcuts: N = new fuel record, G then H/R/S/T/C = go to a page.
 * Returns whether the key was handled (the caller then calls preventDefault).
 */
export function createShortcutHandler(opts: ShortcutOptions): (e: ShortcutKeyEvent) => boolean {
  const now = opts.now ?? (() => Date.now());
  let prefixAt: number | null = null;

  return (e) => {
    if (e.key === 'Shift' || e.key === 'CapsLock') return false;
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || isEditable(e.target) || opts.isBlocked()) {
      prefixAt = null;
      return false;
    }
    const k = e.key.toLowerCase();
    if (prefixAt !== null) {
      const fresh = now() - prefixAt <= PREFIX_MS;
      prefixAt = null;
      const item = fresh ? NAV_ITEMS.find((n) => n.shortcut === k) : undefined;
      if (item) {
        opts.onNavigate(item.path);
        return true;
      }
      if (fresh) return false;
    }
    if (k === 'g') {
      prefixAt = now();
      return true;
    }
    if (k === 'n') {
      opts.onAdd('fuel');
      return true;
    }
    return false;
  };
}
