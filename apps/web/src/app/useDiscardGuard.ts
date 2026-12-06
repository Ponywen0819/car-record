import { useCallback } from 'react';
import { useActionSheet, useConfirm } from '@ponywen0819/ui-kit';

const TITLE = '要捨棄尚未儲存的內容嗎？';

/** Ask before discarding unsaved form changes: action sheet on phone, confirm dialog on desktop. */
export function useDiscardGuard(desktop: boolean): (dirty: boolean) => Promise<boolean> {
  const presentSheet = useActionSheet();
  const confirm = useConfirm();

  return useCallback(
    async (dirty: boolean): Promise<boolean> => {
      if (!dirty) return true;
      if (desktop) {
        return confirm({
          title: TITLE,
          confirmText: '捨棄',
          cancelText: '繼續編輯',
          destructive: true,
        });
      }
      const chosen = await presentSheet({
        header: TITLE,
        buttons: [
          { text: '捨棄', role: 'destructive' },
          { text: '繼續編輯', role: 'cancel' },
        ],
      });
      return chosen?.role === 'destructive';
    },
    [desktop, presentSheet, confirm],
  );
}
