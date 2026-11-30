import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RowActions } from './RowActions';

describe('<RowActions>', () => {
  it('renders a button per action and runs it', async () => {
    const copy = vi.fn();
    const remove = vi.fn();
    render(
      <RowActions
        actions={[
          { label: '複製', onClick: copy },
          { label: '刪除', onClick: remove, tone: 'danger' },
        ]}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: '複製' }));
    expect(copy).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: '刪除' }).className).toContain('danger');
  });

  it("does not trigger the row's own click / long-press", async () => {
    const rowClick = vi.fn();
    const rowPointerDown = vi.fn();
    const action = vi.fn();
    render(
      <div onClick={rowClick} onPointerDown={rowPointerDown}>
        <RowActions actions={[{ label: '刪除', onClick: action }]} />
      </div>,
    );
    const btn = screen.getByRole('button', { name: '刪除' });
    fireEvent.pointerDown(btn);
    await userEvent.click(btn);
    expect(action).toHaveBeenCalledTimes(1);
    expect(rowClick).not.toHaveBeenCalled();
    expect(rowPointerDown).not.toHaveBeenCalled();
  });

  it('sits in the item end slot', () => {
    const { container } = render(<RowActions actions={[{ label: 'x', onClick: () => {} }]} />);
    expect(container.firstElementChild).toHaveAttribute('slot', 'end');
    expect(container.firstElementChild).toHaveClass('row-actions');
  });
});
