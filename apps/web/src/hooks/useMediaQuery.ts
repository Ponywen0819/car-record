import { matchesMedia, useMediaQuery } from '@ponywen0819/ui-kit';

export { useMediaQuery };

/** Wide-window layout (side nav, dialog forms) from Ionic's "lg" breakpoint up. */
export const DESKTOP_QUERY = '(min-width: 992px)';

export function useIsDesktop(): boolean {
  return useMediaQuery(DESKTOP_QUERY);
}

/** Non-hook read, for callbacks (e.g. toasts). */
export function isDesktopNow(): boolean {
  return matchesMedia(DESKTOP_QUERY);
}
