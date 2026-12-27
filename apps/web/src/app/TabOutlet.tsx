import { useLayoutEffect, useRef, type ReactNode } from 'react';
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

function normalizePath(p: string): string {
  return p.length > 1 ? p.replace(/\/+$/, '') : p;
}

/**
 * Keeps visited tabs mounted and hidden when inactive so scroll position and local state
 * survive tab switches. Non-tab routes render via <Switch> while all tabs stay hidden.
 */
export function TabOutlet(props: TabOutletProps) {
  const { pathname } = useLocation();
  const normalized = normalizePath(pathname);
  const visited = useRef<Set<string>>(new Set());
  const slots = useRef<Map<string, HTMLDivElement>>(new Map());
  const scrollTops = useRef<Map<string, number>>(new Map());
  const activeTab = props.tabs.find((t) => t.path === normalized);
  if (activeTab) visited.current.add(activeTab.path);

  // display: none (from `hidden`) resets scrollTop of inner scroll containers in Safari/Chromium.
  // Restore the saved scrollTop whenever a tab becomes active again.
  useLayoutEffect(() => {
    if (!activeTab) return;
    const saved = scrollTops.current.get(activeTab.path);
    if (saved === undefined) return;
    const scroller = slots.current.get(activeTab.path)?.querySelector<HTMLElement>('.ui-app-content');
    if (scroller) scroller.scrollTop = saved;
  }, [activeTab?.path]);

  return (
    <>
      {props.tabs.map((t) =>
        visited.current.has(t.path) ? (
          <div
            key={t.path}
            ref={(el) => {
              if (el) slots.current.set(t.path, el);
              else slots.current.delete(t.path);
            }}
            className="tab-slot"
            hidden={t.path !== activeTab?.path}
            onScrollCapture={(e) => {
              const target = e.target as HTMLElement | null;
              if (target?.classList?.contains('ui-app-content')) {
                scrollTops.current.set(t.path, target.scrollTop);
              }
            }}
          >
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
