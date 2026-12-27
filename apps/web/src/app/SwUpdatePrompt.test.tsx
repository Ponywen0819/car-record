import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { OverlayProvider, useToast } from '@ponywen0819/ui-kit';
import { SwUpdatePrompt } from './SwUpdatePrompt';
import { SW_UPDATE_EVENT, confirmSwUpdate, hasWaitingUpdate } from './registerServiceWorker';

// confirmSwUpdate itself is covered by registerServiceWorker.test.ts (fake SW harness);
// here we only verify the prompt wires the button to it. jsdom has no real ServiceWorkerRegistration.
vi.mock('./registerServiceWorker', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./registerServiceWorker')>();
  return { ...actual, confirmSwUpdate: vi.fn(() => true), hasWaitingUpdate: vi.fn(() => false) };
});

function ToastBurst() {
  const toast = useToast();
  return (
    <button onClick={() => {
      for (const message of ['通知一', '通知二', '通知三']) toast({ message, position: 'top' });
    }}>
      顯示通知
    </button>
  );
}

function setup() {
  return render(
    <OverlayProvider>
      <SwUpdatePrompt />
      <ToastBurst />
    </OverlayProvider>,
  );
}

function announce() {
  act(() => {
    window.dispatchEvent(new Event(SW_UPDATE_EVENT));
  });
}

afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe('SwUpdatePrompt', () => {
  it('keeps the update banner available after a burst of top toasts and after time passes', () => {
    vi.useFakeTimers();
    setup();
    announce();

    expect(screen.getByRole('status')).toHaveTextContent('發現新版本');
    fireEvent.click(screen.getByRole('button', { name: '顯示通知' }));
    expect(screen.getByText('通知三')).toBeVisible();
    expect(screen.getByRole('button', { name: '立即更新' })).toBeVisible();
    act(() => vi.advanceTimersByTime(60_000));
    expect(screen.getByRole('status')).toHaveTextContent('發現新版本');
    expect(confirmSwUpdate).not.toHaveBeenCalled();
  });

  it('the 更新 button hands control to the waiting worker via confirmSwUpdate', () => {
    setup();
    announce();
    fireEvent.click(screen.getByRole('button', { name: '立即更新' }));
    announce();
    expect(screen.getByRole('button', { name: '更新中…' })).toBeDisabled();
    expect(confirmSwUpdate).toHaveBeenCalledTimes(1);
  });

  it('offers the update if the worker was already waiting before mount', () => {
    vi.mocked(hasWaitingUpdate).mockReturnValueOnce(true);
    setup();
    expect(screen.getByRole('button', { name: '立即更新' })).toBeVisible();
  });

  it('keeps the action available when the worker cannot apply the update', () => {
    vi.mocked(confirmSwUpdate).mockReturnValueOnce(false);
    setup();
    announce();
    fireEvent.click(screen.getByRole('button', { name: '立即更新' }));
    expect(screen.getByRole('status')).toHaveTextContent('暫時無法套用更新');
    expect(screen.getByRole('button', { name: '立即更新' })).toBeEnabled();
  });

  it('is silent until an update is announced', () => {
    setup();
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
    expect(screen.queryByRole('button', { name: '立即更新' })).not.toBeInTheDocument();
  });

  it('shows one action when SW_UPDATE_EVENT fires repeatedly', () => {
    setup();
    announce();
    announce();
    expect(screen.getAllByRole('button', { name: '立即更新' })).toHaveLength(1);
  });
});
