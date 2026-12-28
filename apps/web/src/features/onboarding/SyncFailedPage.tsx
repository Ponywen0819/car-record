import { Button } from '@ponywen0819/ui-kit';
import { useServices, useSyncStatus } from '../../app/services';
import { ApiTokenField } from '../../components/ApiTokenField';

/**
 * First run, no vehicle locally, and the first sync never succeeded: we cannot know
 * whether the account already has vehicles, so offering the create-vehicle form right
 * away risks duplicates. Explain, offer retry + the API token (settings is unreachable
 * before a vehicle exists), and never dead-end: the user may proceed offline anyway —
 * the vehicle queues in the outbox and syncs when the server is reachable again.
 */
export function SyncFailedPage(props: { onProceedOffline: () => void }) {
  const { engine } = useServices();
  const status = useSyncStatus();

  return (
    <div className="ui-app-page page-onboarding">
      <div className="onboarding-body">
        <h2>無法連線到伺服器</h2>
        <p className="muted">
          第一次同步尚未完成，無法確認伺服器上是否已有車輛——先不要建立新車，避免重複。
          {status.lastError ? `（${status.lastError}）` : ''}
          請確認網路連線；若 server 有設定 API_TOKEN，請在下面輸入後點「儲存」。
        </p>
        <ApiTokenField />
        <div className="button-row" style={{ marginTop: 16 }}>
          <Button onClick={() => void engine.syncNow()}>
            重試
          </Button>
          <Button onClick={props.onProceedOffline}>
            仍要離線建立車輛
          </Button>
        </div>
      </div>
    </div>
  );
}