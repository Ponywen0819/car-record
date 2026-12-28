import { useEffect, useRef, useState } from 'react';
import { Button, Icon, ListItem, Page, PageHeader, SwipeRow, Switch, ThemeSelect, useActionSheet } from '@ponywen0819/ui-kit';
import { FUEL_TYPE_LABELS, type Deadline, type ReminderRule, type Vehicle } from '@car-record/shared';
import pkg from '../../../package.json';
import { PORTAL } from '../../app/navigation';
import { useServices, useSyncStatus } from '../../app/services';
import { useVehicleContext, useVehicleSelection } from '../../app/vehicleContext';
import { useFormSheet } from '../../app/FormSheet';
import { useNotify } from '../../app/useNotify';
import { saveRecord, type Draft } from '../../db/repository';
import { syncChipInfo } from '../../components/SyncChip';
import { ApiTokenField } from '../../components/ApiTokenField';
import { useLongPress } from '../../hooks/useLongPress';
import { isReminderSnoozed } from '../../domain';
import { formatNumber } from '../../lib/format';
import { errorMessage, toDraft } from '../forms/formKit';
import { deleteWithUndo } from '../dashboard/undoableActions';
import { CSV_COLUMNS, TABLE_LABELS } from './exportModel';
import { SyncFailures, useFailedEntries } from './SyncFailures';
import { useExporters, type CsvTable } from './useExporters';
import { useIsDesktop } from '../../hooks/useMediaQuery';
import { RowActions } from '../../components/RowActions';

export function VehicleRow(props: { vehicle: Vehicle; current: boolean }) {
  const { vehicle: v } = props;
  const { db } = useServices();
  const { vehicles, setCurrentId } = useVehicleSelection();
  const sheet = useFormSheet();
  const notify = useNotify();
  const desktop = useIsDesktop();
  const present = useActionSheet();

  const edit = () => {
    sheet.open({ kind: 'vehicle', record: v });
  };
  const remove = () => {
    if (props.current) {
      const other = vehicles.find((x) => x.id !== v.id);
      if (other) setCurrentId(other.id);
    }
    void notify.runUndoable(async () => {
      const u = await deleteWithUndo(db, 'vehicles', v.id, `「${v.name}」`);
      return {
        message: u.message,
        undo: async () => {
          await u.undo();
          setCurrentId(v.id);
        },
      };
    });
  };
  const menu = () =>
    void present({
      header: v.name,
      buttons: [
        { text: '切換到這台車', handler: () => setCurrentId(v.id) },
        { text: '編輯', handler: edit },
        { text: '刪除', role: 'destructive', handler: remove },
        { text: '取消', role: 'cancel' },
      ],
    });
  const { onClick: onPressClick, ...pressRest } = useLongPress(menu, { onClick: () => setCurrentId(v.id) });

  return (
    <SwipeRow end={{ label: '刪除', tone: 'danger', onTrigger: remove, fullSwipe: true }}>
      <ListItem
        start={
          <Icon
            name={props.current ? 'check-circle' : 'circle'}
            className={props.current ? 'vehicle-icon active' : 'vehicle-icon'}
          />
        }
        title={v.name}
        subtitle={[v.plate, v.brand, v.model, FUEL_TYPE_LABELS[v.fuelType]].filter(Boolean).join(' · ')}
        trailing={
          <>
            <Button aria-label={`編輯 ${v.name}`} onClick={edit}>
              編輯
            </Button>
            {desktop ? <RowActions actions={[{ label: '刪除', onClick: remove, tone: 'danger' }]} /> : null}
          </>
        }
        onClick={onPressClick}
        mainProps={{ ...pressRest, className: 'no-callout' }}
      />
    </SwipeRow>
  );
}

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

function SyncSection() {
  const { engine } = useServices();
  const status = useSyncStatus();
  const failedEntries = useFailedEntries();
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const info = syncChipInfo(status);

  useEffect(() => {
    navigator.storage
      ?.persisted?.()
      .then(setPersisted)
      .catch(() => setPersisted(null));
  }, []);

  return (
    <>
      <h2>同步</h2>
      <ul className="ui-list">
        <ListItem
          title="狀態"
          subtitle={`${info.label}${status.lastSyncAt ? ` · 上次同步 ${new Date(status.lastSyncAt).toLocaleString('zh-TW')}` : ''}`}
        />
        <SyncFailures entries={failedEntries} onRetry={() => void engine.retryFailed()} />
        <ListItem title={<span className="action-primary">立即同步</span>} onClick={() => void engine.syncNow()} />
        <ListItem title="API Token（選用）" subtitle="server 有設定 API_TOKEN 時才需要" />
        <li className="list-block">
          <ApiTokenField />
        </li>
        {persisted !== null ? (
          <li className="list-block">
            <span className="ui-item-subtitle">
              本機儲存：{persisted ? '已啟用持久化' : '可能被系統清除（未上傳的變更有遺失風險）'}
            </span>
          </li>
        ) : null}
      </ul>
    </>
  );
}

