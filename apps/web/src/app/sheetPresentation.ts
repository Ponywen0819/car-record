export interface SheetPresentation {
  breakpoints: number[] | undefined;
  initialBreakpoint: number | undefined;
  handleBehavior: 'cycle' | undefined;
  /** Show the advanced fields from the start (no "more fields" step). */
  startExpanded: boolean;
  cssClass: string | undefined;
}

/**
 * Phone: iOS bottom sheet (SPEC §5.2). Desktop: a plain modal, which Ionic shows as a
 * centred dialog on wide screens; `form-dialog` sizes it (global.css).
 */
export function sheetPresentation(desktop: boolean): SheetPresentation {
  return desktop
    ? { breakpoints: undefined, initialBreakpoint: undefined, handleBehavior: undefined, startExpanded: true, cssClass: 'form-dialog' }
    : { breakpoints: [0, 0.88, 1], initialBreakpoint: 0.88, handleBehavior: 'cycle', startExpanded: false, cssClass: undefined };
}
