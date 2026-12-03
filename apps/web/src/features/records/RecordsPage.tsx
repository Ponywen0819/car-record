import { useMemo, useState } from 'react';
import {
  IonContent,
  IonHeader,
  IonLabel,
  IonPage,
  IonSegment,
  IonSegmentButton,
  IonTitle,
  IonToolbar,
} from '@ionic/react';
import { ListHeader, ListItem, SwipeRow, useActionSheet } from '@ponywen0819/ui-kit';
import { useHistory } from 'react-router-dom';
import { useServices } from '../../app/services';
import { useVehicleContext } from '../../app/vehicleContext';
import { useFormSheet } from '../../app/FormSheet';
import { useNotify } from '../../app/useNotify';
import type { FormRequest } from '../../app/formRequest';
import { useLongPress } from '../../hooks/useLongPress';
import { formatMoney } from '../../lib/format';
import { deleteWithUndo } from '../dashboard/undoableActions';
import { editRequest, groupByMonth, TABLE_NOUNS, toRecordRows, type RecordFilter, type RecordRow } from './recordsModel';
import { useIsDesktop } from '../../hooks/useMediaQuery';
import { hint } from '../../app/hints';
import { RowActions } from '../../components/RowActions';

const SEGMENTS: { value: RecordFilter; label: string }[] = [
  { value: 'all', label: '全部' },
  { value: 'fuel', label: '加油' },
  { value: 'maintenance', label: '保養' },
  { value: 'expenses', label: '費用' },
];

export function duplicateRequest(row: RecordRow): FormRequest {
  switch (row.table) {
    case 'fuel':
      return { kind: 'fuel', duplicateOf: row.record };
    case 'maintenance':
      return { kind: 'maintenance', duplicateOf: row.record };
    case 'expenses':
      return { kind: 'expense', duplicateOf: row.record };
  }
}

const ICONS: Record<RecordRow['table'], string> = { fuel: '⛽', maintenance: '🔧', expenses: '🧾' };

/**
 * Swipe left = delete (undo toast), swipe right = duplicate as a new record with today's
 * defaults, long-press = menu, tap = edit (SPEC §5.2).
 * Desktop: hover buttons instead of swipes, right click = menu, edit in the form dialog.
 */
function RecordItem(props: { row: RecordRow; desktop: boolean }) {
  const { row, desktop } = props;
  const { db } = useServices();
  const sheet = useFormSheet();
  const notify = useNotify();
  const history = useHistory();
  const present = useActionSheet();

  const edit = () => (desktop ? sheet.open(editRequest(row)) : history.push(`/records/${row.table}/${row.id}`));
  const duplicate = () => {
    sheet.open(duplicateRequest(row));
  };
  const remove = () => {
    void notify.runUndoable(() => deleteWithUndo(db, row.table, row.id, TABLE_NOUNS[row.table]));
  };
  const menu = () =>
    void present({
      header: row.title,
      subHeader: row.date,
      buttons: [
        { text: '編輯', handler: edit },
        { text: '複製成新的一筆', handler: duplicate },
        { text: '刪除', role: 'destructive', handler: remove },
        { text: '取消', role: 'cancel' },
      ],
    });
  const { onClick: onPressClick, ...pressRest } = useLongPress(menu, { onClick: edit });

  return (
    <SwipeRow
      start={{ label: '複製', tone: 'primary', onTrigger: duplicate, fullSwipe: true }}
      end={{ label: '刪除', tone: 'danger', onTrigger: remove, fullSwipe: true }}
    >
      <ListItem
        start={
          <span aria-hidden="true" style={{ fontSize: 22 }}>
            {ICONS[row.table]}
          </span>
        }
        title={row.title}
        subtitle={`${row.date.slice(5).replace('-', '/')}${row.detail ? ` · ${row.detail}` : ''}`}
        end={row.cost !== undefined ? <span className="record-cost">{formatMoney(row.cost)}</span> : undefined}
        trailing={
          desktop ? (
            <RowActions
              actions={[
                { label: '複製', onClick: duplicate },
                { label: '刪除', onClick: remove, tone: 'danger' },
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

export function RecordsPage() {
  const { vehicle, data } = useVehicleContext();
  const desktop = useIsDesktop();
  const [filter, setFilter] = useState<RecordFilter>('all');
  const groups = useMemo(
    () => groupByMonth(toRecordRows(data, filter, vehicle.fuelType)),
    [data, filter, vehicle.fuelType],
  );

  return (
    <IonPage>
      <IonHeader>
        <IonToolbar>
          <IonTitle>紀錄</IonTitle>
        </IonToolbar>
        <IonToolbar>
          <IonSegment value={filter} onIonChange={(e) => setFilter((e.detail.value as RecordFilter) ?? 'all')}>
            {SEGMENTS.map((s) => (
              <IonSegmentButton key={s.value} value={s.value}>
                <IonLabel>{s.label}</IonLabel>
              </IonSegmentButton>
            ))}
          </IonSegment>
        </IonToolbar>
      </IonHeader>
      <IonContent>
        {groups.length === 0 ? (
          <div className="empty">{hint('recordsEmpty', desktop)}</div>
        ) : (
          groups.map((g) => (
            <div key={g.month}>
              <ListHeader>
                <div className="month-header">
                  <span>{g.label}</span>
                  {g.total > 0 ? <span className="record-cost">{formatMoney(g.total)}</span> : null}
                </div>
              </ListHeader>
              <ul className="ui-list">
                {g.rows.map((row) => (
                  <RecordItem key={`${row.table}-${row.id}`} row={row} desktop={desktop} />
                ))}
              </ul>
            </div>
          ))
        )}
        <div className="field-hint" style={{ margin: '12px 20px 32px', textAlign: 'center' }}>
          {hint('records', desktop)}
        </div>
      </IonContent>
    </IonPage>
  );
}

