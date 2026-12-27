import { useEffect, useState } from 'react';
import { Banner } from '@ponywen0819/ui-kit';
import { SW_UPDATE_EVENT, confirmSwUpdate, hasWaitingUpdate } from './registerServiceWorker';

const UPDATE_MESSAGE = {
  idle: '',
  ready: '發現新版本，更新後頁面將重新載入。',
  applying: '正在套用更新，頁面即將重新載入。',
  unavailable: '暫時無法套用更新，請再試一次。',
};

/** Keeps the update available until the user chooses to reload. */
export function SwUpdatePrompt() {
  const [state, setState] = useState<keyof typeof UPDATE_MESSAGE>('idle');
  useEffect(() => {
    const show = () => setState((current) => current === 'applying' ? current : 'ready');
    window.addEventListener(SW_UPDATE_EVENT, show);
    // A worker can be waiting before React attaches the event listener.
    if (hasWaitingUpdate()) show();
    return () => window.removeEventListener(SW_UPDATE_EVENT, show);
  }, []);

  const active = state !== 'idle';
  const applying = state === 'applying';
  return (
    <Banner tone="info" className={active ? 'sw-update-banner sw-update-banner-active' : 'sw-update-banner'}>
      <div role="status">{UPDATE_MESSAGE[state]}</div>
      {active && (
        <button type="button" disabled={applying} onClick={() => setState(confirmSwUpdate() ? 'applying' : 'unavailable')}>
          {applying ? '更新中…' : '立即更新'}
        </button>
      )}
    </Banner>
  );
}
