import type { SyncStatus } from '../sync/engine';

export type Tone = 'success' | 'warning' | 'medium' | 'danger' | 'primary';

const ERROR_LABELS: Record<string, string> = {
  unauthorized: '未授權',
};

export function syncChipInfo(status: SyncStatus): { label: string; tone: Tone } {
  if (status.state === 'syncing') return { label: '同步中…', tone: 'primary' };
  if (status.state === 'offline') {
    return {
      label: status.pending > 0 ? `離線 · ${status.pending} 筆待上傳` : '離線',
      tone: 'medium',
    };
  }
  // No 「同步錯誤：」 prefix: it gets cut off in the phone header.
  if (status.lastError === 'login-required') return { label: '請重新登入', tone: 'danger' };
  if (status.state === 'error') {
    const reason = status.lastError ? (ERROR_LABELS[status.lastError] ?? status.lastError) : undefined;
    return { label: reason ? `同步錯誤：${reason}` : '同步錯誤', tone: 'danger' };
  }
  if (status.failed > 0) return { label: `⚠ ${status.failed} 筆上傳失敗`, tone: 'danger' };
  if (status.pending > 0) return { label: `↑ ${status.pending} 筆待上傳`, tone: 'warning' };
  return { label: '✓ 已同步', tone: 'success' };
}

export function SyncChip(props: { status: SyncStatus; onTap: () => void; reload?: () => void }) {
  const info = syncChipInfo(props.status);
  // With failed uploads a plain "sync now" would be a no-op — the tap leads to the details.
  // A full navigation is the only way to reach the auth proxy's login page.
  const needsLogin = props.status.lastError === 'login-required';
  const tapHint = needsLogin ? '點一下重新登入' : props.status.failed > 0 ? '點一下查看上傳失敗原因' : '點一下立即同步';
  return (
    <button
      type="button"
      className={`sync-chip tone-${info.tone} pressable`}
      onClick={needsLogin ? (props.reload ?? (() => window.location.reload())) : props.onTap}
      aria-label={`${info.label}，${tapHint}`}
    >
      {info.label}
    </button>
  );
}
