import { BackButton, HeaderButton, Page, PageHeader } from '@ponywen0819/ui-kit';
import { useVehicleContext } from '../../app/vehicleContext';
import { useFormSheet } from '../../app/FormSheet';
import { useGoBack } from '../../app/useGoBack';
import { useExporters } from '../settings/useExporters';
import { DeadlineItem, ReminderItem } from './ReminderItems';
import { useIsDesktop } from '../../hooks/useMediaQuery';

/** /reminders — every reminder and deadline (deep link target, SPEC §5.4). */
export function RemindersPage() {
  const { vehicle, state } = useVehicleContext();
  const sheet = useFormSheet();
  const exporters = useExporters();
  const goBack = useGoBack('/home');
  // desktop: a top-level page in the side nav, so no back button
  const desktop = useIsDesktop();

  return (
    <Page
      header={
        <PageHeader
          title="提醒"
          start={desktop ? null : <BackButton label="首頁" onClick={goBack} />}
          end={<HeaderButton onClick={() => void exporters.exportIcs()}>加入行事曆</HeaderButton>}
        />
      }
    >
      <div className="section-title">
        <span>{vehicle.name} · 保養提醒</span>
        <button type="button" onClick={() => sheet.open({ kind: 'reminderRule' })}>
          新增
        </button>
      </div>
      {state.reminders.length > 0 ? (
        <ul className="ui-list ui-list-inset">
          {state.reminders.map((s) => (
            <ReminderItem key={s.rule.id} status={s} />
          ))}
        </ul>
      ) : (
        <div className="card empty">沒有啟用的提醒規則。</div>
      )}

      <div className="section-title">
        <span>證件與費用到期</span>
        <button type="button" onClick={() => sheet.open({ kind: 'deadline' })}>
          新增
        </button>
      </div>
      {state.deadlines.length > 0 ? (
        <ul className="ui-list ui-list-inset">
          {state.deadlines.map((d) => (
            <DeadlineItem key={d.deadline.id} status={d} />
          ))}
        </ul>
      ) : (
        <div className="card empty">尚未設定到期提醒。</div>
      )}
      <div className="ui-field-hint" style={{ margin: '12px 20px 32px' }}>
        iPhone 網頁 App 無法在關閉時跳出通知：可用右上角「加入行事曆」把到期日匯出成 .ics，由行事曆負責提醒。
      </div>
    </Page>
  );
}
