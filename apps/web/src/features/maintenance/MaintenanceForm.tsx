import { MAINTENANCE_KINDS, MAINTENANCE_KIND_LABELS, maintenanceItemLabel } from '@car-record/shared';
import { ChipSelect } from '@ponywen0819/ui-kit';
import type { FormProps } from '../../app/formRequest';
import { ChipField } from '../../components/ChipField';
import { FormLayout, MoreFieldsButton } from '../../components/FormLayout';
import { NumberInput, TextArea } from '../../components/NumberInput';
import { formatKm, formatNumber } from '../../lib/format';
import { DateField, OdometerField, SuggestionInput } from '../forms/EntryFields';
import { useEntryContext, useInvoiceScan } from '../forms/entryForm';
import { ReceiptScanButton } from '../forms/ReceiptScanButton';
import { scanReceipt } from '../forms/receiptScan';
import { useFormChrome } from '../forms/useFormChrome';
import { useMaintenanceForm } from './useMaintenanceForm';

type MaintenanceFormState = ReturnType<typeof useMaintenanceForm>;

function ItemsField({ form }: { form: MaintenanceFormState }) {
  const { values, errors } = form;
  return (
    <div className={`field${errors.items ? ' has-error' : ''}`}>
      <span className="field-label">項目{form.dueKeys.length > 0 ? '（● 即將到期，已預先勾選）' : ''}</span>
      <ChipSelect
        label="保養項目"
        options={form.itemOptions}
        selected={values.items}
        hinted={form.dueKeys}
        hintLabel="即將到期"
        onToggle={form.toggleItem}
      />
      {errors.items ? (
        <div className="ui-field-error" role="alert">
          {errors.items}
        </div>
      ) : null}
    </div>
  );
}

function ItemCostFields({ form }: { form: MaintenanceFormState }) {
  const { values, errors } = form;
  return (
    <div className="field">
      <span className="field-label">逐項費用（選填）</span>
      {values.items.map((k, i) => (
        <NumberInput
          key={k}
          label={maintenanceItemLabel(k)}
          suffix="元"
          inputMode="numeric"
          value={values.itemCosts[k] ?? ''}
          onChange={(v) => form.setItemCost(k, v)}
          enterKeyHint={i === values.items.length - 1 ? 'done' : 'next'}
          error={errors[`itemCost.${k}`]}
        />
      ))}
    </div>
  );
}

export function MaintenanceForm(props: FormProps<Extract<FormProps['request'], { kind: 'maintenance' }>>) {
  const { context, data, state } = useEntryContext();
  const form = useMaintenanceForm({
    ...context,
    maintenanceRecords: data.maintenance,
    reminderStatuses: state.reminders,
    record: props.request.record,
    duplicateOf: props.request.duplicateOf,
    preselect: props.request.preselect,
  });
  const chrome = useFormChrome(props, form, form.isEdit ? '已更新保養紀錄' : '已儲存保養紀錄');
  const { values, setField, errors } = form;

  const onScan = useInvoiceScan(scanReceipt, props.request.record?.id, form.applyInvoice, '日期、金額，品項寫在備註，請選擇保養項目');
  const last = state.estimate?.last;

  return (
    <FormLayout
      title={form.isEdit ? '編輯保養' : '記保養'}
      chrome={props.chrome}
      onCancel={props.onCancel}
      onSave={() => void chrome.save()}
      saving={form.saving}
      warning={form.warning}
      error={chrome.saveError}
    >
      <ReceiptScanButton onScan={onScan} />
      <div className="field-row">
        <DateField value={values.date} error={errors.date} onChange={(v) => setField('date', v)} />
        <OdometerField
          value={values.odometer}
          error={errors.odometer}
          hint={last ? `上次 ${formatKm(last.odometer)}` : undefined}
          onChange={(v) => setField('odometer', v)}
        />
      </div>
      <ChipField
        label="類型"
        options={MAINTENANCE_KINDS.map((k) => ({ value: k, label: MAINTENANCE_KIND_LABELS[k] }))}
        selected={[values.kind]}
        onToggle={(k) => setField('kind', k)}
      />
      <ItemsField form={form} />
      <NumberInput
        label="費用（總額）"
        suffix="元"
        inputMode="numeric"
        value={values.cost}
        onChange={(v) => setField('cost', v)}
        placeholder={form.itemsTotal !== null ? formatNumber(form.itemsTotal) : undefined}
        hint={form.itemsTotal !== null && !values.cost ? `留空則用逐項合計 ${formatNumber(form.itemsTotal)} 元` : undefined}
        enterKeyHint="next"
        error={errors.cost}
      />
      <SuggestionInput
        label="保養廠"
        value={values.shop}
        onChange={(v) => setField('shop', v)}
        listId="shop-options"
        history={data.maintenance.map((m) => m.shop)}
      />
      {chrome.advanced ? (
        <>
          {values.items.length > 0 ? <ItemCostFields form={form} /> : null}
          <TextArea label="備註" value={values.note} onChange={(v) => setField('note', v)} />
        </>
      ) : (
        <MoreFieldsButton label="逐項費用、備註" onClick={chrome.expand} />
      )}
    </FormLayout>
  );
}
