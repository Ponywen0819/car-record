import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { NumberInput, TextArea, TextInput } from './NumberInput';

describe('<NumberInput>', () => {
  it('is a text input with the decimal keyboard (not type=number)', () => {
    render(<NumberInput label="里程" value="52340" onChange={() => {}} enterKeyHint="next" />);
    const input = screen.getByLabelText('里程') as HTMLInputElement;
    expect(input.type).toBe('text');
    expect(input).toHaveAttribute('inputmode', 'decimal');
    expect(input).toHaveAttribute('enterkeyhint', 'next');
  });

  it('selects the whole value on focus when selectOnFocus is set', () => {
    render(<NumberInput label="里程" value="52340" onChange={() => {}} selectOnFocus />);
    const input = screen.getByLabelText('里程') as HTMLInputElement;
    fireEvent.focus(input);
    expect(input.selectionStart).toBe(0);
    expect(input.selectionEnd).toBe(5);
  });

  it('reports changes, shows suffix, hint and error', () => {
    const onChange = vi.fn();
    const { rerender } = render(<NumberInput label="油量" value="" onChange={onChange} suffix="L" hint="自動計算" />);
    fireEvent.change(screen.getByLabelText('油量'), { target: { value: '40.5' } });
    expect(onChange).toHaveBeenCalledWith('40.5');
    expect(screen.getByText('L')).toBeInTheDocument();
    expect(screen.getByText('自動計算')).toBeInTheDocument();
    // the error replaces the hint
    rerender(<NumberInput label="油量" value="" onChange={onChange} suffix="L" hint="自動計算" error="請輸入油量" />);
    expect(screen.getByRole('alert')).toHaveTextContent('請輸入油量');
    expect(screen.queryByText('自動計算')).toBeNull();
  });

  it('the unit is announced with the field (kit Field suffix)', () => {
    render(<NumberInput label="油量" value="" onChange={() => {}} suffix="L" />);
    const input = screen.getByLabelText('油量');
    expect(screen.getByText('L')).toHaveClass('ui-field-suffix');
    expect(input).toHaveAccessibleDescription(/L/);
  });

  it('text, date and multi-line inputs use the kit input styles', () => {
    render(
      <>
        <TextInput label="名稱" value="" onChange={() => {}} />
        <TextInput label="日期" type="date" value="2026-12-03" onChange={() => {}} />
        <TextArea label="備註" value="" onChange={() => {}} />
      </>,
    );
    expect(screen.getByLabelText('名稱')).toHaveClass('ui-input');
    expect(screen.getByLabelText('日期')).toHaveClass('ui-input');
    const note = screen.getByLabelText('備註');
    expect(note.tagName).toBe('TEXTAREA');
    expect(note).toHaveClass('ui-input');
  });
});
