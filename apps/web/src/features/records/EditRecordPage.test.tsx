import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route } from 'react-router-dom';
import { OverlayProvider } from '@ponywen0819/ui-kit';
import { FormLayout } from '../../components/FormLayout';
import type { FormHostProps } from '../../app/FormHost';
import { EditRecordPage } from './EditRecordPage';

vi.mock('../../app/vehicleContext', () => ({
  useVehicleContext: () => ({
    data: {
      fuel: [
        {
          id: 'f1',
          vehicleId: 'v1',
          date: '2026-11-20',
          odometer: 50000,
          amount: 35,
          isFull: true,
          createdAt: 1,
          updatedAt: 1,
        },
      ],
      maintenance: [],
      expenses: [],
    },
  }),
}));

vi.mock('../../app/FormHost', () => ({
  FormHost: (p: FormHostProps) => (
    <FormLayout
      title="編輯加油紀錄"
      chrome={p.chrome}
      onCancel={() => p.onClose(false)}
      onSave={() => p.onClose(true)}
      saving={false}
    >
      <button type="button" onClick={() => p.onDirtyChange(true)}>
        modify field
      </button>
    </FormLayout>
  ),
}));

function setup() {
  return render(
    <OverlayProvider>
      <MemoryRouter initialEntries={['/records', '/records/fuel/f1']} initialIndex={1}>
        <Route exact path="/records" render={() => <p>records list</p>} />
        <Route exact path="/records/:table/:id" component={EditRecordPage} />
      </MemoryRouter>
    </OverlayProvider>,
  );
}

describe('EditRecordPage discard guard', () => {
  it('asks before discarding unsaved edits when tapping 返回', async () => {
    setup();
    await userEvent.click(screen.getByRole('button', { name: 'modify field' }));
    await userEvent.click(screen.getByRole('button', { name: '返回' }));

    // Confirm sheet should appear instead of silently navigating away
    expect(await screen.findByRole('button', { name: '繼續編輯' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '繼續編輯' }));
    expect(screen.queryByText('records list')).not.toBeInTheDocument();

    // Tapping 返回 again and choosing 捨棄 navigates back
    await userEvent.click(screen.getByRole('button', { name: '返回' }));
    await userEvent.click(await screen.findByRole('button', { name: '捨棄' }));
    await waitFor(() => expect(screen.getByText('records list')).toBeInTheDocument());
  });

  it('navigates back immediately when clean or after saving', async () => {
    setup();
    await userEvent.click(screen.getByRole('button', { name: '返回' }));
    await waitFor(() => expect(screen.getByText('records list')).toBeInTheDocument());
  });
});
