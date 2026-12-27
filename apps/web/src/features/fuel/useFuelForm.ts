import { useCallback, useState } from 'react';
import type { FuelRecord } from '@car-record/shared';
import { lastValue, solvePrice, type FuelInvoiceFill, type PriceInput } from '../../domain';
import { saveRecord, type Draft } from '../../db/repository';
import { compact, formatInputNumber, isBlank, parseDecimal } from '../../lib/format';
import {
  isValidISODate,
  readNumber,
  trimOrUndefined,
  useFormState,
  useOdometerGuard,
  useSaving,
  type EntryFormContext,
  type SubmitResult,
} from '../forms/formKit';

export type PriceField = 'amount' | 'unitPrice' | 'total';
export const PRICE_FIELDS: readonly PriceField[] = ['amount', 'unitPrice', 'total'];

export interface FuelFormValues {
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

export type ApplyInvoiceResult = { ok: true } | { ok: false; duplicateOf: FuelRecord };

export interface UseFuelFormOptions extends EntryFormContext {
  fuelRecords: FuelRecord[];
  /** Edit this record. */
  record?: FuelRecord;
  /** Prefill from this record (duplicate): date / odometer become today's defaults. */
  duplicateOf?: FuelRecord;
}

interface PriceState {
  /** Most recently typed price fields (max 2); the third is derived. */
  queue: PriceField[];
  derived: PriceField | null;
}

/** Pure: apply an edit to one of amount / unitPrice / total and re-derive the third. */
export function applyPriceEdit(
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

export function useFuelForm(o: UseFuelFormOptions) {
  const form = useFormState(() => initialValues(o));
  const { values, setValues, setErrors } = form;
  const [price, setPrice] = useState<PriceState>(() => ({
    queue: (['total', 'amount', 'unitPrice'] as const).filter((f) => !isBlank(initialValues(o)[f])).slice(0, 2),
    derived: null,
  }));
  const guard = useOdometerGuard(o.readings, o.record?.id);
  const { saving, run } = useSaving();
  const isEv = o.vehicle.fuelType === 'ev';
  const noun = isEv ? '電量' : '油量';

  const setField = useCallback(
    <K extends keyof FuelFormValues>(key: K, value: FuelFormValues[K]) => {
      if (key === 'amount' || key === 'unitPrice' || key === 'total') {
        const res = applyPriceEdit(values, price, key, value as string);
        setValues(res.values);
        setPrice(res.state);
        setErrors((e) => ({ ...e, amount: undefined, unitPrice: undefined, total: undefined }));
        return;
      }
      if (key === 'odometer' || key === 'date') guard.reset();
      form.setField(key, value);
    },
    [values, price, setValues, setErrors, guard, form],
  );

  const applyInvoice = useCallback(
    (fill: FuelInvoiceFill): ApplyInvoiceResult => {
      const duplicate = o.fuelRecords.find(
        (r) =>
          (r.deletedAt === undefined || r.deletedAt === null) &&
          r.id !== o.record?.id &&
          r.invoiceNumber === fill.invoiceNumber,
      );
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
      setErrors((prev) => {
        const next = { ...prev };
        delete next.date;
        delete next.amount;
        delete next.unitPrice;
        delete next.total;
        delete next.grade;
        delete next.invoiceNumber;
        return next;
      });
      return { ok: true };
    },
    [o.fuelRecords, o.record?.id, setValues, guard, setErrors],
  );

  const submit = useCallback(async (): Promise<SubmitResult<FuelRecord>> => {
    const errors: Record<string, string> = {};
    if (!isValidISODate(values.date)) errors.date = '請選擇日期';
    const odometer = readNumber(values.odometer, 'odometer', errors, { required: '請輸入里程' });
    const amount = readNumber(values.amount, 'amount', errors, { required: `請輸入${noun}`, positive: `${noun}需大於 0` });
    const unitPrice = readNumber(values.unitPrice, 'unitPrice', errors);
    const total = readNumber(values.total, 'total', errors);
    setErrors(errors);
    if (Object.keys(errors).length > 0 || odometer === undefined || amount === undefined) {
      return { ok: false, reason: 'invalid' };
    }
    if (!guard.allow(odometer, values.date)) return { ok: false, reason: 'warning' };

    // Only solve when at least one price field is blank; never overwrite an explicit 0.
    const solved = unitPrice === undefined || total === undefined ? solvePrice({ amount, unitPrice, total }) : {};
    const legacyPhotos = o.record?.photoIds && o.record.photoIds.length > 0 ? o.record.photoIds : undefined;
    const draft = compact({
      id: o.record?.id,
      createdAt: o.record?.createdAt,
      vehicleId: o.vehicle.id,
      date: values.date,
      odometer,
      amount: solved.amount ?? amount,
      unitPrice: unitPrice !== undefined ? unitPrice : solved.unitPrice,
      cost: total !== undefined ? total : solved.total,
      isFull: values.isFull,
      station: trimOrUndefined(values.station),
      grade: trimOrUndefined(values.grade),
      invoiceNumber: values.invoiceNumber || undefined,
      note: trimOrUndefined(values.note),
      photoIds: legacyPhotos,
    });
    return run(() => saveRecord(o.db, 'fuel', draft as Draft<'fuel'>, o.now?.()));
  }, [values, noun, setErrors, guard, o, run]);

  return {
    values,
    setField,
    applyInvoice,
    errors: form.errors,
    derived: price.derived,
    warning: guard.warning,
    dirty: form.dirty,
    saving,
    isEdit: o.record !== undefined,
    unit: isEv ? ('kWh' as const) : ('L' as const),
    submit,
  };
}
