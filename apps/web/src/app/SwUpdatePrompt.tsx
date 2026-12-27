import { useEffect, useRef } from 'react';
import { useToast } from '@ponywen0819/ui-kit';
import { SW_UPDATE_EVENT, confirmSwUpdate, hasWaitingUpdate } from './registerServiceWorker';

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
  const shown = useRef(false);
  useEffect(() => {
    const show = () => {
      if (shown.current) return;
      shown.current = true;
      showToast({
        message: '發現新版本，更新後頁面將重新載入',
        duration: 0,
        position: 'top',
        action: {
          label: '立即更新',
          onClick: () => {
            shown.current = false;
            confirmSwUpdate();
          },
        },
      });
    };
    // The SW registration resolves asynchronously; its "already waiting" announce can
    // fire before React mounts this component and attaches the listener. Catch that
    // case by checking the current state on mount — the event covers updates that
    // arrive later, so the two never double-show for the same worker.
    if (hasWaitingUpdate()) show();
    window.addEventListener(SW_UPDATE_EVENT, show);
    return () => window.removeEventListener(SW_UPDATE_EVENT, show);
  }, [showToast]);
  return null;
}