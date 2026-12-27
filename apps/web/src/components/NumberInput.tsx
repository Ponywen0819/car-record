import type React from 'react';
import { Field } from '@ponywen0819/ui-kit';

type EnterKeyHint = 'enter' | 'done' | 'go' | 'next' | 'previous' | 'search' | 'send';

export interface NumberInputProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  suffix?: string;
  hint?: string;
  error?: string | null;
  placeholder?: string;
  enterKeyHint?: EnterKeyHint;
  /** Select everything on focus so only the last digits need retyping (odometer). */
  selectOnFocus?: boolean;
  inputMode?: 'decimal' | 'numeric';
  onEnter?: () => void;
  inputRef?: React.Ref<HTMLInputElement>;
  autoFocus?: boolean;
  className?: string;
}

function selectAll(el: HTMLInputElement) {
  try {
    el.setSelectionRange(0, el.value.length);
  } catch {
    el.select();
  }
}

/** Native text input with the decimal keypad (SPEC §5.3: better than type=number on iOS). */
export function NumberInput(props: NumberInputProps) {
  return (
    <Field
      label={props.label}
      hint={props.error ? undefined : props.hint}
      error={props.error ?? undefined}
      suffix={props.suffix}
    >
      {(p) => (
        <input
          {...p}
          ref={props.inputRef}
          className={props.className ? `ui-input ${props.className}` : 'ui-input'}
          type="text"
          inputMode={props.inputMode ?? 'decimal'}
          enterKeyHint={props.enterKeyHint}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          autoFocus={props.autoFocus}
          placeholder={props.placeholder}
          value={props.value}
          onChange={(e) => props.onChange(e.target.value)}
          onFocus={(e) => {
            if (!props.selectOnFocus) return;
            const el = e.currentTarget;
            selectAll(el);
            // iOS resets the selection after focusing; select again on the next tick.
            setTimeout(() => {
              if (document.activeElement === el) selectAll(el);
            }, 0);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing && props.onEnter) {
              e.preventDefault();
              props.onEnter();
            }
          }}
        />
      )}
    </Field>
  );
}

export interface TextInputProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  hint?: string;
  error?: string | null;
  placeholder?: string;
  enterKeyHint?: EnterKeyHint;
  type?: 'text' | 'date';
  list?: string;
  onEnter?: () => void;
  autoCapitalize?: string;
  required?: boolean;
}

export function TextInput(props: TextInputProps) {
  return (
    <Field label={props.label} hint={props.error ? undefined : props.hint} error={props.error ?? undefined}>
      {(p) => (
        <input
          {...p}
          className="ui-input"
          type={props.type ?? 'text'}
          enterKeyHint={props.enterKeyHint}
          placeholder={props.placeholder}
          value={props.value}
          list={props.list}
          autoCapitalize={props.autoCapitalize}
          required={props.required}
          onChange={(e) => props.onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing && props.onEnter) {
              e.preventDefault();
              props.onEnter();
            }
          }}
        />
      )}
    </Field>
  );
}

export function TextArea(props: { label: string; value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <Field label={props.label}>
      {(p) => (
        <textarea
          {...p}
          className="ui-input"
          rows={2}
          placeholder={props.placeholder}
          value={props.value}
          onChange={(e) => props.onChange(e.target.value)}
        />
      )}
    </Field>
  );
}
