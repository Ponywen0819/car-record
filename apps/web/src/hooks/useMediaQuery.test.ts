import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { DESKTOP_QUERY, isDesktopNow, useIsDesktop, useMediaQuery } from './useMediaQuery';

/** A controllable matchMedia: `set(true)` flips every query and fires change listeners. */
function fakeMatchMedia(initial: boolean) {
  let matches = initial;
  const listeners = new Set<(e: MediaQueryListEvent) => void>();
  const original = window.matchMedia;
  window.matchMedia = vi.fn((query: string) => ({
    get matches() {
      return matches;
    },
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: (_: string, cb: (e: MediaQueryListEvent) => void) => listeners.add(cb),
    removeEventListener: (_: string, cb: (e: MediaQueryListEvent) => void) => listeners.delete(cb),
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
  return {
    set(v: boolean) {
      matches = v;
      listeners.forEach((cb) => cb({ matches: v } as MediaQueryListEvent));
    },
    listeners,
    restore() {
      window.matchMedia = original;
    },
  };
}

let mm: ReturnType<typeof fakeMatchMedia> | null = null;
afterEach(() => {
  mm?.restore();
  mm = null;
});

describe('useMediaQuery', () => {
  it('desktop starts at 992px wide (Ionic "lg")', () => {
    expect(DESKTOP_QUERY).toBe('(min-width: 992px)');
  });

  it('returns the current match and follows changes', () => {
    mm = fakeMatchMedia(false);
    const { result } = renderHook(() => useMediaQuery('(min-width: 992px)'));
    expect(result.current).toBe(false);
    act(() => mm!.set(true));
    expect(result.current).toBe(true);
    act(() => mm!.set(false));
    expect(result.current).toBe(false);
  });

  it('removes its listener on unmount', () => {
    mm = fakeMatchMedia(false);
    const { unmount } = renderHook(() => useIsDesktop());
    expect(mm.listeners.size).toBe(1);
    unmount();
    expect(mm.listeners.size).toBe(0);
  });

  it('useIsDesktop / isDesktopNow read the desktop query', () => {
    mm = fakeMatchMedia(true);
    const { result } = renderHook(() => useIsDesktop());
    expect(result.current).toBe(true);
    expect(isDesktopNow()).toBe(true);
    expect(window.matchMedia).toHaveBeenCalledWith(DESKTOP_QUERY);
  });
});
