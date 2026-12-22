import { describe, expect, it } from 'vitest';
import { sheetPresentation } from './sheetPresentation';

describe('sheetPresentation', () => {
  it('phone: the bottom sheet starts collapsed behind the fields step', () => {
    expect(sheetPresentation(false)).toEqual({ startExpanded: false });
  });

  it('desktop: the modal dialog shows every field from the start', () => {
    expect(sheetPresentation(true)).toEqual({ startExpanded: true });
  });
});
