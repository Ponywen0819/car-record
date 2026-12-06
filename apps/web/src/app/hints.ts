/** Gesture hints: touch wording on the phone, mouse / keyboard wording on desktop. */
const HINTS = {
  records: {
    touch: '左滑刪除 · 右滑複製 · 長按更多',
    desktop: '點一下編輯 · 滑鼠移到列上可複製、刪除 · 右鍵更多',
  },
  recordsEmpty: {
    touch: '還沒有紀錄。點下方 ＋ 新增，長按 ＋ 直接記加油。',
    desktop: '還沒有紀錄。點左側「＋ 新增紀錄」，或按 N 直接記加油。',
  },
  reminders: {
    touch: '右滑：完成並記錄保養 · 左滑：延後 · 點一下：更多動作',
    desktop: '滑鼠移到列上可完成、延後 · 點一下或右鍵：更多動作',
  },
  stats: {
    touch: '左右滑切換期間 · 點圖表看數值',
    desktop: '滑鼠移到圖表上看數值',
  },
} as const;

export type HintKey = keyof typeof HINTS;

export function hint(key: HintKey, desktop: boolean): string {
  return HINTS[key][desktop ? 'desktop' : 'touch'];
}
