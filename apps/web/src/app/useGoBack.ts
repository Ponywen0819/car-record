import { useCallback } from 'react';
import { useHistory } from 'react-router-dom';

export function useGoBack(defaultHref: string): () => void {
  const history = useHistory();
  return useCallback(() => {
    if (history.action === 'PUSH') history.goBack();
    else history.replace(defaultHref);
  }, [history, defaultHref]);
}
