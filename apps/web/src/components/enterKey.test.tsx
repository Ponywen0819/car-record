import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { handleEnterKey } from './enterKey';

function Form(props: { onSave: () => void }) {
  return (
    <form onKeyDown={(e) => handleEnterKey(e, props.onSave)}>
      <input aria-label="a" enterKeyHint="next" />
      <input aria-label="skip" type="checkbox" />
      <input aria-label="b" enterKeyHint="done" />
    </form>
  );
}

describe('handleEnterKey', () => {
  it('moves to the next text field on "next"', () => {
    const onSave = vi.fn();
    render(<Form onSave={onSave} />);
    const a = screen.getByLabelText('a');
    a.focus();
    fireEvent.keyDown(a, { key: 'Enter' });
    expect(document.activeElement).toBe(screen.getByLabelText('b'));
    expect(onSave).not.toHaveBeenCalled();
  });

  it('saves on "done"', () => {
    const onSave = vi.fn();
    render(<Form onSave={onSave} />);
    fireEvent.keyDown(screen.getByLabelText('b'), { key: 'Enter' });
    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it('does not save when Enter is pressed on date or checkbox inputs or already handled events', () => {
    const onSave = vi.fn();
    render(
      <form onKeyDown={(e) => handleEnterKey(e, onSave)}>
        <input aria-label="dt" type="date" />
        <input aria-label="cb" type="checkbox" />
        <input
          aria-label="handled"
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.preventDefault();
          }}
        />
      </form>,
    );
    fireEvent.keyDown(screen.getByLabelText('dt'), { key: 'Enter' });
    fireEvent.keyDown(screen.getByLabelText('cb'), { key: 'Enter' });
    fireEvent.keyDown(screen.getByLabelText('handled'), { key: 'Enter' });
    expect(onSave).not.toHaveBeenCalled();
  });
});
