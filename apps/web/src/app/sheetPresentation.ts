export interface SheetPresentation {
  /** Show the advanced fields from the start (no "more fields" step). */
  startExpanded: boolean;
}

/**
 * Phone: iOS bottom sheet (SPEC §5.2), collapsed until the user asks for more fields.
 * Desktop: a plain modal, which shows every field at once.
 */
export function sheetPresentation(desktop: boolean): SheetPresentation {
  return { startExpanded: desktop };
}
