import { BackButton, HeaderButton, Page, PageHeader } from '@ponywen0819/ui-kit';
import { SectionHead } from '../../components/SectionHead';
import { useVehicleContext } from '../../app/vehicleContext';
import { useFormSheet } from '../../app/FormSheet';
import { useGoBack } from '../../app/useGoBack';
import { useExporters } from '../settings/useExporters';
import { DeadlineItem, ReminderItem } from './ReminderItems';
import { useIsDesktop } from '../../hooks/useMediaQuery';

export function RemindersPage() {
  const { vehicle, state } = useVehicleContext();
  const sheet = useFormSheet();
  const exporters = useExporters();
  const goBack = useGoBack('/home');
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
      <SectionHead title={<>{vehicle.name} · 保養提醒</>} onAdd={() => sheet.open({ kind: 'reminderRule' })} />
      {state.reminders.length > 0 ? (
        <ul className="ui-list">
          {state.reminders.map((s) => (
            <ReminderItem key={s.rule.id} status={s} />
          ))}
        </ul>
      ) : (
        <p className="empty">沒有啟用的提醒規則。</p>
      )}

      <SectionHead title="證件與費用到期" onAdd={() => sheet.open({ kind: 'deadline' })} />
      {state.deadlines.length > 0 ? (
        <ul className="ui-list">
          {state.deadlines.map((d) => (
            <DeadlineItem key={d.deadline.id} status={d} />
          ))}
        </ul>
      ) : (
        <p className="empty">尚未設定到期提醒。</p>
      )}
      <div className="page-hint">
        iPhone 網頁 App 無法在關閉時跳出通知：可用右上角「加入行事曆」把到期日匯出成 .ics，由行事曆負責提醒。
      </div>
    </Page>
  );
}
