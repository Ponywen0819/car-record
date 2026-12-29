import type { Deadline, MaintenanceRecord, ReminderRule, Vehicle } from '@car-record/shared';
import {
  addDays,
  addMonths,
  compareISO,
  daysBetween,
  epochDay,
  fromEpochDay,
  MAX_ISO_EPOCH_DAY,
  MIN_ISO_EPOCH_DAY,
  parseISODate,
} from './dates';
import { alive } from './util';

export type ReminderLevel = 'overdue' | 'soon' | 'unknown' | 'ok';

export interface ReminderContext {
  maintenance: MaintenanceRecord[];
  currentOdometer: number | null;
  dailyKm: number | null;
  today: string;
  vehicle?: Vehicle;
}

export interface ReminderStatus {
  rule: ReminderRule;
  lastDate?: string;
  lastOdometer?: number;
  dueOdometer?: number;
  dueDate?: string;
  remainingKm?: number;
  remainingDays?: number;
  estimatedDueDate?: string;
  level: ReminderLevel;
  progress: number;
  snoozed: boolean;
}

export const SOON_FRACTION = 0.1;

function lastMaintenanceFor(rule: ReminderRule, maintenance: MaintenanceRecord[]): MaintenanceRecord | undefined {
  let best: MaintenanceRecord | undefined;
  for (const m of alive(maintenance)) {
    if (m.vehicleId !== rule.vehicleId) continue;
    if (!m.items.some((i) => i.itemKey === rule.itemKey)) continue;
    if (!best || compareISO(m.date, best.date) > 0 || (m.date === best.date && m.odometer > best.odometer)) best = m;
  }
  return best;
}

export function isReminderSnoozed(rule: ReminderRule, currentOdometer: number | null, today: string): boolean {
  const conditions: boolean[] = [];
  if (rule.snoozeUntilDate !== undefined) conditions.push(today < rule.snoozeUntilDate);
  if (rule.snoozeUntilOdometer !== undefined) {
    conditions.push(currentOdometer !== null && currentOdometer < rule.snoozeUntilOdometer);
  }
  return conditions.length > 0 && conditions.every(Boolean);
}

export function computeReminderStatus(rule: ReminderRule, ctx: ReminderContext): ReminderStatus {
  const { today, currentOdometer, dailyKm } = ctx;
  const status: ReminderStatus = { rule, level: 'unknown', progress: 0, snoozed: false };

  const last = lastMaintenanceFor(rule, ctx.maintenance);
  const vehicle = ctx.vehicle && alive([ctx.vehicle])[0];
  if (last) {
    status.lastDate = last.date;
    status.lastOdometer = last.odometer;
  } else if (vehicle) {
    if (vehicle.purchaseDate !== undefined) status.lastDate = vehicle.purchaseDate;
    if (vehicle.purchaseOdometer !== undefined) status.lastOdometer = vehicle.purchaseOdometer;
  }

  const progresses: number[] = [];
  let overdue = false;
  let soon = false;
  const candidates: { day: number; iso: string }[] = [];

  if (rule.everyKm !== undefined && status.lastOdometer !== undefined) {
    const everyKm = rule.everyKm;
    status.dueOdometer = status.lastOdometer + everyKm;
    if (currentOdometer !== null) {
      const remainingKm = status.dueOdometer - currentOdometer;
      status.remainingKm = remainingKm;
      progresses.push((currentOdometer - status.lastOdometer) / everyKm);
      if (remainingKm < 0) overdue = true;
      else if (remainingKm < everyKm * SOON_FRACTION) soon = true;
      if (dailyKm !== null && dailyKm > 0) {
        const projectedDay = epochDay(today) + Math.ceil(remainingKm / dailyKm);
        if (
          Number.isFinite(projectedDay) &&
          projectedDay >= MIN_ISO_EPOCH_DAY &&
          projectedDay <= MAX_ISO_EPOCH_DAY
        ) {
          candidates.push({ day: projectedDay, iso: fromEpochDay(projectedDay) });
        }
      }
    }
  }

  if (rule.everyMonths !== undefined && status.lastDate !== undefined) {
    const dueDate = addMonths(status.lastDate, rule.everyMonths);
    const totalDays = daysBetween(status.lastDate, dueDate);
    const remainingDays = daysBetween(today, dueDate);
    status.dueDate = dueDate;
    status.remainingDays = remainingDays;
    const dueDay = epochDay(dueDate);
    if (dueDay >= MIN_ISO_EPOCH_DAY && dueDay <= MAX_ISO_EPOCH_DAY) {
      candidates.push({ day: dueDay, iso: dueDate });
    }
    progresses.push(totalDays > 0 ? daysBetween(status.lastDate, today) / totalDays : 1);
    if (remainingDays < 0) overdue = true;
    else if (remainingDays < totalDays * SOON_FRACTION) soon = true;
  }

  if (candidates.length > 0) {
    status.estimatedDueDate = candidates.reduce((a, b) => (b.day < a.day ? b : a)).iso;
  }

  if (progresses.length > 0) {
    status.progress = Math.max(0, ...progresses);
    status.level = overdue ? 'overdue' : soon ? 'soon' : 'ok';
  }

  status.snoozed = isReminderSnoozed(rule, currentOdometer, today);
  if (status.snoozed && (status.level === 'overdue' || status.level === 'soon')) status.level = 'ok';
  return status;
}

