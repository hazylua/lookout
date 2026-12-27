import { Field, TextInput } from "../self";

type AddressFieldProps = {
  id: string;
  label: string;
  example: string;
  address: string;
  error: string | undefined;
  onAddress: (address: string) => void;
};

export function AddressField({ id, label, example, address, error, onAddress }: AddressFieldProps) {
  return (
    <Field htmlFor={id} label={label} error={error} errorId={`${id}-error`}>
      <TextInput
        id={id}
        content="technical"
        value={address}
        inputMode="url"
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        placeholder={example}
        aria-invalid={error !== undefined || undefined}
        aria-describedby={error && `${id}-error`}
        onChange={(event) => onAddress(event.currentTarget.value)}
      />
    </Field>
  );
}
