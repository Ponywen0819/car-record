import { useEffect, useState } from 'react';
import { ListItem } from '@ponywen0819/ui-kit';
import { useServices, useSyncStatus } from '../../app/services';
import { ApiTokenField } from '../../components/ApiTokenField';
import { syncChipInfo } from '../../components/SyncChip';
import { SyncFailures, useFailedEntries } from './SyncFailures';

export function SyncSection() {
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
