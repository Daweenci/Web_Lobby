import { useId, type ComponentProps } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export function FieldError({ id, children }: { id?: string; children?: string }) {
  if (!children) return null;
  return <p id={id} role="alert" className="text-sm break-words text-error">{children}</p>;
}

type TextFieldProps = ComponentProps<typeof Input> & {
  label?: string; // ohne sichtbare Beschriftung stattdessen aria-label setzen
  error?: string;
};

// Eingabefeld mit Beschriftung darüber und Fehlermeldung darunter
export function TextField({ label, error, ...props }: TextFieldProps) {
  const id = useId();
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-2">
      {label && <Label htmlFor={id}>{label}</Label>}
      <Input id={id} aria-invalid={!!error} aria-describedby={error ? `${id}-error` : undefined} {...props} />
      <FieldError id={`${id}-error`}>{error}</FieldError>
    </div>
  );
}
