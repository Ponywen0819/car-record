import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { OverlayProvider } from '@ponywen0819/ui-kit';
import { SwUpdatePrompt } from './SwUpdatePrompt';
import { SW_UPDATE_EVENT, confirmSwUpdate } from './registerServiceWorker';

// confirmSwUpdate itself is covered by registerServiceWorker.test.ts (fake SW harness);
// here we only verify the prompt wires the button to it. jsdom has no real ServiceWorkerRegistration.
vi.mock('./registerServiceWorker', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./registerServiceWorker')>();
  return { ...actual, confirmSwUpdate: vi.fn(() => true) };
});

function setup() {
  return render(
    <OverlayProvider>
      <SwUpdatePrompt />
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
  it('asks before applying: the update toast waits for the user instead of reloading', () => {
    vi.useFakeTimers();
    setup();
    announce();

    expect(screen.getByRole('status')).toHaveTextContent('發現新版本');
    // Persistent (duration 0): the update waits for the user, not the other way around.
    act(() => vi.advanceTimersByTime(60_000));
    expect(screen.getByRole('status')).toHaveTextContent('發現新版本');
  });

  it('the 更新 button hands control to the waiting worker via confirmSwUpdate', () => {
    setup();
    announce();
    fireEvent.click(screen.getByRole('button', { name: '立即更新' }));
    expect(confirmSwUpdate).toHaveBeenCalledTimes(1);
  });

  it('is silent until an update is announced', () => {
    setup();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '立即更新' })).not.toBeInTheDocument();
  });

  it('does not stack duplicate toasts when SW_UPDATE_EVENT fires repeatedly', () => {
    setup();
    announce();
    announce();
    expect(screen.getAllByRole('button', { name: '立即更新' })).toHaveLength(1);
  });
});