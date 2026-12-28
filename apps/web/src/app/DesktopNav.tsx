import { useEffect } from 'react';
import { useHistory } from 'react-router-dom';
import { useServices, useSyncStatus } from './services';
import { useVehicleContext, useVehicleSelection } from './vehicleContext';
import { useFormSheet } from './FormSheet';
import { TopNav } from './TopNav';
import { createShortcutHandler } from './shortcuts';
import { SyncChip } from '../components/SyncChip';

/** Overlays that own the keyboard while open. */
const OVERLAY_SELECTOR = '[aria-modal="true"], [role="menu"]';

/** Top navigation wired to the router, vehicle selection, form sheet and sync engine. */
export function DesktopNav() {
  const history = useHistory();
  const sheet = useFormSheet();
  const { engine } = useServices();
  const status = useSyncStatus();
  const { vehicle } = useVehicleContext();
  const { vehicles, setCurrentId } = useVehicleSelection();

  return (
    <TopNav
      vehicles={vehicles}
      currentId={vehicle.id}
      onSelectVehicle={setCurrentId}
      onAdd={(kind) => sheet.open({ kind })}
      ev={vehicle.fuelType === 'ev'}
      status={
        <SyncChip
          status={status}
          // failed uploads need the details page — a plain sync would be a no-op
          onTap={status.failed > 0 ? () => history.push('/settings') : () => void engine.syncNow()}
        />
      }
    />
  );
}

/** N = new fuel record, G H/R/S/T/C = go to a page (desktop; harmless elsewhere). */
export function useKeyboardShortcuts() {
  const history = useHistory();
  const sheet = useFormSheet();
  useEffect(() => {
    const handle = createShortcutHandler({
      onAdd: (kind) => sheet.open({ kind }),
      onNavigate: (path) => {
        if (window.location.pathname !== path) history.push(path);
      },
      isBlocked: () => document.querySelector(OVERLAY_SELECTOR) !== null,
    });
    const onKey = (e: KeyboardEvent) => {
      if (handle(e)) e.preventDefault();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [history, sheet]);
}
