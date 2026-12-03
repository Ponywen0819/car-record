import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { Link, MemoryRouter, Route, useLocation } from 'react-router-dom';
import { useGoBack } from './useGoBack';

function Where() {
  return <p data-testid="where">{useLocation().pathname}</p>;
}

function Back() {
  const back = useGoBack('/records');
  return (
    <button type="button" onClick={back}>
      back
    </button>
  );
}

describe('useGoBack', () => {
  it('goes back when the page was reached by in-app navigation', () => {
    render(
      <MemoryRouter initialEntries={['/stats']}>
        <Link to="/records/fuel/1">open</Link>
        <Route path="/records/:t/:id" component={Back} />
        <Where />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('link', { name: 'open' }));
    fireEvent.click(screen.getByRole('button', { name: 'back' }));
    expect(screen.getByTestId('where')).toHaveTextContent('/stats');
  });

  it('replaces with the default page on a cold start (nothing to go back to)', () => {
    render(
      <MemoryRouter initialEntries={['/records/fuel/1']}>
        <Route path="/records/:t/:id" component={Back} />
        <Where />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'back' }));
    expect(screen.getByTestId('where')).toHaveTextContent('/records');
  });
});
