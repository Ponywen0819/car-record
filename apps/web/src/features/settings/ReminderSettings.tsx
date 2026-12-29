import { ListItem, SwipeRow, Switch } from '@ponywen0819/ui-kit';
import type { Deadline, ReminderRule } from '@car-record/shared';
import { useServices } from '../../app/services';
import { useVehicleContext } from '../../app/vehicleContext';
import { useFormSheet } from '../../app/FormSheet';
import { useNotify } from '../../app/useNotify';
import { RowActions } from '../../components/RowActions';
import { SectionHead } from '../../components/SectionHead';
import { saveRecord, type Draft } from '../../db/repository';
import { isReminderSnoozed } from '../../domain';
import { useIsDesktop } from '../../hooks/useMediaQuery';
import { formatNumber } from '../../lib/format';
import { deleteWithUndo } from '../dashboard/undoableActions';
import { errorMessage, toDraft } from '../forms/formKit';

function ruleInterval(r: ReminderRule): string {
  return [r.everyKm ? `每 ${formatNumber(r.everyKm)} km` : '', r.everyMonths ? `每 ${r.everyMonths} 個月` : '']
    .filter(Boolean)
    .join('／');
}

function RuleRow(props: { rule: ReminderRule; snoozed: boolean }) {
  const { rule, snoozed } = props;
  const { db } = useServices();
  const sheet = useFormSheet();
  const notify = useNotify();
  const desktop = useIsDesktop();
  const remove = () => void notify.runUndoable(() => deleteWithUndo(db, 'reminderRules', rule.id, `「${rule.label}」提醒`));
  const toggle = (enabled: boolean) => {
    saveRecord(db, 'reminderRules', { ...toDraft(rule), enabled } as Draft<'reminderRules'>).catch((e) =>
      notify.toast(`儲存失敗：${errorMessage(e)}`, 'danger'),
    );
  };
  return (
    <SwipeRow end={{ label: '刪除', tone: 'danger', onTrigger: remove, fullSwipe: true }}>
      <ListItem
        title={rule.label}
        subtitle={`${ruleInterval(rule)}${snoozed ? ' · 已延後' : ''}`}
        detail
        onClick={() => sheet.open({ kind: 'reminderRule', record: rule })}
        trailing={
          <>
            <Switch checked={rule.enabled} label={`啟用 ${rule.label}`} onChange={toggle} />
            {desktop ? <RowActions actions={[{ label: '刪除', onClick: remove, tone: 'danger' }]} /> : null}
          </>
        }
      />
    </SwipeRow>
  );
}

function DeadlineRow(props: { deadline: Deadline }) {
  const { deadline: d } = props;
  const { db } = useServices();
  const sheet = useFormSheet();
  const notify = useNotify();
  const desktop = useIsDesktop();
  const remove = () => void notify.runUndoable(() => deleteWithUndo(db, 'deadlines', d.id, `「${d.label}」`));
  return (
    <SwipeRow end={{ label: '刪除', tone: 'danger', onTrigger: remove, fullSwipe: true }}>
      <ListItem
        title={d.label}
        subtitle={`${d.dueDate} · 提前 ${d.remindDaysBefore} 天${d.repeatEveryMonths ? ` · 每 ${d.repeatEveryMonths} 個月` : ''}`}
        detail
        onClick={() => sheet.open({ kind: 'deadline', record: d })}
        trailing={desktop ? <RowActions actions={[{ label: '刪除', onClick: remove, tone: 'danger' }]} /> : undefined}
      />
    </SwipeRow>
  );
}

export function ReminderRuleSection() {
  const { vehicle, data, state, today } = useVehicleContext();
  const sheet = useFormSheet();
  const currentOdometer = state.estimate?.value ?? null;
  return (
    <>
      <SectionHead title={<>{vehicle.name} · 保養提醒規則</>} onAdd={() => sheet.open({ kind: 'reminderRule' })} />
      {data.reminderRules.length > 0 ? (
        <ul className="ui-list">
          {data.reminderRules.map((r) => (
            <RuleRow key={r.id} rule={r} snoozed={isReminderSnoozed(r, currentOdometer, today)} />
          ))}
        </ul>
      ) : (
        <p className="empty">沒有提醒規則。</p>
      )}
    </>
  );
}

export function DeadlineSection() {
  const { data } = useVehicleContext();
  const sheet = useFormSheet();
  return (
    <>
      <SectionHead title="證件與費用到期" onAdd={() => sheet.open({ kind: 'deadline' })} />
      {data.deadlines.length > 0 ? (
        <ul className="ui-list">
          {[...data.deadlines]
            .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
            .map((d) => (
              <DeadlineRow key={d.id} deadline={d} />
            ))}
        </ul>
      ) : (
        <p className="empty">保險、定期驗車、駕照、牌照稅、燃料費。</p>
      )}
    </>
  );
}
