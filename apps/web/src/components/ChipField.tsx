import { ChipSelect, type ChipOption } from '@ponywen0819/ui-kit';

export function ChipField<V extends string>(props: {
  label: string;
  options: readonly ChipOption<V>[];
  selected: readonly V[];
  onToggle: (value: V) => void;
}) {
  return (
    <div className="field">
      <span className="field-label">{props.label}</span>
      <ChipSelect label={props.label} options={props.options} selected={props.selected} onToggle={props.onToggle} />
    </div>
  );
}
