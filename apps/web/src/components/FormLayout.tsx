import type React from 'react';
import { BackButton, Button, HeaderButton, PageHeader, Switch } from '@ponywen0819/ui-kit';
import { useKeyboardInset } from '../hooks/useKeyboardInset';
import { useGoBack } from '../app/useGoBack';
import { FORM_TITLE_ID, type FormChrome } from '../app/formRequest';
import { handleEnterKey } from './enterKey';

export interface FormLayoutProps {
  title: string;
  chrome: FormChrome;
  onCancel: () => void;
  onSave: () => void;
  saving: boolean;
  saveLabel?: string;
  /** Odometer warning: the save button turns into "仍要儲存". */
  warning?: string | null;
  error?: string | null;
  backHref?: string;
  headerEnd?: React.ReactNode;
  children: React.ReactNode;
}

function FormBackButton(props: { defaultHref: string }) {
  const goBack = useGoBack(props.defaultHref);
  return <BackButton label="返回" onClick={goBack} />;
}

/** Header + scrollable fields + save bar pinned above the keyboard (visualViewport). */
export function FormLayout(props: FormLayoutProps) {
  const inset = useKeyboardInset();
  return (
    <div className="form-layout">
      <div data-sheet-drag="">
        <PageHeader
          title={props.chrome === 'sheet' ? <span id={FORM_TITLE_ID}>{props.title}</span> : props.title}
          start={
            props.chrome === 'sheet' ? (
              <HeaderButton onClick={props.onCancel}>取消</HeaderButton>
            ) : props.chrome === 'page' ? (
              <FormBackButton defaultHref={props.backHref ?? '/records'} />
            ) : null
          }
          end={props.headerEnd}
        />
      </div>
      <form
        className="form-body form-scroll"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          props.onSave();
        }}
        onKeyDown={(e) => handleEnterKey(e, props.onSave)}
      >
        {props.children}
        {/* keep content clear of the keyboard-lifted save bar */}
        <div style={{ height: inset }} />
      </form>
      <div
        className={`save-bar${inset ? ' keyboard-open' : ''}`}
        style={inset ? { transform: `translateY(-${inset}px)` } : undefined}
      >
        {props.warning ? (
          <div className="form-warning" role="alert">
            ⚠ {props.warning}
          </div>
        ) : null}
        {props.error ? (
          <div className="form-error" role="alert">
            儲存失敗：{props.error}
          </div>
        ) : null}
        <Button
          variant={props.warning ? 'warning' : 'primary'}
          block
          disabled={props.saving}
          // keep the keyboard from closing before the tap registers
          onMouseDown={(e) => e.preventDefault()}
          onClick={props.onSave}
        >
          {props.saving ? '儲存中…' : props.warning ? '仍要儲存' : (props.saveLabel ?? '儲存')}
        </Button>
      </div>
    </div>
  );
}

/** iOS-style switch as a native checkbox. */
export function SwitchRow(props: { label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <label className="switch-row">
      <span>
        {props.label}
        {props.hint ? <span className="ui-field-hint" style={{ display: 'block' }}>{props.hint}</span> : null}
      </span>
      <Switch checked={props.checked} onChange={props.onChange} label={props.label} />
    </label>
  );
}

/** "Show more fields" button (non-gesture alternative to dragging the sheet up). */
export function MoreFieldsButton(props: { label: string; onClick: () => void }) {
  return (
    <button type="button" className="more-button pressable" onClick={props.onClick}>
      ＋ {props.label}
    </button>
  );
}
