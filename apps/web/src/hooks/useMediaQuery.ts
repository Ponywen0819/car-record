import { useEffect, useState } from 'react';

/** Wide-window layout (side nav, dialog forms) from Ionic's "lg" breakpoint up. */
export const DESKTOP_QUERY = '(min-width: 992px)';

function matches(query: string): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia(query).matches
    : false;
}

export function useMediaQuery(query: string): boolean {
  const [value, setValue] = useState(() => matches(query));
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const mql = window.matchMedia(query);
    const onChange = (e: MediaQueryListEvent) => setValue(e.matches);
    setValue(mql.matches);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, [query]);
  return value;
}

export function useIsDesktop(): boolean {
  return useMediaQuery(DESKTOP_QUERY);
}

/** Non-hook read, for callbacks (e.g. toasts). */
export function isDesktopNow(): boolean {
  return matches(DESKTOP_QUERY);
}
