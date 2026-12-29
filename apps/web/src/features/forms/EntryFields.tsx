import { useVehicleContext } from '../../app/vehicleContext';
import { NumberInput, TextInput } from '../../components/NumberInput';

export function DateField(props: { value: string; error?: string; onChange: (value: string) => void }) {
  const { today } = useVehicleContext();
  const hint = props.value === today ? '今天' : undefined;
  return (
    <TextInput label="日期" type="date" value={props.value} onChange={props.onChange} error={props.error} hint={hint} />
  );
}

export function OdometerField(props: {
  value: string;
  error?: string;
  hint?: string;
  onChange: (value: string) => void;
}) {
  return (
    <NumberInput
      label="里程"
      suffix="km"
      inputMode="numeric"
      value={props.value}
      onChange={props.onChange}
      selectOnFocus
      enterKeyHint="next"
      error={props.error}
      hint={props.hint}
    />
  );
}

export function SuggestionInput(props: {
  label: string;
  value: string;
  listId: string;
  history: (string | undefined)[];
  onChange: (value: string) => void;
}) {
  const suggestions = Array.from(new Set(props.history.filter((s): s is string => !!s))).slice(0, 20);
  return (
    <>
      <TextInput label={props.label} value={props.value} onChange={props.onChange} list={props.listId} enterKeyHint="done" />
      <datalist id={props.listId}>
        {suggestions.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
    </>
  );
}
