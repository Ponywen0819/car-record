import { DEADLINE_KINDS } from '@car-record/shared';
import type { FormProps } from '../../app/formRequest';
import { useServices } from '../../app/services';
import { useVehicleContext } from '../../app/vehicleContext';
import { ChipField } from '../../components/ChipField';
import { FormLayout } from '../../components/FormLayout';
import { NumberInput, TextArea, TextInput } from '../../components/NumberInput';
import { DeleteButton, useRecordDeletion } from '../forms/recordDeletion';
import { useFormChrome } from '../forms/useFormChrome';
import { useDeadlineForm } from './useDeadlineForm';

export function DeadlineForm(props: FormProps<Extract<FormProps['request'], { kind: 'deadline' }>>) {
  const { db } = useServices();
  const { vehicle } = useVehicleContext();
  const record = props.request.record;
  const form = useDeadlineForm({ db, vehicle, record });
  const chrome = useFormChrome(props, form, form.isEdit ? '已更新到期提醒' : '已新增到期提醒');
  const { deleting, deleteError, onDelete } = useRecordDeletion({
    table: 'deadlines',
    id: record?.id,
    what: `「${record?.label}」`,
    saving: form.saving,
    onUndoable: props.onUndoable,
  });
  const { values, setField, errors } = form;
  const busy = form.saving || deleting;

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
      <ChipField
        label="類型"
        options={DEADLINE_KINDS.map((k) => ({ value: k.key, label: k.label }))}
        selected={[values.kind]}
        onToggle={form.selectKind}
      />
      <TextInput label="名稱" value={values.label} onChange={(v) => setField('label', v)} error={errors.label} enterKeyHint="next" />
      <TextInput label="到期日" type="date" value={values.dueDate} onChange={(v) => setField('dueDate', v)} error={errors.dueDate} />
      <div className="field-row">
        <NumberInput label="提前提醒" suffix="天" inputMode="numeric" value={values.remindDaysBefore} onChange={(v) => setField('remindDaysBefore', v)} error={errors.remindDaysBefore} enterKeyHint="next" />
        <NumberInput label="每隔（選填）" suffix="個月" inputMode="numeric" value={values.repeatEveryMonths} onChange={(v) => setField('repeatEveryMonths', v)} error={errors.repeatEveryMonths} enterKeyHint="done" hint="完成後自動排下一次" />
      </div>
      <TextArea label="備註" value={values.note} onChange={(v) => setField('note', v)} />
      {record ? <DeleteButton label="刪除此到期提醒" disabled={busy} deleting={deleting} onDelete={onDelete} /> : null}
    </FormLayout>
  );
}
