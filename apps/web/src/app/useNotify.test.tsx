import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { OverlayProvider } from '@ponywen0819/ui-kit';
import { useNotify } from './useNotify';

let api: ReturnType<typeof useNotify>;
function Grab() {
  api = useNotify();
  return null;
}
const setup = () =>
  render(
    <OverlayProvider>
      <Grab />
    </OverlayProvider>,
  );

afterEach(() => vi.useRealTimers());

describe('useNotify', () => {
  it('toast: short message at the top, gone after 1.5 s', () => {
    vi.useFakeTimers();
    setup();
    act(() => api.toast('已儲存', 'success'));
    const t = screen.getByRole('status');
    expect(t).toHaveTextContent('已儲存');
    expect(t.closest('.ui-toast-stack')).toHaveClass('ui-toast-top');
    act(() => vi.advanceTimersByTime(1600));
    expect(screen.queryByText('已儲存')).not.toBeInTheDocument();
  });

  it('error toasts are alerts and stay 4 s', () => {
    vi.useFakeTimers();
    setup();
    act(() => api.toast('失敗：x', 'danger'));
    expect(screen.getByRole('alert')).toHaveTextContent('失敗：x');
    act(() => vi.advanceTimersByTime(3000));
    expect(screen.getByRole('alert')).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(1100));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('runUndoable: bottom toast with 復原 for 5 s that runs undo()', async () => {
    setup();
    const undo = vi.fn(() => Promise.resolve());
    await act(() => api.runUndoable(async () => ({ message: '已刪除加油紀錄', undo })));
    const t = screen.getByText('已刪除加油紀錄');
    expect(t.closest('.ui-toast-stack')).toHaveClass('ui-toast-bottom');
    fireEvent.click(screen.getByRole('button', { name: '復原' }));
    expect(undo).toHaveBeenCalledTimes(1);
  });

  it('runUndoable: a failing action becomes an error toast', async () => {
    setup();
    await act(() =>
      api.runUndoable(async () => {
        throw new Error('boom');
      }),
    );
    expect(screen.getByRole('alert')).toHaveTextContent('失敗：boom');
  });
});
