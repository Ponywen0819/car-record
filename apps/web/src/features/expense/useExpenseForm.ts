import { useCallback } from 'react';
import type { ExpenseCategory, ExpenseRecord } from '@car-record/shared';
import { lastValue } from '../../domain';
import { saveRecord, type Draft } from '../../db/repository';
import { compact, formatInputNumber } from '../../lib/format';
import { entryIdentity, useEntryForm, useReceiptInvoice } from '../forms/entryForm';
import {
  isValidISODate,
  readNumber,
  trimOrUndefined,
  WHOLE_MONTHS_RULE,
  type EntryFormContext,
  type SubmitResult,
} from '../forms/formKit';

interface ExpenseFormValues {
  date: string;
  category: ExpenseCategory;
  cost: string;
  odometer: string;
  note: string;
  recurring: boolean;
  everyMonths: string;
  invoiceNumber: string;
}

export interface UseExpenseFormOptions extends EntryFormContext {
  expenseRecords: ExpenseRecord[];
  record?: ExpenseRecord;
  duplicateOf?: ExpenseRecord;
}

function initialValues(o: UseExpenseFormOptions): ExpenseFormValues {
  const r = o.record;
  if (r) {
    return {
      date: r.date,
      category: r.category,
      cost: formatInputNumber(r.cost),
      odometer: formatInputNumber(r.odometer),
      note: r.note ?? '',
      recurring: r.recurring !== undefined,
      everyMonths: formatInputNumber(r.recurring?.everyMonths ?? 12),
      invoiceNumber: r.invoiceNumber ?? '',
    };
  }
  const d = o.duplicateOf;
  return {
    date: o.today,
    category: d?.category ?? lastValue(o.expenseRecords, 'category') ?? 'other',
    cost: formatInputNumber(d?.cost),
    odometer: '',
    note: d?.note ?? '',
    recurring: d?.recurring !== undefined,
    everyMonths: formatInputNumber(d?.recurring?.everyMonths ?? 12),
    invoiceNumber: '',
  };
}

function validate(values: ExpenseFormValues) {
  const errors: Record<string, string> = {};
  if (!isValidISODate(values.date)) errors.date = '請選擇日期';
  const cost = readNumber(values.cost, 'cost', errors, { required: '請輸入金額' });
  const odometer = readNumber(values.odometer, 'odometer', errors);
  const monthsRule = { ...WHOLE_MONTHS_RULE, required: WHOLE_MONTHS_RULE.invalid };
  const everyMonths = values.recurring ? readNumber(values.everyMonths, 'everyMonths', errors, monthsRule) : undefined;
  return { errors, cost, odometer, everyMonths };
}

export function useExpenseForm(o: UseExpenseFormOptions) {
  const form = useEntryForm(o, () => initialValues(o));
  const { values, setErrors, guard, run } = form;
  const applyInvoice = useReceiptInvoice(form, o.expenseRecords, o.record?.id);

  const submit = useCallback(async (): Promise<SubmitResult<ExpenseRecord>> => {
    const { errors, cost, odometer, everyMonths } = validate(values);
    setErrors(errors);
    if (Object.keys(errors).length > 0 || cost === undefined) return { ok: false, reason: 'invalid' };
    if (odometer !== undefined && !guard.allow(odometer, values.date)) return { ok: false, reason: 'warning' };

    const draft = compact({
      ...entryIdentity(o.record, o.vehicle.id),
      date: values.date,
      category: values.category,
      cost,
      odometer,
      recurring: everyMonths !== undefined ? { everyMonths } : undefined,
      invoiceNumber: values.invoiceNumber || undefined,
      note: trimOrUndefined(values.note),
    });
    return run(() => saveRecord(o.db, 'expenses', draft as Draft<'expenses'>, o.now?.()));
  }, [values, setErrors, guard, o, run]);

  return {
    values,
    setField: form.setField,
    applyInvoice,
    errors: form.errors,
    warning: guard.warning,
    dirty: form.dirty,
    saving: form.saving,
    isEdit: o.record !== undefined,
    odometerPlaceholder: formatInputNumber(o.estimate),
    submit,
  };
}
