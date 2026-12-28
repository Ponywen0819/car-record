import { ListItem, ProgressBar, SwipeRow, useActionSheet, type ProgressTone } from '@ponywen0819/ui-kit';
import type { DeadlineStatus, ReminderStatus } from '../../domain';
import { useServices } from '../../app/services';
import { useVehicleContext } from '../../app/vehicleContext';
import { useFormSheet } from '../../app/FormSheet';
import { useNotify } from '../../app/useNotify';
import { useLongPress } from '../../hooks/useLongPress';
import { deadlineSummary, LEVEL_COLORS, reminderSummary } from '../dashboard/dashboardModel';
import { completeDeadlineWithUndo, snoozeAmount, snoozeWithUndo } from '../dashboard/undoableActions';
import { useIsDesktop } from '../../hooks/useMediaQuery';
import { RowActions } from '../../components/RowActions';

const LEVEL_TEXT: Record<string, string> = { overdue: '已逾期', soon: '即將到期', unknown: '未知', ok: '正常' };

function levelTone(level: string): ProgressTone {
  const color = LEVEL_COLORS[level];
  if (color === 'danger' || color === 'warning' || color === 'success') return color;
  return 'neutral';
}

function snoozeText(s: ReminderStatus, currentOdometer: number | null): string {
  const by = snoozeAmount(s.rule, currentOdometer);
  return [by.km ? `+${by.km} km` : '', by.days ? `+${by.days} 天` : ''].filter(Boolean).join(' / ');
}

/**
 * Reminder row: swipe right = done (opens the maintenance form with the item preselected),
 * swipe left = snooze. Tap / long-press opens the same actions as a menu.
 */
export function ReminderItem(props: { status: ReminderStatus }) {
  const s = props.status;
  const { db } = useServices();
  const { state, today } = useVehicleContext();
  const sheet = useFormSheet();
  const notify = useNotify();
  const desktop = useIsDesktop();
  const present = useActionSheet();

  const done = () => {
    sheet.open({ kind: 'maintenance', preselect: [s.rule.itemKey] });
  };
  const snooze = () => {
    void notify.runUndoable(() =>
      snoozeWithUndo(db, s.rule, { currentOdometer: state.estimate?.value ?? null, today }),
    );
  };
  const menu = () =>
    void present({
      header: s.rule.label,
      subHeader: reminderSummary(s),
      buttons: [
        { text: s.level === 'unknown' ? '登錄上次保養' : '完成並記錄保養', handler: done },
        { text: `延後提醒（${snoozeText(s, state.estimate?.value ?? null)}）`, handler: snooze },
        { text: '編輯提醒規則', handler: () => sheet.open({ kind: 'reminderRule', record: s.rule }) },
        { text: '取消', role: 'cancel' },
      ],
    });
  const { onClick: onPressClick, ...pressRest } = useLongPress(menu, { onClick: menu });

  return (
    <SwipeRow
      start={{ label: '完成', tone: 'success', onTrigger: done, fullSwipe: true }}
      end={{ label: '延後', tone: 'warning', onTrigger: snooze, fullSwipe: true }}
    >
      <ListItem
        start={<span className={`level-dot level-${s.level}`} aria-label={LEVEL_TEXT[s.level]} />}
        title={s.rule.label}
        subtitle={reminderSummary(s)}
        end={
          <span className={`level-note tone-${LEVEL_COLORS[s.level]}`}>
            {s.snoozed ? '已延後' : s.level === 'unknown' ? '—' : LEVEL_TEXT[s.level]}
          </span>
        }
        trailing={
          desktop ? (
            <RowActions
              actions={[
                { label: s.level === 'unknown' ? '登錄' : '完成', onClick: done },
                { label: '延後', onClick: snooze },
              ]}
            />
          ) : undefined
        }
        onClick={onPressClick}
        mainProps={{ ...pressRest, className: 'no-callout' }}
      >
        {s.level !== 'unknown' ? (
          <ProgressBar
            className="reminder-progress"
            value={s.progress}
            tone={levelTone(s.level)}
            label={s.rule.label}
          />
        ) : null}
      </ListItem>
    </SwipeRow>
  );
}

/** Deadline row: swipe right = done (rolls forward or removes, with undo); tap = menu. */
export function DeadlineItem(props: { status: DeadlineStatus }) {
  const d = props.status;
  const { db } = useServices();
  const { today } = useVehicleContext();
  const sheet = useFormSheet();
  const notify = useNotify();
  const desktop = useIsDesktop();
  const present = useActionSheet();

  const complete = () => {
    void notify.runUndoable(() => completeDeadlineWithUndo(db, d.deadline, today));
  };
  const edit = () => {
    sheet.open({ kind: 'deadline', record: d.deadline });
  };
  const menu = () =>
    void present({
      header: d.deadline.label,
      subHeader: deadlineSummary(d),
      buttons: [
        { text: d.deadline.repeatEveryMonths ? '標記完成（排下一次）' : '標記完成', handler: complete },
        { text: '編輯', handler: edit },
        { text: '取消', role: 'cancel' },
      ],
    });
  const { onClick: onPressClick, ...pressRest } = useLongPress(menu, { onClick: menu });

  return (
    <SwipeRow
      start={{ label: '完成', tone: 'success', onTrigger: complete, fullSwipe: true }}
      end={{ label: '編輯', tone: 'neutral', onTrigger: edit }}
    >
      <ListItem
        start={<span className={`level-dot level-${d.level}`} aria-label={LEVEL_TEXT[d.level]} />}
        title={d.deadline.label}
        subtitle={deadlineSummary(d)}
        end={<span className={`level-note tone-${LEVEL_COLORS[d.level]}`}>{LEVEL_TEXT[d.level]}</span>}
        trailing={
          desktop ? (
            <RowActions
              actions={[
                { label: '完成', onClick: complete },
                { label: '編輯', onClick: edit },
              ]}
            />
          ) : undefined
        }
        onClick={onPressClick}
        mainProps={{ ...pressRest, className: 'no-callout' }}
      />
    </SwipeRow>
  );
}
