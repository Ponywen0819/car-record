import { matchesMedia, useMediaQuery } from '@ponywen0819/ui-kit';

export { useMediaQuery };

export const DESKTOP_QUERY = '(min-width: 992px)';

export function useIsDesktop(): boolean {
  return useMediaQuery(DESKTOP_QUERY);
}

export function isDesktopNow(): boolean {
  return matchesMedia(DESKTOP_QUERY);
}
