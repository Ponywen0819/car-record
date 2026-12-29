import { Button, Icon, ListItem, Page, PageHeader, SwipeRow, ThemeSelect, useActionSheet } from '@ponywen0819/ui-kit';
import { FUEL_TYPE_LABELS, type Vehicle } from '@car-record/shared';
import pkg from '../../../package.json';
import { PORTAL } from '../../app/navigation';
import { useServices } from '../../app/services';
import { useVehicleContext, useVehicleSelection } from '../../app/vehicleContext';
import { useFormSheet } from '../../app/FormSheet';
import { useNotify } from '../../app/useNotify';
import { RowActions } from '../../components/RowActions';
import { SectionHead } from '../../components/SectionHead';
import { useLongPress } from '../../hooks/useLongPress';
import { useIsDesktop } from '../../hooks/useMediaQuery';
import { deleteWithUndo } from '../dashboard/undoableActions';
import { DataSection } from './DataSection';
import { DeadlineSection, ReminderRuleSection } from './ReminderSettings';
import { SyncSection } from './SyncSection';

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
  const { vehicle } = useVehicleContext();
  const { vehicles, current } = useVehicleSelection();
  const activeId = current?.id ?? vehicle.id;
  const sheet = useFormSheet();

  return (
    <Page header={<PageHeader title="設定" />}>
      <SectionHead title="車輛" addLabel="新增車輛" onAdd={() => sheet.open({ kind: 'vehicle' })} />
      <ul className="ui-list">
        {vehicles.map((v) => (
          <VehicleRow key={v.id} vehicle={v} current={v.id === activeId} />
        ))}
      </ul>

      <ReminderRuleSection />
      <DeadlineSection />
      <DataSection />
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
