import type { ReactNode } from 'react';

export function SectionHead(props: { title: ReactNode; onAdd?: () => void; addLabel?: string; children?: ReactNode }) {
  return (
    <div className="ui-section-head">
      <h2>{props.title}</h2>
      {props.onAdd ? (
        <button type="button" onClick={props.onAdd}>
          {props.addLabel ?? '新增'}
        </button>
      ) : null}
      {props.children}
    </div>
  );
}
