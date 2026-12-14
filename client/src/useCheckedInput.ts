import { useEffect, useRef, useState } from 'react';
import { useStore, type FormErrors } from './store';

// Feld, dessen Eingabe erst der Server prüfen kann. Beim Abschicken wird es geleert,
// nach einer Ablehnung steht die Eingabe zum Verbessern wieder da.
export function useCheckedInput(field: keyof FormErrors) {
  const error = useStore((state) => state.formErrors[field]);
  const setFormError = useStore((state) => state.setFormError);
  const [value, setValue] = useState('');
  const submitted = useRef('');

  useEffect(() => {
    if (error) setValue((current) => current || submitted.current);
  }, [error]);

  useEffect(() => () => setFormError(field, ''), [field, setFormError]);

  return {
    value,
    error,
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
      setValue(e.target.value);
      setFormError(field, '');
    },
    submit: (send: (value: string) => void) => {
      const trimmed = value.trim();
      if (!trimmed) return;
      submitted.current = trimmed;
      setFormError(field, '');
      setValue('');
      send(trimmed);
    },
  };
}
