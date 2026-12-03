import { describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { OverlayProvider } from '@ponywen0819/ui-kit';
import { useDiscardGuard } from './useDiscardGuard';

function Probe(props: { desktop: boolean; dirty: boolean }) {
  const guard = useDiscardGuard(props.desktop);
  const [result, setResult] = useState('none');
  return (
    <>
      <button type="button" onClick={() => void guard(props.dirty).then((ok) => setResult(String(ok)))}>
        close
      </button>
      <p data-testid="result">{result}</p>
    </>
  );
}

const renderProbe = (desktop: boolean, dirty: boolean) =>
  render(
    <OverlayProvider>
      <Probe desktop={desktop} dirty={dirty} />
    </OverlayProvider>,
  );

describe('useDiscardGuard', () => {
  it('closes straight away when nothing changed', async () => {
    renderProbe(false, false);
    await userEvent.click(screen.getByRole('button', { name: 'close' }));
    await waitFor(() => expect(screen.getByTestId('result')).toHaveTextContent('true'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('phone: asks with an action sheet; 捨棄 closes, 繼續編輯 keeps it open', async () => {
    renderProbe(false, true);
    await userEvent.click(screen.getByRole('button', { name: 'close' }));
    expect(screen.getByRole('dialog', { name: '要捨棄尚未儲存的內容嗎？' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '繼續編輯' }));
    await waitFor(() => expect(screen.getByTestId('result')).toHaveTextContent('false'));

    await userEvent.click(screen.getByRole('button', { name: 'close' }));
    await userEvent.click(screen.getByRole('button', { name: '捨棄' }));
    await waitFor(() => expect(screen.getByTestId('result')).toHaveTextContent('true'));
  });

  it('desktop: asks with a confirm dialog', async () => {
    renderProbe(true, true);
    await userEvent.click(screen.getByRole('button', { name: 'close' }));
    expect(screen.getByRole('alertdialog', { name: '要捨棄尚未儲存的內容嗎？' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '捨棄' }));
    await waitFor(() => expect(screen.getByTestId('result')).toHaveTextContent('true'));
  });
});
