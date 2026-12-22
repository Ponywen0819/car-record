import { useLiveQuery } from 'dexie-react-hooks';
import { ListItem } from '@ponywen0819/ui-kit';
import type { OutboxEntry } from '../../db/db';
import { useServices } from '../../app/services';
import { TABLE_LABELS } from './exportModel';

/** Loose record view — an outbox entry may predate the current schema. */
type LooseRecord = { id?: string; name?: string; date?: string; label?: string; deletedAt?: number };

/** A human-readable "what failed" line for one outbox entry. */
export function describeFailedEntry(entry: OutboxEntry): { title: string; error?: string } {
  const r = entry.record as unknown as LooseRecord;
  let ident: string;
  if (entry.table === 'vehicles') ident = r.name ?? '未命名車輛';
  else if (entry.table === 'reminderRules' || entry.table === 'deadlines') ident = r.label ?? '未命名項目';
  else ident = r.date ?? '未知日期';
  const deleted = r.deletedAt !== undefined ? '（已刪除）' : '';
  const error = entry.lastError?.trim();
  return { title: `${TABLE_LABELS[entry.table]} · ${ident}${deleted}`, error: error || undefined };
}

/** Failed outbox entries, live (insertion order by seq). */
export function useFailedEntries(): OutboxEntry[] {
  const { db } = useServices();
  const entries = useLiveQuery(() => db.outbox.where('status').equals('failed').toArray(), [db]);
  return entries ?? [];
}

/**
 * Failed-upload details for the Settings sync section: which records could not be pushed,
 * why, and the retry action. Renders nothing when there is nothing failed.
 */
export function SyncFailures(props: { entries: OutboxEntry[]; onRetry: () => void }) {
  if (props.entries.length === 0) return null;
  return (
    <>
      {props.entries.map((e) => {
        const d = describeFailedEntry(e);
        return <ListItem key={e.seq ?? e.mutationId} title={d.title} subtitle={d.error ?? '未知錯誤'} />;
      })}
      <li className="ui-item" style={{ padding: '8px 16px' }}>
        <span className="ui-item-subtitle">
          重試會重新送出這些變更；若一直失敗，再編輯該筆紀錄會以新內容取代舊變更。
        </span>
      </li>
      <ListItem title={<span className="action-danger">重試全部失敗變更</span>} onClick={props.onRetry} />
    </>
  );
}