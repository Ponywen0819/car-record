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

const SOON_FRACTION = 0.1;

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

interface Trigger {
  fields: Partial<ReminderStatus>;
  progress?: number;
  overdue?: boolean;
  soon?: boolean;
  due?: string;
}

const isIsoDay = (day: number): boolean =>
  Number.isFinite(day) && day >= MIN_ISO_EPOCH_DAY && day <= MAX_ISO_EPOCH_DAY;

function lastService(rule: ReminderRule, ctx: ReminderContext): { lastDate?: string; lastOdometer?: number } {
  const last = lastMaintenanceFor(rule, ctx.maintenance);
  if (last) return { lastDate: last.date, lastOdometer: last.odometer };
  const vehicle = ctx.vehicle && alive([ctx.vehicle])[0];
  const service: { lastDate?: string; lastOdometer?: number } = {};
  if (vehicle?.purchaseDate !== undefined) service.lastDate = vehicle.purchaseDate;
  if (vehicle?.purchaseOdometer !== undefined) service.lastOdometer = vehicle.purchaseOdometer;
  return service;
}

function projectedDue(today: string, remainingKm: number, dailyKm: number | null): string | undefined {
  if (dailyKm === null || !(dailyKm > 0)) return undefined;
  const day = epochDay(today) + Math.ceil(remainingKm / dailyKm);
  return isIsoDay(day) ? fromEpochDay(day) : undefined;
}

function distanceTrigger(
  everyKm: number | undefined,
  lastOdometer: number | undefined,
  ctx: ReminderContext,
): Trigger | undefined {
  if (everyKm === undefined || lastOdometer === undefined) return undefined;
  const dueOdometer = lastOdometer + everyKm;
  if (ctx.currentOdometer === null) return { fields: { dueOdometer } };
  const remainingKm = dueOdometer - ctx.currentOdometer;
  return {
    fields: { dueOdometer, remainingKm },
    progress: (ctx.currentOdometer - lastOdometer) / everyKm,
    overdue: remainingKm < 0,
    soon: remainingKm < everyKm * SOON_FRACTION,
    due: projectedDue(ctx.today, remainingKm, ctx.dailyKm),
  };
}

function timeTrigger(
  everyMonths: number | undefined,
  lastDate: string | undefined,
  today: string,
): Trigger | undefined {
  if (everyMonths === undefined || lastDate === undefined) return undefined;
  const dueDate = addMonths(lastDate, everyMonths);
  const totalDays = daysBetween(lastDate, dueDate);
  const remainingDays = daysBetween(today, dueDate);
  return {
    fields: { dueDate, remainingDays },
    progress: totalDays > 0 ? daysBetween(lastDate, today) / totalDays : 1,
    overdue: remainingDays < 0,
    soon: remainingDays < totalDays * SOON_FRACTION,
    due: isIsoDay(epochDay(dueDate)) ? dueDate : undefined,
  };
}

function applyTriggers(status: ReminderStatus, triggers: Trigger[]): void {
  for (const trigger of triggers) Object.assign(status, trigger.fields);

  const dues = triggers.flatMap((t) => (t.due ? [t.due] : []));
  if (dues.length > 0) status.estimatedDueDate = dues.sort(compareISO)[0];

  const progresses = triggers.flatMap((t) => (t.progress === undefined ? [] : [t.progress]));
  if (progresses.length === 0) return;
  status.progress = Math.max(0, ...progresses);
  status.level = triggers.some((t) => t.overdue) ? 'overdue' : triggers.some((t) => t.soon) ? 'soon' : 'ok';
}

export function computeReminderStatus(rule: ReminderRule, ctx: ReminderContext): ReminderStatus {
  const { today, currentOdometer } = ctx;
  const service = lastService(rule, ctx);
  const status: ReminderStatus = { rule, level: 'unknown', progress: 0, snoozed: false, ...service };
  const triggers = [
    distanceTrigger(rule.everyKm, service.lastOdometer, ctx),
    timeTrigger(rule.everyMonths, service.lastDate, today),
  ].filter((t) => t !== undefined);
  applyTriggers(status, triggers);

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
  for (let n = Math.max(1, Math.floor(monthDiff / step)); baseIndex + step * n <= maxMonthIndex; n++) {
    const dueDate = addMonths(deadline.dueDate, step * n);
    if (daysBetween(today, dueDate) > 0) return { ...deadline, dueDate };
  }
  return null;
}
