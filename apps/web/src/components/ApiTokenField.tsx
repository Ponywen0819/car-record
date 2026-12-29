import { useState } from 'react';
import { Button } from '@ponywen0819/ui-kit';
import { useServices } from '../app/services';
import { useNotify } from '../app/useNotify';
import { getApiToken, isValidApiToken, setApiToken } from '../app/prefs';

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
      <Button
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
      </Button>
    </div>
  );
}