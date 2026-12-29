import { useCallback, useState } from 'react';
import type { FuelRecord } from '@car-record/shared';
import { lastValue, solvePrice, type FuelInvoiceFill, type PriceInput } from '../../domain';
import { saveRecord, type Draft } from '../../db/repository';
import { compact, formatInputNumber, isBlank, parseDecimal } from '../../lib/format';
import { entryIdentity, findByInvoiceNumber, useEntryForm, type InvoiceApplyResult } from '../forms/entryForm';
import { isValidISODate, readNumber, trimOrUndefined, type EntryFormContext, type SubmitResult } from '../forms/formKit';

export type PriceField = 'amount' | 'unitPrice' | 'total';
const PRICE_FIELDS: readonly PriceField[] = ['amount', 'unitPrice', 'total'];

interface FuelFormValues {
  date: string;
  odometer: string;
  amount: string;
  unitPrice: string;
  total: string;
  isFull: boolean;
  station: string;
  grade: string;
  note: string;
  invoiceNumber: string;
}

export interface UseFuelFormOptions extends EntryFormContext {
  fuelRecords: FuelRecord[];
  record?: FuelRecord;
  duplicateOf?: FuelRecord;
}

interface PriceState {
  queue: PriceField[];
  derived: PriceField | null;
}

function applyPriceEdit(
  values: FuelFormValues,
  state: PriceState,
  field: PriceField,
  raw: string,
): { values: FuelFormValues; state: PriceState } {
  const next = { ...values, [field]: raw };
  let queue = state.queue.filter((f) => f !== field);
  if (!isBlank(raw)) queue = [field, ...queue].slice(0, 2);
  let derived = state.derived === field ? null : state.derived;

  if (queue.length === 2) {
    const target = PRICE_FIELDS.find((f) => !queue.includes(f))!;
    const input: PriceInput = {};
    let usable = true;
    for (const f of queue) {
      const n = parseDecimal(next[f]);
      if (n === undefined || !Number.isFinite(n) || n <= 0) usable = false;
      else input[f] = n;
    }
    if (usable) {
      const solved = solvePrice(input)[target];
      if (solved !== undefined) {
        next[target] = String(solved);
        derived = target;
      }
    } else if (derived) {
      next[derived] = '';
      derived = null;
    }
  } else if (derived) {
    next[derived] = '';
    derived = null;
  }
  return { values: next, state: { queue, derived } };
}

function initialValues(o: UseFuelFormOptions): FuelFormValues {
  const r = o.record;
  if (r) {
    return {
      date: r.date,
      odometer: formatInputNumber(r.odometer),
      amount: formatInputNumber(r.amount),
      unitPrice: formatInputNumber(r.unitPrice),
      total: formatInputNumber(r.cost),
      isFull: r.isFull,
      station: r.station ?? '',
      grade: r.grade ?? '',
      note: r.note ?? '',
      invoiceNumber: r.invoiceNumber ?? '',
    };
  }
  const d = o.duplicateOf;
  return {
    date: o.today,
    odometer: formatInputNumber(o.estimate),
    amount: formatInputNumber(d?.amount),
    unitPrice: formatInputNumber(d?.unitPrice),
    total: formatInputNumber(d?.cost),
    isFull: d?.isFull ?? true,
    station: d?.station ?? lastValue(o.fuelRecords, 'station') ?? '',
    grade: d?.grade ?? lastValue(o.fuelRecords, 'grade') ?? '',
    note: d?.note ?? '',
    invoiceNumber: '',
  };
}

function validate(values: FuelFormValues, noun: string) {
  const errors: Record<string, string> = {};
  if (!isValidISODate(values.date)) errors.date = '請選擇日期';
  const odometer = readNumber(values.odometer, 'odometer', errors, { required: '請輸入里程' });
  const amount = readNumber(values.amount, 'amount', errors, { required: `請輸入${noun}`, positive: `${noun}需大於 0` });
  const unitPrice = readNumber(values.unitPrice, 'unitPrice', errors);
  const total = readNumber(values.total, 'total', errors);
  return { errors, odometer, amount, unitPrice, total };
}

