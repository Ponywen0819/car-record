import { useEffect } from 'react';
import { useToast } from '@ponywen0819/ui-kit';
import { SW_UPDATE_EVENT, confirmSwUpdate } from './registerServiceWorker';

/**
 * Asks the user before applying a new service worker: a new worker installs and
 * WAITs; registerServiceWorker fires SW_UPDATE_EVENT and this prompt offers the
 * update. The toast is persistent (duration 0) — the update waits for the user,
 * not the other way around, so an open form is never destroyed silently.
 * Confirming tells the waiting worker to take control; registerServiceWorker
 * then reloads the page exactly once (controllerchange + confirmed).
 */
export function SwUpdatePrompt() {
  const showToast = useToast();
  useEffect(() => {
    const onAnnounce = () => {
      showToast({
        message: '發現新版本，更新後頁面將重新載入',
        duration: 0,
        position: 'top',
        action: {
          label: '立即更新',
          onClick: () => {
            confirmSwUpdate();
          },
        },
      });
    };
    window.addEventListener(SW_UPDATE_EVENT, onAnnounce);
    return () => window.removeEventListener(SW_UPDATE_EVENT, onAnnounce);
  }, [showToast]);
  return null;
}