import { describe, expect, it } from 'vitest';
import { sheetPresentation } from './sheetPresentation';

describe('sheetPresentation', () => {
  it('phone: the iOS bottom sheet exactly as before', () => {
    expect(sheetPresentation(false)).toEqual({
      breakpoints: [0, 0.88, 1],
      initialBreakpoint: 0.88,
      handleBehavior: 'cycle',
      startExpanded: false,
      cssClass: undefined,
    });
  });

  it('desktop: a centred dialog with every field shown', () => {
    expect(sheetPresentation(true)).toEqual({
      breakpoints: undefined,
      initialBreakpoint: undefined,
      handleBehavior: undefined,
      startExpanded: true,
      cssClass: 'form-dialog',
    });
  });
});
