import type { FormProps } from '../../app/formRequest';
import { ChipField } from '../../components/ChipField';
import { FormLayout, MoreFieldsButton, SwitchRow } from '../../components/FormLayout';
import { NumberInput, TextArea } from '../../components/NumberInput';
import { formatKm } from '../../lib/format';
import { DateField, OdometerField, SuggestionInput } from '../forms/EntryFields';
import { useEntryContext, useInvoiceScan } from '../forms/entryForm';
import { ReceiptScanButton } from '../forms/ReceiptScanButton';
import { useFormChrome } from '../forms/useFormChrome';
import { scanFuelReceipt } from './receiptScan';
import { useFuelForm, type PriceField } from './useFuelForm';

const GRADES = ['92', '95', '98', '柴油'];

function FuelPriceFields({ form, amountLabel }: { form: ReturnType<typeof useFuelForm>; amountLabel: string }) {
  const { values, setField, errors } = form;
  const derivedHint = (field: PriceField) => (form.derived === field ? '自動計算' : undefined);
  return (
    <>
      <div className="field-row">
        <NumberInput
          label={amountLabel}
          suffix={form.unit}
          value={values.amount}
          onChange={(v) => setField('amount', v)}
          enterKeyHint="next"
          error={errors.amount}
          hint={derivedHint('amount')}
        />
        <NumberInput
          label="總價"
          suffix="元"
          inputMode="numeric"
          value={values.total}
          onChange={(v) => setField('total', v)}
          enterKeyHint="next"
          error={errors.total}
          hint={derivedHint('total')}
        />
      </div>
      <NumberInput
        label={`單價（元/${form.unit}）`}
        value={values.unitPrice}
        onChange={(v) => setField('unitPrice', v)}
        enterKeyHint="done"
        error={errors.unitPrice}
        hint={derivedHint('unitPrice') ?? '總價、油量、單價填任兩個即可'}
      />
    </>
  );
}

export function FuelForm(props: FormProps<Extract<FormProps['request'], { kind: 'fuel' }>>) {
  const { context, data, state } = useEntryContext();
  const { vehicle } = context;
  const form = useFuelForm({
    ...context,
    fuelRecords: data.fuel,
    record: props.request.record,
    duplicateOf: props.request.duplicateOf,
  });
  const chrome = useFormChrome(props, form, form.isEdit ? '已更新加油紀錄' : '已儲存加油紀錄');
  const ev = vehicle.fuelType === 'ev';
  const { values, setField, errors } = form;

  const onScan = useInvoiceScan(scanFuelReceipt, props.request.record?.id, form.applyInvoice, '日期、油量、單價、總價，請確認里程與是否加滿');
  const last = state.estimate?.last;
  const odoHint = last ? `上次 ${formatKm(last.odometer)}（${last.date}）` : undefined;

  return (
    <FormLayout
      title={form.isEdit ? (ev ? '編輯充電' : '編輯加油') : ev ? '記充電' : '記加油'}
      chrome={props.chrome}
      onCancel={props.onCancel}
      onSave={() => void chrome.save()}
      saving={form.saving}
      warning={form.warning}
      error={chrome.saveError}
    >
      {!ev ? <ReceiptScanButton onScan={onScan} /> : null}
      <div className="field-row">
        <DateField value={values.date} error={errors.date} onChange={(v) => setField('date', v)} />
        <OdometerField value={values.odometer} error={errors.odometer} hint={odoHint} onChange={(v) => setField('odometer', v)} />
      </div>
      <FuelPriceFields form={form} amountLabel={ev ? '電量' : '油量'} />
      <SwitchRow
        label={ev ? '充飽' : '加滿'}
        hint="計算油耗需要加滿的紀錄"
        checked={values.isFull}
        onChange={(v) => setField('isFull', v)}
      />
      <SuggestionInput
        label={ev ? '充電站' : '加油站'}
        value={values.station}
        onChange={(v) => setField('station', v)}
        listId="station-options"
        history={data.fuel.map((f) => f.station)}
      />
      {!ev ? (
        <ChipField
          label="油品"
          options={GRADES.map((g) => ({ value: g, label: g }))}
          selected={values.grade ? [values.grade] : []}
          onToggle={(g) => setField('grade', values.grade === g ? '' : g)}
        />
      ) : null}
      {chrome.advanced ? (
        <TextArea label="備註" value={values.note} onChange={(v) => setField('note', v)} />
      ) : (
        <MoreFieldsButton label="備註" onClick={chrome.expand} />
      )}
    </FormLayout>
  );
}
