export interface RowAction {
  label: string;
  onClick: () => void;
  tone?: 'danger';
}

/**
 * Desktop stand-in for swipe actions: small buttons at the end of a list row, shown on
 * hover / keyboard focus (global.css). Clicks don't reach the row (tap / long-press).
 */
export function RowActions(props: { actions: RowAction[] }) {
  return (
    <div slot="end" className="row-actions">
      {props.actions.map((a) => (
        <button
          key={a.label}
          type="button"
          className={`row-action${a.tone === 'danger' ? ' danger' : ''}`}
          onPointerDown={(e) => e.stopPropagation()}
          onContextMenu={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            a.onClick();
          }}
        >
          {a.label}
        </button>
      ))}
    </div>
  );
}
