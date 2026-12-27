import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { useEffect, useState } from 'react';
import { Link, MemoryRouter, Route } from 'react-router-dom';
import { TabOutlet } from './TabOutlet';

function Counter(props: { name: string; onMount: (name: string) => void }) {
  const [n, setN] = useState(0);
  const { name, onMount } = props;
  useEffect(() => onMount(name), [name, onMount]);
  return (
    <button type="button" onClick={() => setN((x) => x + 1)}>
      {name} {n}
    </button>
  );
}

function setup(initial: string) {
  const onMount = vi.fn();
  render(
    <MemoryRouter initialEntries={[initial]}>
      <nav>
        <Link to="/home">go home</Link>
        <Link to="/records">go records</Link>
        <Link to="/records/fuel/1">go edit</Link>
      </nav>
      <TabOutlet
        tabs={[
          { path: '/home', render: () => <Counter name="home" onMount={onMount} /> },
          { path: '/records', render: () => <Counter name="records" onMount={onMount} /> },
        ]}
      >
        <Route exact path="/records/:table/:id" render={() => <p>edit page</p>} />
      </TabOutlet>
    </MemoryRouter>,
  );
  return { onMount };
}

const slotOf = (el: HTMLElement) => el.closest('.tab-slot') as HTMLElement;

describe('TabOutlet', () => {
  it('only mounts a tab once it is visited', () => {
    const { onMount } = setup('/home');
    expect(screen.getByRole('button', { name: 'home 0' })).toBeVisible();
    expect(screen.queryByRole('button', { name: /records/ })).not.toBeInTheDocument();
    expect(onMount).toHaveBeenCalledTimes(1);
  });

  it('keeps visited tabs mounted (state and scroll survive) and hides the inactive ones', () => {
    const { onMount } = setup('/home');
    fireEvent.click(screen.getByRole('button', { name: 'home 0' }));
    fireEvent.click(screen.getByRole('link', { name: 'go records' }));
    expect(slotOf(screen.getByRole('button', { name: 'records 0', hidden: true }))).not.toHaveAttribute('hidden');
    expect(slotOf(screen.getByRole('button', { name: 'home 1', hidden: true }))).toHaveAttribute('hidden');

    fireEvent.click(screen.getByRole('link', { name: 'go home' }));
    expect(screen.getByRole('button', { name: 'home 1' })).toBeVisible();
    expect(onMount).toHaveBeenCalledTimes(2); // home once, records once
  });

  it('non-tab routes render over the tabs, which stay mounted underneath', () => {
    setup('/records');
    fireEvent.click(screen.getByRole('button', { name: 'records 0' }));
    fireEvent.click(screen.getByRole('link', { name: 'go edit' }));
    expect(screen.getByText('edit page')).toBeInTheDocument();
    expect(slotOf(screen.getByRole('button', { name: 'records 1', hidden: true }))).toHaveAttribute('hidden');
    fireEvent.click(screen.getByRole('link', { name: 'go records' }));
    expect(screen.queryByText('edit page')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'records 1' })).toBeVisible();
  });

  it('redirects unknown paths when redirectUnknownTo is set', () => {
    render(
      <MemoryRouter initialEntries={['/xyz']}>
        <TabOutlet tabs={[{ path: '/home', render: () => <p>home tab</p> }]} redirectUnknownTo="/home">
          <Route exact path="/records/:table/:id" render={() => <p>edit page</p>} />
        </TabOutlet>
      </MemoryRouter>,
    );
    expect(screen.getByText('home tab')).toBeInTheDocument();
  });

  it('renders nothing for unknown paths when redirectUnknownTo is not set', () => {
    const { container } = render(
      <MemoryRouter initialEntries={['/xyz']}>
        <TabOutlet tabs={[{ path: '/home', render: () => <p>home tab</p> }]}>
          <Route exact path="/records/:table/:id" render={() => <p>edit page</p>} />
        </TabOutlet>
      </MemoryRouter>,
    );
    expect(screen.queryByText('home tab')).not.toBeInTheDocument();
    expect(container.querySelector('.tab-slot')).toBeNull();
  });

  it('matches tab routes even with a trailing slash', () => {
    render(
      <MemoryRouter initialEntries={['/records/']}>
        <TabOutlet
          tabs={[
            { path: '/home', render: () => <p>home tab</p> },
            { path: '/records', render: () => <p>records tab</p> },
          ]}
          redirectUnknownTo="/home"
        />
      </MemoryRouter>,
    );
    expect(screen.getByText('records tab')).toBeVisible();
  });

  it('preserves .ui-app-content scrollTop when switching tabs and returning', () => {
    const { container } = render(
      <MemoryRouter initialEntries={['/home']}>
        <nav>
          <Link to="/home">go home</Link>
          <Link to="/records">go records</Link>
        </nav>
        <TabOutlet
          tabs={[
            { path: '/home', render: () => <div className="ui-app-content">home content</div> },
            { path: '/records', render: () => <div className="ui-app-content">records content</div> },
          ]}
        />
      </MemoryRouter>,
    );
    const homeScroll = container.querySelector('.ui-app-content') as HTMLElement;
    homeScroll.scrollTop = 240;
    fireEvent.scroll(homeScroll);

    fireEvent.click(screen.getByRole('link', { name: 'go records' }));
    // Simulate Safari/Chromium resetting scrollTop when display:none hides the slot
    homeScroll.scrollTop = 0;

    fireEvent.click(screen.getByRole('link', { name: 'go home' }));
    expect(homeScroll.scrollTop).toBe(240);
  });
});
