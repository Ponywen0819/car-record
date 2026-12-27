import { useRef, useState } from 'react';
import { Field } from '@ponywen0819/ui-kit';
import type { FormProps } from '../../app/formRequest';
import { useServices } from '../../app/services';
import { useVehicleContext } from '../../app/vehicleContext';
import { NumberInput, TextInput } from '../../components/NumberInput';
import { FormLayout, SwitchRow } from '../../components/FormLayout';
import { errorMessage } from '../forms/formKit';
import { useFormChrome } from '../forms/useFormChrome';
import { deleteWithUndo } from '../dashboard/undoableActions';
import { useReminderRuleForm } from './useReminderRuleForm';

export function ReminderRuleForm(props: FormProps<Extract<FormProps['request'], { kind: 'reminderRule' }>>) {
  const { db } = useServices();
  const { vehicle, data, state, today } = useVehicleContext();
  const record = props.request.record;
  const form = useReminderRuleForm({
    db,
    vehicle,
    record,
    existingKeys: data.reminderRules.map((r) => r.itemKey),
    today,
    currentOdometer: state.estimate?.value ?? null,
  });
  const chrome = useFormChrome(props, form, form.isEdit ? '已更新提醒規則' : '已新增提醒規則');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const deleteBusy = useRef(false);
  const { values, setField, errors } = form;
  const busy = form.saving || deleting;

  const snoozeParts = [
    record?.snoozeUntilOdometer !== undefined ? `${record.snoozeUntilOdometer.toLocaleString()} km` : '',
    record?.snoozeUntilDate ?? '',
  ].filter(Boolean);

  const onDelete = async () => {
    if (!record || deleteBusy.current || form.saving) return;
    deleteBusy.current = true;
    setDeleting(true);
    setDeleteError(null);
    try {
      const undoable = await deleteWithUndo(db, 'reminderRules', record.id, `「${record.label}」提醒`);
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
      title={form.isEdit ? '編輯提醒' : '新增提醒'}
      chrome={props.chrome}
      backHref="/settings"
      onCancel={props.onCancel}
      onSave={() => {
        if (!deleting) void chrome.save();
      }}
      saving={busy}
      error={chrome.saveError ?? deleteError}
    >
      <Field label="保養項目">
        {(p) => (
          <select {...p} className="ui-input" value={values.itemKey} onChange={(e) => form.selectItem(e.target.value)}>
            {form.itemOptions.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        )}
      </Field>
      <TextInput label="顯示名稱" value={values.label} onChange={(v) => setField('label', v)} error={errors.label} enterKeyHint="next" />
      <div className="field-row">
        <NumberInput label="每隔里程" suffix="km" inputMode="numeric" value={values.everyKm} onChange={(v) => setField('everyKm', v)} error={errors.everyKm} enterKeyHint="next" />
        <NumberInput label="每隔時間" suffix="個月" inputMode="numeric" value={values.everyMonths} onChange={(v) => setField('everyMonths', v)} error={errors.everyMonths} enterKeyHint="done" />
      </div>
      <div className="ui-field-hint">里程或時間哪個先到就先提醒；只填一個也可以。</div>
      <SwitchRow label="啟用提醒" checked={values.enabled} onChange={(v) => setField('enabled', v)} />
      {form.snoozed ? (
        <div className="hint-box">
          已延後提醒{snoozeParts.length > 0 ? `至 ${snoozeParts.join(' / ')}` : ''}
          <button type="button" className="plain-button" style={{ marginLeft: 8, minHeight: 40, verticalAlign: 'middle' }} onClick={form.clearSnooze}>
            取消延後
          </button>
        </div>
      ) : null}
      {record ? (
        <button type="button" className="danger-link" disabled={busy} onClick={() => void onDelete()}>
          {deleting ? '刪除中…' : '刪除此提醒規則'}
        </button>
      ) : null}
    </FormLayout>
  );
}
