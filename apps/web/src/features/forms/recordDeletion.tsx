import { useRef, useState } from 'react';
import { Button } from '@ponywen0819/ui-kit';
import { useServices } from '../../app/services';
import { deleteWithUndo, type Undoable } from '../dashboard/undoableActions';
import { errorMessage } from './formKit';

export function useRecordDeletion(options: {
  table: 'reminderRules' | 'deadlines';
  id: string | undefined;
  what: string;
  saving: boolean;
  onUndoable: (undoable: Undoable) => void;
}) {
  const { db } = useServices();
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const deleteBusy = useRef(false);

  const onDelete = async () => {
    if (!options.id || deleteBusy.current || options.saving) return;
    deleteBusy.current = true;
    setDeleting(true);
    setDeleteError(null);
    try {
      options.onUndoable(await deleteWithUndo(db, options.table, options.id, options.what));
    } catch (e) {
      setDeleteError(errorMessage(e));
    } finally {
      deleteBusy.current = false;
      setDeleting(false);
    }
  };

  return { deleting, deleteError, onDelete };
}

export function DeleteButton(props: { label: string; disabled: boolean; deleting: boolean; onDelete: () => Promise<void> }) {
  return (
    <Button variant="danger" className="form-delete" disabled={props.disabled} onClick={() => void props.onDelete()}>
      {props.deleting ? '刪除中…' : props.label}
    </Button>
  );
}
