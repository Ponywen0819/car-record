import { useCallback, useEffect, useState } from 'react';
import { BrowserRouter, NavLink, Redirect, Route } from 'react-router-dom';
import { AppFrame, Icon, OverlayProvider, Spinner, TabBar } from '@ponywen0819/ui-kit';
import { ServicesProvider, type Services } from './app/services';
import { VehicleSelectionProvider, VehicleStateProvider, useVehicleContext, useVehicleSelection } from './app/vehicleContext';
import { FormSheetProvider } from './app/FormSheet';
import { AddTabButton } from './app/AddTabButton';
import { AddRoute } from './app/AddRoute';
import { DesktopNav, useKeyboardShortcuts } from './app/DesktopNav';
import { TabOutlet } from './app/TabOutlet';
import { useIsDesktop } from './hooks/useMediaQuery';
import { ErrorBoundary } from './app/ErrorBoundary';
import { SwUpdatePrompt } from './app/SwUpdatePrompt';
import { updateAppBadge } from './app/appBadge';
import type { AddKind } from './app/deepLink';
import { badgeCount } from './features/dashboard/dashboardModel';
import { HomePage } from './features/dashboard/HomePage';
import { RecordsPage } from './features/records/RecordsPage';
import { EditRecordPage } from './features/records/EditRecordPage';
import { StatsPage } from './features/stats/StatsPage';
import { SettingsPage } from './features/settings/SettingsPage';
import { RemindersPage } from './features/reminders/RemindersPage';
import { FirstRunGate } from './features/onboarding/FirstRunGate';

function Splash() {
  return (
    <div className="splash">
      <Spinner />
    </div>
  );
}

function AppBadge() {
  const { state } = useVehicleContext();
  const count = badgeCount(state);
  useEffect(() => updateAppBadge(count), [count]);
  return null;
}

const TABS = [
  { path: '/home', render: () => <HomePage /> },
  { path: '/records', render: () => <RecordsPage /> },
  { path: '/stats', render: () => <StatsPage /> },
  { path: '/settings', render: () => <SettingsPage /> },
  { path: '/reminders', render: () => <RemindersPage /> },
];

function MainTabBar() {
  return (
    <TabBar label="主要">
      <NavLink className="ui-tab" to="/home">
        <Icon name="home" />
        <span>首頁</span>
      </NavLink>
      <NavLink className="ui-tab" to="/records">
        <Icon name="list" />
        <span>紀錄</span>
      </NavLink>
      <AddTabButton />
      <NavLink className="ui-tab" to="/stats">
        <Icon name="stats" />
        <span>統計</span>
      </NavLink>
      <NavLink className="ui-tab" to="/settings">
        <Icon name="settings" />
        <span>設定</span>
      </NavLink>
    </TabBar>
  );
}

/**
 * Phone: the bottom tab bar. Desktop (≥ 992px): side navigation + the same tab outlet;
 * AppFrame keeps the main slot mounted across width changes.
 */
function Shell() {
  const desktop = useIsDesktop();
  useKeyboardShortcuts();
  return (
    <AppFrame wide={desktop} sideNav={<DesktopNav />} tabBar={<MainTabBar />}>
      <TabOutlet tabs={TABS} redirectUnknownTo="/home">
        <Route exact path="/records/:table/:id" component={EditRecordPage} />
        <Route exact path="/add/:kind" component={AddRoute} />
        <Route exact path="/">
          <Redirect to="/home" />
        </Route>
      </TabOutlet>
    </AppFrame>
  );
}

function ConsumeOnce(props: { active: boolean; onConsume: () => void }) {
  const { active, onConsume } = props;
  useEffect(() => {
    if (active) onConsume();
  }, [active, onConsume]);
  return null;
}

function Main(props: { initialAdd: AddKind | null }) {
  const { current } = useVehicleSelection();
  const [initialAdd, setInitialAdd] = useState<AddKind | null>(props.initialAdd);
  const consumeInitialAdd = useCallback(() => setInitialAdd(null), []);

  useEffect(() => {
    if (!current) updateAppBadge(0);
  }, [current]);

  // No local vehicle yet: the first-run gate waits for the first sync, or offers a
  // way out, instead of inviting a possibly-duplicate vehicle right away.
  if (!current) return <FirstRunGate />;
  return (
    <VehicleStateProvider vehicleId={current.id} loading={<Splash />}>
      <AppBadge />
      <ConsumeOnce active={initialAdd !== null} onConsume={consumeInitialAdd} />
      <BrowserRouter>
        <FormSheetProvider initialRequest={initialAdd ? { kind: initialAdd } : null}>
          <Shell />
        </FormSheetProvider>
      </BrowserRouter>
    </VehicleStateProvider>
  );
}

export default function App(props: { services: Services; initialAdd?: AddKind | null }) {
  return (
    <OverlayProvider>
      <div className="app-layout">
        <SwUpdatePrompt />
        <div className="app-viewport">
          <ErrorBoundary>
            <ServicesProvider services={props.services}>
              <VehicleSelectionProvider loading={<Splash />}>
                <Main initialAdd={props.initialAdd ?? null} />
              </VehicleSelectionProvider>
            </ServicesProvider>
          </ErrorBoundary>
        </div>
      </div>
    </OverlayProvider>
  );
}
