import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { OverlayProvider } from '@ponywen0819/ui-kit';
import type { Vehicle } from '@car-record/shared';
import { PortalSection, VehicleRow } from './SettingsPage';

const sheetOpen = vi.hoisted(() => vi.fn());
const desktop = vi.hoisted(() => ({ value: false }));

vi.mock('../../app/services', () => ({ useServices: () => ({ db: {} }) }));
vi.mock('../../app/vehicleContext', () => ({
  useVehicleSelection: () => ({ vehicles: [], setCurrentId: vi.fn() }),
}));
vi.mock('../../app/FormSheet', () => ({ useFormSheet: () => ({ open: sheetOpen }) }));
vi.mock('../../app/useNotify', () => ({
  useNotify: () => ({ toast: vi.fn(), runUndoable: vi.fn() }),
}));
vi.mock('../../hooks/useMediaQuery', () => ({ useIsDesktop: () => desktop.value }));

const vehicle: Vehicle = { id: 'v1', name: '小白', fuelType: 'gasoline', createdAt: 1, updatedAt: 1 };

describe('VehicleRow', () => {
  beforeEach(() => vi.clearAllMocks());

  it('names the edit button after its vehicle and opens the editor', () => {
    render(
      <OverlayProvider>
        <VehicleRow vehicle={vehicle} current={false} />
      </OverlayProvider>,
    );
    const button = screen.getByRole('button', { name: '編輯 小白' });
    fireEvent.click(button);
    expect(sheetOpen).toHaveBeenCalledWith({ kind: 'vehicle', record: vehicle });
  });
});

describe('PortalSection', () => {
  afterEach(() => {
    desktop.value = false;
  });

  it('links back to the portal on the phone, which has no top navigation', () => {
    render(<PortalSection />);
    expect(screen.getByRole('link', { name: /回到 ponygames/ })).toHaveAttribute('href', 'https://home.ponygames.net/');
  });

  it('is left out on desktop, where the top navigation has the link', () => {
    desktop.value = true;
    render(<PortalSection />);
    expect(screen.queryByRole('link')).toBeNull();
  });
});
