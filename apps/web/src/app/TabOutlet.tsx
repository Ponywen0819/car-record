import { useRef, type ReactNode } from 'react';
import { Redirect, Route, Switch, useLocation } from 'react-router-dom';

export interface TabDef {
  path: string;
  render: () => ReactNode;
}

export interface TabOutletProps {
  tabs: readonly TabDef[];
  /** Non-tab routes rendered when no tab matches the current pathname. */
  children?: ReactNode;
  /** When set, a pathname matching no tab and no child route redirects here instead of rendering blank. */
  redirectUnknownTo?: string;
}

/**
 * Keeps visited tabs mounted and hidden when inactive so scroll position and local state
 * survive tab switches. Non-tab routes render via <Switch> while all tabs stay hidden.
 */
export function TabOutlet(props: TabOutletProps) {
  const { pathname } = useLocation();
  const visited = useRef<Set<string>>(new Set());
  const activeTab = props.tabs.find((t) => t.path === pathname);
  if (activeTab) visited.current.add(activeTab.path);

  return (
    <>
      {props.tabs.map((t) =>
        visited.current.has(t.path) ? (
          <div key={t.path} className="tab-slot" hidden={t.path !== activeTab?.path}>
            {t.render()}
          </div>
        ) : null,
      )}
      {activeTab ? null : (
        <Switch>
          {props.children}
          {props.redirectUnknownTo ? (
            <Route render={() => <Redirect to={props.redirectUnknownTo!} />} />
          ) : null}
        </Switch>
      )}
    </>
  );
}
