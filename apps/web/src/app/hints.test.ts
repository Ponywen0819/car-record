import { describe, expect, it } from 'vitest';
import { hint } from './hints';

describe('hint', () => {
  it('keeps the phone (touch) wording unchanged', () => {
    expect(hint('records', false)).toBe('左滑刪除 · 右滑複製 · 長按更多');
    expect(hint('recordsEmpty', false)).toBe('還沒有紀錄。點下方 ＋ 新增，長按 ＋ 直接記加油。');
    expect(hint('reminders', false)).toBe('右滑：完成並記錄保養 · 左滑：延後 · 點一下：更多動作');
    expect(hint('stats', false)).toBe('左右滑切換期間 · 點圖表看數值');
  });

  it('describes mouse / keyboard use on desktop', () => {
    expect(hint('records', true)).toBe('點一下編輯 · 滑鼠移到列上可複製、刪除 · 右鍵更多');
    expect(hint('recordsEmpty', true)).toBe('還沒有紀錄。點左側「＋ 新增紀錄」，或按 N 直接記加油。');
    expect(hint('reminders', true)).toBe('滑鼠移到列上可完成、延後 · 點一下或右鍵：更多動作');
    expect(hint('stats', true)).toBe('滑鼠移到圖表上看數值');
  });
});
