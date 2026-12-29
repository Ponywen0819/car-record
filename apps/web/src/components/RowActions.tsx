import { Button } from '@ponywen0819/ui-kit';

export interface RowAction {
  label: string;
  onClick: () => void;
  tone?: 'danger';
}

export function RowActions(props: { actions: RowAction[] }) {
  return (
    <div slot="end" className="row-actions">
      {props.actions.map((a) => (
        <Button
          key={a.label}
          variant={a.tone}
          className="row-action"
          onPointerDown={(e) => e.stopPropagation()}
          onContextMenu={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            a.onClick();
          }}
        >
          {a.label}
        </Button>
      ))}
    </div>
  );
}
