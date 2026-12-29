
export { todayISO, daysBetween, addDays, addMonths, isoDateFromMs, lastNMonths, monthOf } from './dates';

export {
  collectReadings,
  estimateDailyKm,
  estimateOdometer,
  checkOdometer,
  type OdometerReading,
  type OdometerEstimate,
  type OdometerCheck,
} from './odometer';

export {
  computeFuelEconomy,
  averageEconomy,
  detectEconomyAnomaly,
  solvePrice,
  fuelCost,
  type FuelEconomyPoint,
  type PriceInput,
} from './fuel';

export {
  computeReminderStatus,
  computeAllReminders,
  isReminderSnoozed,
  snoozeReminder,
  dueItemKeys,
  computeDeadlineStatus,
  computeAllDeadlines,
  completeDeadline,
  type ReminderLevel,
  type ReminderContext,
  type ReminderStatus,
  type DeadlineStatus,
} from './reminders';

export {
  collectCosts,
  monthlyCosts,
  costByCategory,
  costPerKm,
  monthlyDistance,
  maintenanceCost,
  type CostEntry,
  type MonthlyCost,
} from './stats';

export { defaultReminderRules, lastValue } from './defaults';

export { buildIcs, type CalendarEvent } from './ics';

export { toCsv, buildSnapshot, parseSnapshot, type ExportSnapshot } from './exportData';

export {
  EInvoiceError,
  parseEInvoice,
  fuelFromInvoice,
  receiptFromInvoice,
  type EInvoiceItem,
  type EInvoice,
  type FuelInvoiceFill,
  type ReceiptInvoiceFill,
} from './einvoice';
