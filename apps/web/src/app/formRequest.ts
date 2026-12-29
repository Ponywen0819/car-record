import type {
  Deadline,
  ExpenseRecord,
  FuelRecord,
  MaintenanceRecord,
  ReminderRule,
  Vehicle,
} from '@car-record/shared';

export type FormRequest =
  | { kind: 'fuel'; record?: FuelRecord; duplicateOf?: FuelRecord }
  | { kind: 'maintenance'; record?: MaintenanceRecord; duplicateOf?: MaintenanceRecord; preselect?: string[] }
  | { kind: 'expense'; record?: ExpenseRecord; duplicateOf?: ExpenseRecord }
  | { kind: 'vehicle'; record?: Vehicle }
  | { kind: 'reminderRule'; record?: ReminderRule }
  | { kind: 'deadline'; record?: Deadline };

export type FormChrome = 'sheet' | 'page' | 'standalone';

export const FORM_TITLE_ID = 'form-sheet-title';

export interface FormProps<R extends FormRequest = FormRequest> {
  request: R;
  chrome: FormChrome;
  expanded: boolean;
  onExpand: () => void;
  onDirtyChange: (dirty: boolean) => void;
  onCancel: () => void;
  onSaved: (message: string, record?: unknown) => void;
  onUndoable: (u: { message: string; undo: () => Promise<void> }) => void;
}
