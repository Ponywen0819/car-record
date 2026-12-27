import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { OverlayProvider } from '@ponywen0819/ui-kit';
import { FORM_TITLE_ID, FormSheetProvider, useFormSheet } from './FormSheet';
import type { FormHostProps } from './FormHost';

// The real forms need the database; a stand-in form exercises only the sheet's wiring.
vi.mock('./FormHost', () => ({
  FormHost: (p: FormHostProps) => (
    <div>
      <span id={FORM_TITLE_ID}>記加油</span>
      <button type="button" onClick={() => p.onDirtyChange(true)}>
        edit a field
      </button>
      <button type="button" onClick={() => p.onClose(false)}>
        取消
      </button>
      <button type="button" onClick={() => p.onClose(true)}>
        儲存
      </button>
    </div>
  ),
}));

function Opener() {
  const sheet = useFormSheet();
  return (
    <button type="button" onClick={() => sheet.open({ kind: 'fuel' })}>
      open
    </button>
  );
}

const setup = () =>
  render(
    <OverlayProvider>
      <FormSheetProvider>
        <Opener />
      </FormSheetProvider>
    </OverlayProvider>,
  );

describe('FormSheetProvider', () => {
  it('the sheet is named by the form title', async () => {
    setup();
    await userEvent.click(screen.getByRole('button', { name: 'open' }));
    expect(screen.getByRole('dialog', { name: '記加油' })).toBeInTheDocument();
  });

  it('取消 without changes closes at once', async () => {
    setup();
    await userEvent.click(screen.getByRole('button', { name: 'open' }));
    await userEvent.click(screen.getByRole('button', { name: '取消' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: '記加油' })).not.toBeInTheDocument());
  });

  it('取消 with unsaved changes asks first (as dragging down or Esc does)', async () => {
    setup();
    await userEvent.click(screen.getByRole('button', { name: 'open' }));
    await userEvent.click(screen.getByRole('button', { name: 'edit a field' }));
    await userEvent.click(screen.getByRole('button', { name: '取消' }));
    await userEvent.click(await screen.findByRole('button', { name: '繼續編輯' }));
    expect(screen.getByRole('dialog', { name: '記加油' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: '取消' }));
    await userEvent.click(await screen.findByRole('button', { name: '捨棄' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: '記加油' })).not.toBeInTheDocument());
  });

  it('the form stays in the sheet while it slides out (no blank sheet)', async () => {
    setup();
    await userEvent.click(screen.getByRole('button', { name: 'open' }));
    await userEvent.click(screen.getByRole('button', { name: '儲存' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    const closing = document.querySelector('[data-state="closing"]');
    expect(closing).not.toBeNull();
    expect(closing).toHaveTextContent('記加油');
    await waitFor(() => expect(document.querySelector('[data-state="closing"]')).toBeNull());
  });

  it('opening again after closing shows a fresh form', async () => {
    setup();
    await userEvent.click(screen.getByRole('button', { name: 'open' }));
    await userEvent.click(screen.getByRole('button', { name: 'edit a field' }));
    await userEvent.click(screen.getByRole('button', { name: '儲存' }));
    await userEvent.click(screen.getByRole('button', { name: 'open' }));
    // the form was dirty before saving; the new one is clean, so 取消 closes at once
    await userEvent.click(screen.getByRole('button', { name: '取消' }));
    expect(screen.queryByRole('button', { name: '捨棄' })).not.toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog', { name: '記加油' })).not.toBeInTheDocument());
  });

  it('saving closes without asking even when the form was dirty', async () => {
    setup();
    await userEvent.click(screen.getByRole('button', { name: 'open' }));
    await userEvent.click(screen.getByRole('button', { name: 'edit a field' }));
    await userEvent.click(screen.getByRole('button', { name: '儲存' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('opening a new form while a dirty form is already open asks before discarding', async () => {
    function MultiOpener() {
      const sheet = useFormSheet();
      return (
        <>
          <button type="button" onClick={() => sheet.open({ kind: 'fuel' })}>
            open fuel
          </button>
          <button type="button" onClick={() => sheet.open({ kind: 'expense' })}>
            open expense
          </button>
        </>
      );
    }
    render(
      <OverlayProvider>
        <FormSheetProvider>
          <MultiOpener />
        </FormSheetProvider>
      </OverlayProvider>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'open fuel' }));
    await userEvent.click(screen.getByRole('button', { name: 'edit a field' }));
    // Trigger opening another form programmatically (like a deep link) while dirty
    await userEvent.click(screen.getByRole('button', { name: 'open expense', hidden: true }));
    expect(await screen.findByRole('button', { name: '捨棄' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '繼續編輯' }));
    // Still dirty: pressing 取消 must still ask
    await userEvent.click(screen.getByRole('button', { name: '取消' }));
    expect(await screen.findByRole('button', { name: '捨棄' })).toBeInTheDocument();
  });
});
