import { useCallback } from 'react';
import { BackButton, Page, PageHeader } from '@ponywen0819/ui-kit';
import type { RouteComponentProps } from 'react-router-dom';
import { useVehicleContext } from '../../app/vehicleContext';
import { FormHost } from '../../app/FormHost';
import type { FormRequest } from '../../app/formRequest';
import { useGoBack } from '../../app/useGoBack';
import type { RecordTable } from './recordsModel';

/** /records/:table/:id — full-page edit of a fuel / maintenance / expense record. */
export function EditRecordPage(props: RouteComponentProps<{ table: string; id: string }>) {
  const { table, id } = props.match.params;
  const { data } = useVehicleContext();
  const goBack = useGoBack('/records');

  const request: FormRequest | null = (() => {
    switch (table as RecordTable) {
      case 'fuel': {
        const record = data.fuel.find((r) => r.id === id);
        return record ? { kind: 'fuel', record } : null;
      }
      case 'maintenance': {
        const record = data.maintenance.find((r) => r.id === id);
        return record ? { kind: 'maintenance', record } : null;
      }
      case 'expenses': {
        const record = data.expenses.find((r) => r.id === id);
        return record ? { kind: 'expense', record } : null;
      }
      default:
        return null;
    }
  })();

  const noop = useCallback(() => {}, []);

  if (request) {
    return (
      <div className="ui-app-page">
        <FormHost
          key={`${table}-${id}`}
          request={request}
          chrome="page"
          expanded
          onExpand={noop}
          onDirtyChange={noop}
          onClose={goBack}
        />
      </div>
    );
  }

  return (
    <Page header={<PageHeader title="紀錄" start={<BackButton label="返回" onClick={goBack} />} />}>
      <div className="empty">找不到這筆紀錄（可能已刪除，或屬於其他車輛）。</div>
    </Page>
  );
}