function completePrices(amount: number, unitPrice: number | undefined, total: number | undefined) {
  const solved = unitPrice === undefined || total === undefined ? solvePrice({ amount, unitPrice, total }) : {};
  return { amount: solved.amount ?? amount, unitPrice: unitPrice ?? solved.unitPrice, cost: total ?? solved.total };
}

function initialPriceState(values: FuelFormValues): PriceState {
  const filled = (['total', 'amount', 'unitPrice'] as const).filter((f) => !isBlank(values[f]));
  return { queue: filled.slice(0, 2), derived: null };
}

export function useFuelForm(o: UseFuelFormOptions) {
  const form = useEntryForm(o, () => initialValues(o));
  const { values, setValues, setErrors, clearErrors, guard, run } = form;
  const [price, setPrice] = useState(() => initialPriceState(form.initial));
  const isEv = o.vehicle.fuelType === 'ev';

  const setField = useCallback(
    <K extends keyof FuelFormValues>(key: K, value: FuelFormValues[K]) => {
      if (key === 'amount' || key === 'unitPrice' || key === 'total') {
        const res = applyPriceEdit(values, price, key, value as string);
        setValues(res.values);
        setPrice(res.state);
        clearErrors('amount', 'unitPrice', 'total');
        return;
      }
      form.setField(key, value);
    },
    [values, price, setValues, clearErrors, form],
  );

  const applyInvoice = useCallback(
    (fill: FuelInvoiceFill): InvoiceApplyResult<FuelRecord> => {
      const duplicate = findByInvoiceNumber(o.fuelRecords, fill.invoiceNumber, o.record?.id);
      if (duplicate) return { ok: false, duplicateOf: duplicate };

      setValues((prev) => ({
        ...prev,
        date: fill.date,
        amount: formatInputNumber(fill.amount),
        unitPrice: formatInputNumber(fill.unitPrice),
        total: formatInputNumber(fill.total),
        grade: fill.grade !== undefined ? fill.grade : prev.grade,
        invoiceNumber: fill.invoiceNumber,
      }));
      setPrice({ queue: ['total', 'amount'], derived: null });
      guard.reset();
      clearErrors('date', 'amount', 'unitPrice', 'total', 'grade', 'invoiceNumber');
      return { ok: true };
    },
    [o.fuelRecords, o.record?.id, setValues, guard, clearErrors],
  );

  const submit = useCallback(async (): Promise<SubmitResult<FuelRecord>> => {
    const { errors, odometer, amount, unitPrice, total } = validate(values, isEv ? '電量' : '油量');
    setErrors(errors);
    if (Object.keys(errors).length > 0 || odometer === undefined || amount === undefined) {
      return { ok: false, reason: 'invalid' };
    }
    if (!guard.allow(odometer, values.date)) return { ok: false, reason: 'warning' };

    const draft = compact({
      ...entryIdentity(o.record, o.vehicle.id),
      date: values.date,
      odometer,
      ...completePrices(amount, unitPrice, total),
      isFull: values.isFull,
      station: trimOrUndefined(values.station),
      grade: trimOrUndefined(values.grade),
      invoiceNumber: values.invoiceNumber || undefined,
      note: trimOrUndefined(values.note),
    });
    return run(() => saveRecord(o.db, 'fuel', draft as Draft<'fuel'>, o.now?.()));
  }, [values, isEv, setErrors, guard, o, run]);

  return {
    values,
    setField,
    applyInvoice,
    errors: form.errors,
    derived: price.derived,
    warning: guard.warning,
    dirty: form.dirty,
    saving: form.saving,
    isEdit: o.record !== undefined,
    unit: isEv ? ('kWh' as const) : ('L' as const),
    submit,
  };
}
