import { useCallback } from 'react';
import { useHistory } from 'react-router-dom';

/** Go back if reached by in-app navigation, otherwise replace with the fallback route. */
export function useGoBack(defaultHref: string): () => void {
  const history = useHistory();
  return useCallback(() => {
    if (history.action === 'PUSH') history.goBack();
    else history.replace(defaultHref);
  }, [history, defaultHref]);
}
