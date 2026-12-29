import { useCallback } from 'react';
import { useServices } from '../../app/services';
import { useVehicleContext } from '../../app/vehicleContext';
import { findInvoiceDuplicate } from '../../db/repository';
import type { ReceiptInvoiceFill } from '../../domain';
import { formatInputNumber, isBlank } from '../../lib/format';
import { useFormState, useOdometerGuard, useSaving, type EntryFormContext } from './formKit';
import type { ScanOutcome } from './ReceiptScanButton';

export type InvoiceApplyResult<T> = { ok: true } | { ok: false; duplicateOf: T };

export function useEntryContext() {
  const { db } = useServices();
  const { vehicle, data, state, today } = useVehicleContext();
  const context = { db, vehicle, readings: state.readings, estimate: state.estimate?.value ?? null, today };
  return { context, data, state };
}

export function useEntryForm<V extends object>(o: EntryFormContext & { record?: { id: string } }, init: () => V) {
  const form = useFormState(init);
  const guard = useOdometerGuard(o.readings, o.record?.id);
  const { saving, run } = useSaving();
  const setField = useCallback(
    <K extends keyof V>(key: K, value: V[K]) => {
      if (key === 'odometer' || key === 'date') guard.reset();
      form.setField(key, value);
    },
    [form, guard],
  );
  return { ...form, setField, guard, saving, run };
}

export function entryIdentity(
  record: { id: string; createdAt: number; photoIds?: string[] } | undefined,
  vehicleId: string,
) {
  const photoIds = record?.photoIds?.length ? record.photoIds : undefined;
  return { id: record?.id, createdAt: record?.createdAt, vehicleId, photoIds };
}

export function findByInvoiceNumber<T extends { id: string; deletedAt?: number; invoiceNumber?: string }>(
  records: T[],
  invoiceNumber: string,
  excludeId: string | undefined,
): T | undefined {
  return records.find((r) => r.deletedAt == null && r.id !== excludeId && r.invoiceNumber === invoiceNumber);
}

function appendNote(note: string, added: string | undefined): string {
  if (!added) return note;
  return isBlank(note) ? added : `${note}\n${added}`;
}

export function useReceiptInvoice<
  V extends { date: string; cost: string; note: string; invoiceNumber: string },
  T extends { id: string; deletedAt?: number; invoiceNumber?: string },
>(form: ReturnType<typeof useEntryForm<V>>, records: T[], recordId: string | undefined) {
  const { setValues, clearErrors, guard } = form;
  return useCallback(
    (fill: ReceiptInvoiceFill): InvoiceApplyResult<T> => {
      const duplicate = findByInvoiceNumber(records, fill.invoiceNumber, recordId);
      if (duplicate) return { ok: false, duplicateOf: duplicate };
      setValues((prev) => ({
        ...prev,
        date: fill.date,
        cost: formatInputNumber(fill.total),
        invoiceNumber: fill.invoiceNumber,
        note: appendNote(prev.note, fill.note),
      }));
      guard.reset();
      clearErrors('date', 'cost', 'note', 'invoiceNumber');
      return { ok: true };
    },
    [records, recordId, setValues, guard, clearErrors],
  );
}

export function useInvoiceScan<F extends { invoiceNumber: string }>(
  scan: (file: File) => Promise<{ ok: true; fill: F } | { ok: false; message: string }>,
  recordId: string | undefined,
  apply: (fill: F) => InvoiceApplyResult<{ date: string }>,
  filled: string,
): (file: File) => Promise<ScanOutcome> {
  const { db } = useServices();
  return async (file) => {
    const res = await scan(file);
    if (!res.ok) return { ok: false, message: res.message };
    const alreadyRecorded = (date: string): ScanOutcome => ({ ok: false, message: `這張發票已在 ${date} 記錄過` });
    const duplicate = await findInvoiceDuplicate(db, res.fill.invoiceNumber, recordId);
    if (duplicate) return alreadyRecorded(duplicate.record.date);
    const applied = apply(res.fill);
    if (!applied.ok) return alreadyRecorded(applied.duplicateOf.date);
    return { ok: true, message: `已從發票 ${res.fill.invoiceNumber} 填入${filled}` };
  };
}
