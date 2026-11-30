import { afterEach, describe, expect, it } from 'vitest';
import { TAB_BAR_ID, undoToastAnchor } from './useNotify';

afterEach(() => {
  document.getElementById(TAB_BAR_ID)?.remove();
});

describe('undoToastAnchor', () => {
  it('anchors above the phone tab bar when it exists', () => {
    expect(undoToastAnchor(false)).toBeUndefined();
    const bar = document.createElement('div');
    bar.id = TAB_BAR_ID;
    document.body.append(bar);
    expect(undoToastAnchor(false)).toBe(TAB_BAR_ID);
  });

  it('does not anchor to the (hidden) tab bar on desktop', () => {
    const bar = document.createElement('div');
    bar.id = TAB_BAR_ID;
    document.body.append(bar);
    expect(undoToastAnchor(true)).toBeUndefined();
  });
});
