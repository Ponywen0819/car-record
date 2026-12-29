
const MS_PER_DAY = 86_400_000;

const pad2 = (n: number) => String(n).padStart(2, '0');
const pad4 = (n: number) => String(n).padStart(4, '0');

export function parseISODate(date: string): { y: number; m: number; d: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(date);
  if (!match) throw new Error(`Invalid date: ${date}`);
  return { y: Number(match[1]), m: Number(match[2]), d: Number(match[3]) };
}

export function formatISODate(y: number, m: number, d: number): string {
  return `${pad4(y)}-${pad2(m)}-${pad2(d)}`;
}

export function epochDay(date: string): number {
  const { y, m, d } = parseISODate(date);
  const dt = new Date(0);
  dt.setUTCFullYear(y, m - 1, d);
  return Math.round(dt.getTime() / MS_PER_DAY);
}

export const MIN_ISO_EPOCH_DAY = epochDay('0001-01-01');
export const MAX_ISO_EPOCH_DAY = epochDay('9999-12-31');

export function fromEpochDay(day: number): string {
  if (!Number.isFinite(day) || Math.abs(day) > 100_000_000) {
    throw new RangeError(`Epoch day out of range: ${day}`);
  }
  const dt = new Date(day * MS_PER_DAY);
  return formatISODate(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

export function normalizeISODate(date: string): string {
  return fromEpochDay(epochDay(date));
}

export function daysInMonth(y: number, m: number): number {
  const dt = new Date(0);
  dt.setUTCFullYear(y, m, 0);
  return dt.getUTCDate();
}

export function todayISO(now: Date = new Date()): string {
  return formatISODate(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

export function daysBetween(a: string, b: string): number {
  return epochDay(b) - epochDay(a);
}

export function addDays(date: string, days: number): string {
  return fromEpochDay(epochDay(date) + Math.trunc(days));
}

function fromMonthIndex(index: number): { y: number; m: number } {
  const y = Math.floor(index / 12);
  return { y, m: index - y * 12 + 1 };
}

export function addMonths(date: string, months: number): string {
  const { y, m, d } = parseISODate(date);
  const { y: ny, m: nm } = fromMonthIndex(y * 12 + (m - 1) + Math.trunc(months));
  return formatISODate(ny, nm, Math.min(d, daysInMonth(ny, nm)));
}

export function isoDateFromMs(ms: number): string {
  return todayISO(new Date(ms));
}

export function monthOf(date: string): string {
  return date.slice(0, 7);
}

export function startOfNextMonth(date: string): string {
  const { y, m } = parseISODate(date);
  const next = fromMonthIndex(y * 12 + m);
  return formatISODate(next.y, next.m, 1);
}

export function lastNMonths(today: string, n: number): string[] {
  const { y, m } = parseISODate(today);
  const out: string[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const month = fromMonthIndex(y * 12 + (m - 1) - i);
    out.push(`${pad4(month.y)}-${pad2(month.m)}`);
  }
  return out;
}

export function compareISO(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
