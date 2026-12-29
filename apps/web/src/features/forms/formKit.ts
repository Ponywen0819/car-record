import { useCallback, useMemo, useRef, useState } from 'react';
import { maintenanceItemLabel, maintenanceItemsFor, type FuelType, type Vehicle } from '@car-record/shared';
import type { ChipOption } from '@ponywen0819/ui-kit';
import type { CarDB } from '../../db/db';
import { checkOdometer, type OdometerCheck, type OdometerReading } from '../../domain';
import { formatKm, isBlank, parseDecimal } from '../../lib/format';

export type SubmitResult<T> =
  | { ok: true; record: T }
  | { ok: false; reason: 'invalid' | 'warning' }
  | { ok: false; reason: 'error'; message: string };

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export function isValidISODate(s: string): boolean {
  if (!DATE_RE.test(s)) return false;
  const y = Number(s.slice(0, 4));
  if (y < 100) return false;
  const m = Number(s.slice(5, 7));
  const d = Number(s.slice(8, 10));
  if (m < 1 || m > 12 || d < 1) return false;
  const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  const max = m === 2 ? (leap ? 29 : 28) : (DAYS_IN_MONTH[m - 1] ?? 0);
  return d <= max;
}

type Errors<V> = Partial<Record<keyof V | (string & {}), string>>;

export interface EntryFormContext {
  db: CarDB;
  vehicle: Vehicle;
  readings: OdometerReading[];
  estimate: number | null;
  today: string;
  now?: () => number;
}

interface NumberRule {
  required?: string;
  integer?: boolean;
  positive?: string;
  min?: number;
  max?: number;
  invalid?: string;
}

export const WHOLE_MONTHS_RULE: NumberRule = {
  integer: true,
  positive: '請輸入整數月數',
  invalid: '請輸入整數月數',
};

export function readNumber(
  raw: string,
  key: string,
  errors: Record<string, string>,
  rule: NumberRule = {},
): number | undefined {
  const invalid = rule.invalid ?? '格式不正確';
  if (isBlank(raw)) {
    if (rule.required) errors[key] = rule.required;
    return undefined;
  }
  const n = parseDecimal(raw);
  if (n === undefined || !Number.isFinite(n)) {
    errors[key] = invalid;
    return undefined;
  }
  if (rule.integer && !Number.isInteger(n)) {
    errors[key] = invalid;
    return undefined;
  }
  if (rule.positive && n <= 0) {
    errors[key] = rule.positive;
    return undefined;
  }
  if ((rule.min !== undefined && n < rule.min) || (rule.max !== undefined && n > rule.max)) {
    errors[key] = invalid;
    return undefined;
  }
  return n;
}

export function maintenanceItemOptions(fuelType: FuelType, selected: string[]): ChipOption[] {
  const base = maintenanceItemsFor(fuelType).map((i) => ({ value: i.key, label: i.label }));
  const extra = selected
    .filter((key) => !base.some((b) => b.value === key))
    .map((key) => ({ value: key, label: maintenanceItemLabel(key) }));
  return [...base, ...extra];
}

export function trimOrUndefined(s: string): string | undefined {
  const t = s.trim();
  return t ? t : undefined;
}

export function toDraft<T extends { updatedAt?: number; rev?: number }>(record: T): Omit<T, 'updatedAt' | 'rev'> {
  const { updatedAt: _u, rev: _r, ...rest } = record;
  return rest;
}

export function errorMessage(e: unknown): string {
  if (e instanceof Error) return e.message;
  return String(e);
}

function odometerWarningText(check: OdometerCheck): string | null {
  if (check.ok) return null;
  if (check.reason === 'lower_than_previous') {
    return `里程比 ${check.previous.date} 的紀錄（${formatKm(check.previous.odometer)}）還低，確定沒打錯？再按一次儲存。`;
  }
  return `里程比之後 ${check.next.date} 的紀錄（${formatKm(check.next.odometer)}）還高，確定沒打錯？再按一次儲存。`;
}

export function useOdometerGuard(readings: OdometerReading[], excludeRecordId?: string) {
  const [warning, setWarning] = useState<string | null>(null);
  const armed = useRef<string | null>(null);

  const allow = useCallback(
    (odometer: number, date: string): boolean => {
      const key = `${odometer}|${date}`;
      const result = checkOdometer(odometer, date, readings, excludeRecordId);
      if (result.ok) {
        setWarning(null);
        return true;
      }
      if (armed.current === key) return true;
      armed.current = key;
      setWarning(odometerWarningText(result));
      return false;
    },
    [readings, excludeRecordId],
  );

  const reset = useCallback(() => {
    armed.current = null;
    setWarning(null);
  }, []);

  return { warning, allow, reset };
}

export function useFormState<V extends object>(init: () => V) {
  const [initial] = useState(init);
  const [values, setValues] = useState<V>(initial);
  const [errors, setErrors] = useState<Errors<V>>({});
  const dirty = useMemo(() => JSON.stringify(values) !== JSON.stringify(initial), [values, initial]);

  const clearErrors = useCallback((...keys: (keyof V | (string & {}))[]) => {
    setErrors((prev) => {
      if (!keys.some((key) => key in prev)) return prev;
      const next = { ...prev };
      for (const key of keys) delete next[key];
      return next;
    });
  }, []);

  const setField = useCallback(
    <K extends keyof V>(key: K, value: V[K]) => {
      setValues((prev) => ({ ...prev, [key]: value }));
      clearErrors(key);
    },
    [clearErrors],
  );

  return { initial, values, setValues, errors, setErrors, clearErrors, dirty, setField };
}

export function useSaving() {
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const run = useCallback(async <T,>(fn: () => Promise<T>): Promise<SubmitResult<T>> => {
    if (busy.current) return { ok: false, reason: 'invalid' };
    busy.current = true;
    setSaving(true);
    try {
      return { ok: true, record: await fn() };
    } catch (e) {
      return { ok: false, reason: 'error', message: errorMessage(e) };
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }, []);
  return { saving, run };
}
