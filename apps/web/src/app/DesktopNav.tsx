import { useEffect } from 'react';
import { useHistory } from 'react-router-dom';
import { useServices, useSyncStatus } from './services';
import { useVehicleContext, useVehicleSelection } from './vehicleContext';
import { useFormSheet } from './FormSheet';
import { TopNav } from './TopNav';
import { createShortcutHandler } from './shortcuts';
import { SyncChip } from '../components/SyncChip';

const OVERLAY_SELECTOR = '[aria-modal="true"], [role="menu"]';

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
          onTap={status.failed > 0 ? () => history.push('/settings') : () => void engine.syncNow()}
        />
      }
    />
  );
}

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
