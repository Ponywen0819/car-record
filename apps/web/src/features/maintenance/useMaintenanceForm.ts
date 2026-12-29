import { useCallback, useMemo } from 'react';
import type { MaintenanceKind, MaintenanceRecord } from '@car-record/shared';
import { dueItemKeys, lastValue, type ReminderStatus } from '../../domain';
import { saveRecord, type Draft } from '../../db/repository';
import { compact, formatInputNumber, parseDecimal } from '../../lib/format';
import { entryIdentity, useEntryForm, useReceiptInvoice } from '../forms/entryForm';
import {
  isValidISODate,
  maintenanceItemOptions,
  readNumber,
  trimOrUndefined,
  type EntryFormContext,
  type SubmitResult,
} from '../forms/formKit';

interface MaintenanceFormValues {
  date: string;
  odometer: string;
  kind: MaintenanceKind;
  items: string[];
  itemCosts: Record<string, string>;
  cost: string;
  shop: string;
  note: string;
  invoiceNumber: string;
}

export interface UseMaintenanceFormOptions extends EntryFormContext {
  maintenanceRecords: MaintenanceRecord[];
  reminderStatuses: ReminderStatus[];
  record?: MaintenanceRecord;
  duplicateOf?: MaintenanceRecord;
  preselect?: string[];
}

function itemCostInputs(items: MaintenanceRecord['items']): Record<string, string> {
  return Object.fromEntries(
    items.filter((i) => i.cost !== undefined).map((i) => [i.itemKey, formatInputNumber(i.cost)]),
  );
}

function initialValues(o: UseMaintenanceFormOptions, dueKeys: string[]): MaintenanceFormValues {
  const r = o.record;
  if (r) {
    return {
      date: r.date,
      odometer: formatInputNumber(r.odometer),
      kind: r.kind,
      items: r.items.map((i) => i.itemKey),
      itemCosts: itemCostInputs(r.items),
      cost: formatInputNumber(r.cost),
      shop: r.shop ?? '',
      note: r.note ?? '',
      invoiceNumber: r.invoiceNumber ?? '',
    };
  }
  const d = o.duplicateOf;
  return {
    date: o.today,
    odometer: formatInputNumber(o.estimate),
    kind: d?.kind ?? 'scheduled',
    items: o.preselect ?? d?.items.map((i) => i.itemKey) ?? dueKeys,
    itemCosts: d ? itemCostInputs(d.items) : {},
    cost: formatInputNumber(d?.cost),
    shop: d?.shop ?? lastValue(o.maintenanceRecords, 'shop') ?? '',
    note: d?.note ?? '',
    invoiceNumber: '',
  };
}

function validate(values: MaintenanceFormValues) {
  const errors: Record<string, string> = {};
  if (!isValidISODate(values.date)) errors.date = '請選擇日期';
  const odometer = readNumber(values.odometer, 'odometer', errors, { required: '請輸入里程' });
  if (values.items.length === 0) errors.items = '請至少選擇一個項目';
  const items = values.items.map((itemKey) => {
    const cost = readNumber(values.itemCosts[itemKey] ?? '', `itemCost.${itemKey}`, errors);
    return cost === undefined ? { itemKey } : { itemKey, cost };
  });
  const cost = readNumber(values.cost, 'cost', errors);
  return { errors, odometer, items, cost };
}

function sumItemCosts(items: { cost?: number }[]): number | undefined {
  if (!items.some((i) => i.cost !== undefined)) return undefined;
  return items.reduce((sum, i) => sum + (i.cost ?? 0), 0);
}

function enteredItemCosts(values: MaintenanceFormValues): { cost?: number }[] {
  return values.items.map((key) => {
    const cost = parseDecimal(values.itemCosts[key] ?? '');
    return { cost: cost !== undefined && Number.isFinite(cost) ? cost : undefined };
  });
}

export function useMaintenanceForm(o: UseMaintenanceFormOptions) {
  const dueKeys = useMemo(() => dueItemKeys(o.reminderStatuses), [o.reminderStatuses]);
  const form = useEntryForm(o, () => initialValues(o, dueKeys));
  const { values, setValues, setErrors, clearErrors, guard, run } = form;
  const applyInvoice = useReceiptInvoice(form, o.maintenanceRecords, o.record?.id);

  const itemOptions = useMemo(
    () => maintenanceItemOptions(o.vehicle.fuelType, values.items),
    [o.vehicle.fuelType, values.items],
  );

  const toggleItem = useCallback(
    (key: string) => {
      setValues((prev) => ({
        ...prev,
        items: prev.items.includes(key) ? prev.items.filter((k) => k !== key) : [...prev.items, key],
      }));
      clearErrors('items');
    },
    [setValues, clearErrors],
  );

  const setItemCost = useCallback(
    (key: string, raw: string) => {
      setValues((prev) => ({ ...prev, itemCosts: { ...prev.itemCosts, [key]: raw } }));
      clearErrors(`itemCost.${key}`);
    },
    [setValues, clearErrors],
  );

  const submit = useCallback(async (): Promise<SubmitResult<MaintenanceRecord>> => {
    const { errors, odometer, items, cost } = validate(values);
    setErrors(errors);
    if (Object.keys(errors).length > 0 || odometer === undefined) return { ok: false, reason: 'invalid' };
    if (!guard.allow(odometer, values.date)) return { ok: false, reason: 'warning' };

    const draft = compact({
      ...entryIdentity(o.record, o.vehicle.id),
      date: values.date,
      odometer,
      kind: values.kind,
      shop: trimOrUndefined(values.shop),
      items,
      cost: cost ?? sumItemCosts(items),
      invoiceNumber: values.invoiceNumber || undefined,
      note: trimOrUndefined(values.note),
    });
    return run(() => saveRecord(o.db, 'maintenance', draft as Draft<'maintenance'>, o.now?.()));
  }, [values, setErrors, guard, o, run]);

  const itemsTotal = useMemo(() => sumItemCosts(enteredItemCosts(values)) ?? null, [values]);

  return {
    values,
    setField: form.setField,
    applyInvoice,
    toggleItem,
    setItemCost,
    itemOptions,
    dueKeys,
    itemsTotal,
    errors: form.errors,
    warning: guard.warning,
    dirty: form.dirty,
    saving: form.saving,
    isEdit: o.record !== undefined,
    submit,
  };
}