/** The way back to the portal on the phone; on desktop the top navigation has it. */
export function PortalSection() {
  if (useIsDesktop()) return null;
  return (
    <>
      <h2>其他服務</h2>
      <ul className="ui-list">
        <li className="ui-item">
          <a className="ui-item-main" href={PORTAL.href} style={{ textDecoration: 'none' }}>
            <span className="ui-item-text">
              <span className="ui-item-title">回到 {PORTAL.label}</span>
              <span className="ui-item-subtitle">所有服務的入口</span>
            </span>
            <Icon name="chevron-forward" size={18} className="ui-item-detail" />
          </a>
        </li>
      </ul>
    </>
  );
}

export function SettingsPage() {
  const { vehicle, data, state, today } = useVehicleContext();
  const { vehicles, current } = useVehicleSelection();
  const activeId = current?.id ?? vehicle.id;
  const currentOdometer = state.estimate?.value ?? null;
  const sheet = useFormSheet();
  const exporters = useExporters();
  const presentSheet = useActionSheet();
  const importInput = useRef<HTMLInputElement>(null);

  const chooseCsv = () =>
    void presentSheet({
      header: '匯出 CSV',
      buttons: [
        ...(Object.keys(CSV_COLUMNS) as CsvTable[]).map((t) => ({
          text: TABLE_LABELS[t],
          handler: () => void exporters.exportCsv(t),
        })),
        { text: '取消', role: 'cancel' },
      ],
    });

  return (
    <Page header={<PageHeader title="設定" />}>
      <div className="ui-section-head">
          <h2>車輛</h2>
          <button type="button" onClick={() => sheet.open({ kind: 'vehicle' })}>
            新增車輛
          </button>
        </div>
        <ul className="ui-list">
          {vehicles.map((v) => (
            <VehicleRow key={v.id} vehicle={v} current={v.id === activeId} />
          ))}
        </ul>

        <div className="ui-section-head">
          <h2>{vehicle.name} · 保養提醒規則</h2>
          <button type="button" onClick={() => sheet.open({ kind: 'reminderRule' })}>
            新增
          </button>
        </div>
        {data.reminderRules.length > 0 ? (
          <ul className="ui-list">
            {data.reminderRules.map((r) => (
              <RuleRow key={r.id} rule={r} snoozed={isReminderSnoozed(r, currentOdometer, today)} />
            ))}
          </ul>
        ) : (
          <p className="empty">沒有提醒規則。</p>
        )}

        <div className="ui-section-head">
          <h2>證件與費用到期</h2>
          <button type="button" onClick={() => sheet.open({ kind: 'deadline' })}>
            新增
          </button>
        </div>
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

        <h2>資料匯出／匯入</h2>
        <ul className="ui-list">
          <ListItem title="匯出備份（JSON）" subtitle="所有車輛與紀錄" detail onClick={() => void exporters.exportJson()} />
          <ListItem title="匯出 CSV" subtitle="可用 Excel／Numbers 開啟" detail onClick={chooseCsv} />
          <ListItem title="提醒加入行事曆（.ics）" subtitle="由 iOS 行事曆負責通知" detail onClick={() => void exporters.exportIcs()} />
          <ListItem
            title="從 JSON 備份匯入"
            subtitle="匯入前會先顯示內容並確認"
            detail
            onClick={() => importInput.current?.click()}
          />
        </ul>
        <input
          ref={importInput}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void exporters.importJson(file);
          }}
        />

        <SyncSection />

        <h2>外觀</h2>
        <ul className="ui-list">
          <ListItem title="配色" trailing={<ThemeSelect />} />
        </ul>

        <PortalSection />

        <h2>關於</h2>
        <ul className="ui-list">
          <ListItem title="版本" end={`v${pkg.version}`} />
        </ul>
        <div style={{ height: 32 }} />
    </Page>
  );
}
