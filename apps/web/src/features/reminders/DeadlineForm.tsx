import { useRef, useState } from 'react';
import { DEADLINE_KINDS } from '@car-record/shared';
import type { FormProps } from '../../app/formRequest';
import { useServices } from '../../app/services';
import { useVehicleContext } from '../../app/vehicleContext';
import { Button, ChipSelect } from '@ponywen0819/ui-kit';
import { FormLayout } from '../../components/FormLayout';
import { NumberInput, TextArea, TextInput } from '../../components/NumberInput';
import { errorMessage } from '../forms/formKit';
import { useFormChrome } from '../forms/useFormChrome';
import { deleteWithUndo } from '../dashboard/undoableActions';
import { useDeadlineForm } from './useDeadlineForm';

export function DeadlineForm(props: FormProps<Extract<FormProps['request'], { kind: 'deadline' }>>) {
  const { db } = useServices();
  const { vehicle } = useVehicleContext();
  const record = props.request.record;
  const form = useDeadlineForm({ db, vehicle, record });
  const chrome = useFormChrome(props, form, form.isEdit ? '已更新到期提醒' : '已新增到期提醒');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const deleteBusy = useRef(false);
  const { values, setField, errors } = form;
  const busy = form.saving || deleting;

  const onDelete = async () => {
    if (!record || deleteBusy.current || form.saving) return;
    deleteBusy.current = true;
    setDeleting(true);
    setDeleteError(null);
    try {
      const undoable = await deleteWithUndo(db, 'deadlines', record.id, `「${record.label}」`);
      props.onUndoable(undoable);
    } catch (e) {
      setDeleteError(errorMessage(e));
    } finally {
      deleteBusy.current = false;
      setDeleting(false);
    }
  };

  return (
    <FormLayout
      title={form.isEdit ? '編輯到期提醒' : '新增到期提醒'}
      chrome={props.chrome}
      backHref="/settings"
      onCancel={props.onCancel}
      onSave={() => {
        if (!deleting) void chrome.save();
      }}
      saving={busy}
      error={chrome.saveError ?? deleteError}
    >
      <div className="field">
        <span className="field-label">類型</span>
        <ChipSelect
          label="類型"
          options={DEADLINE_KINDS.map((k) => ({ value: k.key, label: k.label }))}
          selected={[values.kind]}
          onToggle={form.selectKind}
        />
      </div>
      <TextInput label="名稱" value={values.label} onChange={(v) => setField('label', v)} error={errors.label} enterKeyHint="next" />
      <TextInput label="到期日" type="date" value={values.dueDate} onChange={(v) => setField('dueDate', v)} error={errors.dueDate} />
      <div className="field-row">
        <NumberInput label="提前提醒" suffix="天" inputMode="numeric" value={values.remindDaysBefore} onChange={(v) => setField('remindDaysBefore', v)} error={errors.remindDaysBefore} enterKeyHint="next" />
        <NumberInput label="每隔（選填）" suffix="個月" inputMode="numeric" value={values.repeatEveryMonths} onChange={(v) => setField('repeatEveryMonths', v)} error={errors.repeatEveryMonths} enterKeyHint="done" hint="完成後自動排下一次" />
      </div>
      <TextArea label="備註" value={values.note} onChange={(v) => setField('note', v)} />
      {record ? (
        <Button variant="danger" className="form-delete" disabled={busy} onClick={() => void onDelete()}>
          {deleting ? '刪除中…' : '刪除此到期提醒'}
        </Button>
      ) : null}
    </FormLayout>
  );
}
