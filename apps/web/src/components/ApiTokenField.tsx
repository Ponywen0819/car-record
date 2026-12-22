import { useState } from 'react';
import { useServices } from '../app/services';
import { useNotify } from '../app/useNotify';
import { getApiToken, isValidApiToken, setApiToken } from '../app/prefs';

/**
 * API token input (only needed when the server has API_TOKEN configured — SPEC §4.2).
 * Saving persists it locally and re-runs sync immediately, so a wrong/missing token
 * shows its effect right away. Shared by Settings (同步 section) and the first-run
 * sync-failed page.
 */
export function ApiTokenField() {
  const { engine } = useServices();
  const notify = useNotify();
  const [token, setToken] = useState(() => getApiToken() ?? '');

  return (
    <div className="button-row">
      <input
        className="ui-input"
        type="password"
        autoComplete="off"
        aria-label="API Token"
        value={token}
        placeholder="未設定"
        onChange={(e) => setToken(e.target.value)}
        style={{ flex: 3 }}
      />
      <button
        type="button"
        className="plain-button"
        onClick={() => {
          const t = token.trim();
          if (t && !isValidApiToken(t)) {
            notify.toast('Token 不能包含非 ASCII 字元，請確認沒有貼錯');
            return;
          }
          setApiToken(token);
          notify.toast(t ? '已儲存 Token' : '已清除 Token');
          void engine.syncNow();
        }}
      >
        儲存
      </button>
    </div>
  );
}