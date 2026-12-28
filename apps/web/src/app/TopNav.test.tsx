import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { TopNav, type TopNavProps } from './TopNav';

const vehicles = [
  { id: 'v1', name: '小白' },
  { id: 'v2', name: '小黑' },
];

function Path() {
  return <output>{useLocation().pathname}</output>;
}

function renderNav(p: Partial<TopNavProps> = {}) {
  const props: TopNavProps = {
    vehicles,
    currentId: 'v1',
    onSelectVehicle: vi.fn(),
    onAdd: vi.fn(),
    ev: false,
    ...p,
  };
  render(
    <MemoryRouter initialEntries={['/records/fuel/abc']}>
      <TopNav {...props} />
      <Path />
    </MemoryRouter>,
  );
  return props;
}

describe('<TopNav>', () => {
  it('links every page and marks the active one', () => {
    renderNav();
    const nav = screen.getByRole('navigation', { name: '主要導覽' });
    const links = within(nav).getAllByRole('link');
    expect(links.map((l) => l.textContent)).toEqual(['ponygames', '首頁', '紀錄', '統計', '提醒', '設定']);
    expect(within(nav).getByRole('link', { name: /紀錄/ })).toHaveAttribute('aria-current', 'page');
    expect(within(nav).getByRole('link', { name: /首頁/ })).not.toHaveAttribute('aria-current');
    expect(within(nav).getByRole('link', { name: /統計/ })).toHaveAttribute('href', '/stats');
  });

  it('links back to the portal', () => {
    renderNav();
    expect(screen.getByRole('link', { name: '回到 ponygames' })).toHaveAttribute('href', 'https://home.ponygames.net/');
  });

  it('navigates in-app on click', async () => {
    renderNav();
    await userEvent.click(screen.getByRole('link', { name: /統計/ }));
    expect(screen.getByRole('status')).toHaveTextContent('/stats');
  });

  it('"新增紀錄" opens a menu of record kinds', async () => {
    const p = renderNav();
    const add = screen.getByRole('button', { name: /新增紀錄/ });
    expect(add).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('menu')).toBeNull();

    await userEvent.click(add);
    expect(add).toHaveAttribute('aria-expanded', 'true');
    const items = within(screen.getByRole('menu')).getAllByRole('menuitem');
    expect(items.map((i) => i.textContent)).toEqual([
      expect.stringContaining('加油'),
      expect.stringContaining('保養維修'),
      expect.stringContaining('其他費用'),
    ]);

    await userEvent.click(screen.getByRole('menuitem', { name: /保養維修/ }));
    expect(p.onAdd).toHaveBeenCalledWith('maintenance');
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('says 充電 for an EV', async () => {
    renderNav({ ev: true });
    await userEvent.click(screen.getByRole('button', { name: /新增紀錄/ }));
    expect(screen.getByRole('menuitem', { name: /充電/ })).toBeInTheDocument();
  });

  it('closes the add menu with Escape', async () => {
    renderNav();
    await userEvent.click(screen.getByRole('button', { name: /新增紀錄/ }));
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('switches vehicles with a select when there are several', async () => {
    const p = renderNav();
    const select = screen.getByRole('combobox', { name: '目前車輛' });
    expect(select).toHaveValue('v1');
    await userEvent.selectOptions(select, 'v2');
    expect(p.onSelectVehicle).toHaveBeenCalledWith('v2');
  });

  it('just shows the name when there is one vehicle', () => {
    renderNav({ vehicles: [vehicles[0]!] });
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(screen.getByText('小白')).toBeInTheDocument();
  });

  it('renders the sync status', () => {
    renderNav({ status: <span>✓ 已同步</span> });
    expect(screen.getByText('✓ 已同步')).toBeInTheDocument();
  });

  it('the add menu works from the keyboard and gives focus back', async () => {
    const p = renderNav();
    const add = screen.getByRole('button', { name: /新增紀錄/ });
    add.focus();
    await userEvent.keyboard('{ArrowDown}');
    const items = screen.getAllByRole('menuitem');
    expect(items[0]).toHaveFocus();
    await userEvent.keyboard('{ArrowDown}');
    expect(items[1]).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    expect(add).toHaveFocus();
    await userEvent.keyboard('{ArrowUp}{Enter}');
    expect(p.onAdd).toHaveBeenCalledWith('expense');
    expect(add).toHaveFocus();
  });

  it('closes the add menu when clicking elsewhere', async () => {
    renderNav();
    await userEvent.click(screen.getByRole('button', { name: /新增紀錄/ }));
    await userEvent.click(screen.getByRole('link', { name: /統計/ }));
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('lets modified clicks open a new tab', () => {
    renderNav();
    const link = screen.getByRole('link', { name: /統計/ });
    const ev = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, ctrlKey: true });
    link.dispatchEvent(ev);
    expect(ev.defaultPrevented).toBe(false);
    expect(screen.getByRole('status')).toHaveTextContent('/records/fuel/abc');
  });
});

