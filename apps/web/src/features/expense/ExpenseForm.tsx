import { EXPENSE_CATEGORIES } from '@car-record/shared';
import type { FormProps } from '../../app/formRequest';
import { ChipField } from '../../components/ChipField';
import { FormLayout, MoreFieldsButton, SwitchRow } from '../../components/FormLayout';
import { NumberInput, TextArea } from '../../components/NumberInput';
import { DateField } from '../forms/EntryFields';
import { useEntryContext, useInvoiceScan } from '../forms/entryForm';
import { ReceiptScanButton } from '../forms/ReceiptScanButton';
import { scanReceipt } from '../forms/receiptScan';
import { useFormChrome } from '../forms/useFormChrome';
import { useExpenseForm } from './useExpenseForm';

export function ExpenseForm(props: FormProps<Extract<FormProps['request'], { kind: 'expense' }>>) {
  const { context, data } = useEntryContext();
  const form = useExpenseForm({
    ...context,
    expenseRecords: data.expenses,
    record: props.request.record,
    duplicateOf: props.request.duplicateOf,
  });
  const chrome = useFormChrome(props, form, form.isEdit ? '已更新費用' : '已儲存費用');
  const { values, setField, errors } = form;

  const onScan = useInvoiceScan(scanReceipt, props.request.record?.id, form.applyInvoice, '日期、金額，品項寫在備註');

  return (
    <FormLayout
      title={form.isEdit ? '編輯費用' : '記費用'}
      chrome={props.chrome}
      onCancel={props.onCancel}
      onSave={() => void chrome.save()}
      saving={form.saving}
      warning={form.warning}
      error={chrome.saveError}
    >
      <ReceiptScanButton onScan={onScan} />
      <ChipField
        label="分類"
        options={EXPENSE_CATEGORIES.map((c) => ({ value: c.key, label: c.label }))}
        selected={[values.category]}
        onToggle={(c) => setField('category', c)}
      />
      <div className="field-row">
        <NumberInput
          label="金額"
          suffix="元"
          inputMode="numeric"
          value={values.cost}
          onChange={(v) => setField('cost', v)}
          enterKeyHint="done"
          error={errors.cost}
        />
        <DateField value={values.date} error={errors.date} onChange={(v) => setField('date', v)} />
      </div>
      <SwitchRow label="週期性支出" hint="例如保險每 12 個月" checked={values.recurring} onChange={(v) => setField('recurring', v)} />
      {values.recurring ? (
        <NumberInput
          label="每幾個月"
          suffix="個月"
          inputMode="numeric"
          value={values.everyMonths}
          onChange={(v) => setField('everyMonths', v)}
          enterKeyHint="done"
          error={errors.everyMonths}
        />
      ) : null}
      {chrome.advanced ? (
        <>
          <NumberInput
            label="里程（選填）"
            suffix="km"
            inputMode="numeric"
            value={values.odometer}
            placeholder={form.odometerPlaceholder}
            onChange={(v) => setField('odometer', v)}
            enterKeyHint="done"
            error={errors.odometer}
          />
          <TextArea label="備註" value={values.note} onChange={(v) => setField('note', v)} />
        </>
      ) : (
        <MoreFieldsButton label="里程、備註" onClick={chrome.expand} />
      )}
    </FormLayout>
  );
}