const LEVEL_ORDER: Record<ReminderLevel, number> = { overdue: 0, soon: 1, unknown: 2, ok: 3 };

export function computeAllReminders(rules: ReminderRule[], ctx: ReminderContext): ReminderStatus[] {
  return alive(rules)
    .filter((r) => r.enabled)
    .map((r) => computeReminderStatus(r, ctx))
    .sort((a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level] || b.progress - a.progress);
}

export function snoozeReminder(
  rule: ReminderRule,
  by: { km?: number; days?: number },
  ctx: { currentOdometer: number | null; today: string },
): ReminderRule {
  const { snoozeUntilDate: _d, snoozeUntilOdometer: _o, ...rest } = rule;
  const next: ReminderRule = { ...rest };
  if (by.km !== undefined && by.km > 0 && ctx.currentOdometer !== null) {
    next.snoozeUntilOdometer = ctx.currentOdometer + by.km;
  }
  if (by.days !== undefined && by.days > 0) next.snoozeUntilDate = addDays(ctx.today, by.days);
  return next;
}

export function dueItemKeys(statuses: ReminderStatus[]): string[] {
  const keys: string[] = [];
  for (const s of statuses) {
    if ((s.level === 'overdue' || s.level === 'soon') && !keys.includes(s.rule.itemKey)) keys.push(s.rule.itemKey);
  }
  return keys;
}


export interface DeadlineStatus {
  deadline: Deadline;
  remainingDays: number;
  level: Exclude<ReminderLevel, 'unknown'>;
}

export function computeDeadlineStatus(deadline: Deadline, today: string): DeadlineStatus {
  const remainingDays = daysBetween(today, deadline.dueDate);
  const level = remainingDays < 0 ? 'overdue' : remainingDays <= deadline.remindDaysBefore ? 'soon' : 'ok';
  return { deadline, remainingDays, level };
}

export function computeAllDeadlines(deadlines: Deadline[], today: string): DeadlineStatus[] {
  return alive(deadlines)
    .map((d) => computeDeadlineStatus(d, today))
    .sort((a, b) => a.remainingDays - b.remainingDays);
}

export function completeDeadline(deadline: Deadline, today: string): Deadline | null {
  if (deadline.deletedAt !== undefined || !deadline.repeatEveryMonths || deadline.repeatEveryMonths <= 0) return null;
  const step = deadline.repeatEveryMonths;
  const { y: dueY, m: dueM } = parseISODate(deadline.dueDate);
  const { y: todayY, m: todayM } = parseISODate(today);
  const maxMonthIndex = 9999 * 12 + 11;
  const baseIndex = dueY * 12 + (dueM - 1);
  const monthDiff = todayY * 12 + (todayM - 1) - baseIndex;
  let n = Math.max(1, Math.floor(monthDiff / step));
  if (baseIndex + step * n > maxMonthIndex) return null;
  let dueDate = addMonths(deadline.dueDate, step * n);
  while (daysBetween(today, dueDate) <= 0) {
    n++;
    if (baseIndex + step * n > maxMonthIndex) return null;
    dueDate = addMonths(deadline.dueDate, step * n);
  }
  return { ...deadline, dueDate };
}
