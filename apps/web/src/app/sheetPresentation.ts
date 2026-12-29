export interface SheetPresentation {
  startExpanded: boolean;
}

export function sheetPresentation(desktop: boolean): SheetPresentation {
  return { startExpanded: desktop };
}
