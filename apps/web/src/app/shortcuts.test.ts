import { describe, expect, it, vi } from 'vitest';
import { createShortcutHandler, type ShortcutKeyEvent } from './shortcuts';

function key(k: string, extra: Partial<ShortcutKeyEvent> = {}): ShortcutKeyEvent {
  return { key: k, ctrlKey: false, metaKey: false, altKey: false, target: document.body, ...extra };
}

function setup(opts: { blocked?: boolean } = {}) {
  let now = 0;
  const onAdd = vi.fn();
  const onNavigate = vi.fn();
  const handle = createShortcutHandler({
    onAdd,
    onNavigate,
    isBlocked: () => opts.blocked ?? false,
    now: () => now,
  });
  return { handle, onAdd, onNavigate, advance: (ms: number) => (now += ms) };
}

describe('createShortcutHandler', () => {
  it('N opens a new fuel record', () => {
    const s = setup();
    expect(s.handle(key('n'))).toBe(true);
    expect(s.onAdd).toHaveBeenCalledWith('fuel');
    expect(s.handle(key('N'))).toBe(true);
    expect(s.onAdd).toHaveBeenCalledTimes(2);
  });

  it('G then a letter navigates', () => {
    const s = setup();
    for (const [k, path] of [
      ['h', '/home'],
      ['r', '/records'],
      ['s', '/stats'],
      ['t', '/reminders'],
      ['c', '/settings'],
    ] as const) {
      expect(s.handle(key('g'))).toBe(true);
      expect(s.handle(key(k))).toBe(true);
      expect(s.onNavigate).toHaveBeenLastCalledWith(path);
    }
    expect(s.onNavigate).toHaveBeenCalledTimes(5);
  });

  it('a letter without the G prefix does nothing', () => {
    const s = setup();
    expect(s.handle(key('h'))).toBe(false);
    expect(s.onNavigate).not.toHaveBeenCalled();
  });

  it('the G prefix expires after 1.5 s', () => {
    const s = setup();
    s.handle(key('g'));
    s.advance(1600);
    expect(s.handle(key('h'))).toBe(false);
    expect(s.onNavigate).not.toHaveBeenCalled();
  });

  it('an unknown key after G cancels the prefix', () => {
    const s = setup();
    s.handle(key('g'));
    expect(s.handle(key('x'))).toBe(false);
    expect(s.handle(key('h'))).toBe(false);
    expect(s.onNavigate).not.toHaveBeenCalled();
  });

  it('ignores keys typed into fields', () => {
    const s = setup();
    for (const tag of ['input', 'textarea', 'select']) {
      const el = document.createElement(tag);
      expect(s.handle(key('n', { target: el }))).toBe(false);
    }
    const editable = document.createElement('div');
    editable.contentEditable = 'true';
    expect(s.handle(key('n', { target: editable }))).toBe(false);
    expect(s.onAdd).not.toHaveBeenCalled();
  });

  it('ignores modified keys (browser shortcuts like Ctrl+N)', () => {
    const s = setup();
    expect(s.handle(key('n', { ctrlKey: true }))).toBe(false);
    expect(s.handle(key('n', { metaKey: true }))).toBe(false);
    expect(s.handle(key('n', { altKey: true }))).toBe(false);
    expect(s.onAdd).not.toHaveBeenCalled();
  });

  it('does nothing while a dialog is open', () => {
    const s = setup({ blocked: true });
    expect(s.handle(key('n'))).toBe(false);
    expect(s.handle(key('g'))).toBe(false);
    expect(s.handle(key('h'))).toBe(false);
    expect(s.onAdd).not.toHaveBeenCalled();
    expect(s.onNavigate).not.toHaveBeenCalled();
  });

  it('ignores bare Shift/CapsLock between G and the target key, and ignores repeated keys', () => {
    const s = setup();
    expect(s.handle(key('g'))).toBe(true);
    expect(s.handle(key('Shift'))).toBe(false);
    expect(s.handle(key('R'))).toBe(true);
    expect(s.onNavigate).toHaveBeenCalledWith('/records');

    expect(s.handle(key('n', { repeat: true }))).toBe(false);
    expect(s.onAdd).not.toHaveBeenCalled();
  });
});
