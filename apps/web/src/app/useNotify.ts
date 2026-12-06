import { useCallback } from 'react';
import { useToast } from '@ponywen0819/ui-kit';
import type { Undoable } from '../features/dashboard/undoableActions';
import { errorMessage } from '../features/forms/formKit';

/** Lightweight toasts (SPEC §5.5) and undo toasts (SPEC §5.2: undo instead of confirm). */
export function useNotify() {
  const showToast = useToast();

  const toast = useCallback(
    (message: string, color?: 'danger' | 'success' | 'warning') => {
      showToast({
        message,
        tone: color,
        duration: color === 'danger' ? 4000 : 1500,
        position: 'top',
      });
    },
    [showToast],
  );

  const undoToast = useCallback(
    (u: Undoable) => {
      showToast({
        message: u.message,
        duration: 5000,
        position: 'bottom',
        action: {
          label: '復原',
          onClick: () => {
            void u.undo().catch((e) => toast(`復原失敗：${errorMessage(e)}`, 'danger'));
          },
        },
      });
    },
    [showToast, toast],
  );

  /** Run an undoable action and show its toast; errors become an error toast. */
  const runUndoable = useCallback(
    async (action: () => Promise<Undoable>) => {
      try {
        undoToast(await action());
      } catch (e) {
        toast(`失敗：${errorMessage(e)}`, 'danger');
      }
    },
    [undoToast, toast],
  );

  return { toast, undoToast, runUndoable };
}
