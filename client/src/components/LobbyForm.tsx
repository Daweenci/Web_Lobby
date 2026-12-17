import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { TextField } from '@/components/ui/field';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import type { LobbySettings } from '@/structs';

// Wie auf dem Server, siehe checkLobbySettings
const MAX_NAME_LENGTH = 40;
const MIN_PASSWORD_LENGTH = 4;

type LobbyFormProps = {
  initial: Omit<LobbySettings, 'password'>;
  occupiedSeats?: number; // weniger Plätze gehen nicht
  hasPassword?: boolean; // ein leeres Feld behält dann das bisherige
  submitLabel: string;
  onCancel: () => void;
  onSubmit: (settings: LobbySettings) => void;
};

export function LobbyForm({ initial, occupiedSeats = 0, hasPassword = false, submitLabel, onCancel, onSubmit }: LobbyFormProps) {
  const [name, setName] = useState(initial.name);
  const [maxPlayers, setMaxPlayers] = useState(initial.maxPlayers);
  const [isPrivate, setIsPrivate] = useState(initial.isPrivate);
  const [botsLocked, setBotsLocked] = useState(initial.botsLocked);
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ name?: string; password?: string }>({});

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const settings = { name: name.trim(), maxPlayers, isPrivate, password: isPrivate ? password.trim() : '', botsLocked };
    const keepsPassword = hasPassword && !settings.password;
    const found = {
      name: settings.name ? undefined : 'Please enter a lobby name',
      password: isPrivate && !keepsPassword && settings.password.length < MIN_PASSWORD_LENGTH
        ? `The password needs at least ${MIN_PASSWORD_LENGTH} characters`
        : undefined,
    };
    setErrors(found);
    if (!found.name && !found.password) onSubmit(settings);
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-5">
      <TextField
        label="Name"
        autoFocus
        maxLength={MAX_NAME_LENGTH}
        value={name}
        error={errors.name}
        onChange={(e) => { setName(e.target.value); setErrors({ ...errors, name: undefined }); }}
      />

      <fieldset>
        <legend className="mb-2 text-sm font-medium">Seats</legend>
        <div className="grid grid-cols-3 gap-2">
          {[2, 3, 4].map((seats) => (
            <label
              key={seats}
              title={seats < occupiedSeats ? `${occupiedSeats} seats are taken` : undefined}
              className={cn(
                'relative cursor-pointer rounded-md bg-input py-2 text-center font-semibold transition hover:bg-accent has-focus-visible:ring-2 has-focus-visible:ring-ring',
                maxPlayers === seats && 'bg-primary text-primary-foreground hover:bg-primary',
                seats < occupiedSeats && 'cursor-not-allowed opacity-40 hover:bg-input',
              )}
            >
              <input
                type="radio"
                name="seats"
                className="sr-only"
                disabled={seats < occupiedSeats}
                checked={maxPlayers === seats}
                onChange={() => setMaxPlayers(seats)}
              />
              {seats}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="flex flex-col gap-3">
        <Label className="cursor-pointer">
          <Checkbox checked={isPrivate} onCheckedChange={(checked) => setIsPrivate(checked === true)} />
          Private, only with password
        </Label>
        {isPrivate && (
          <TextField
            type="text"
            autoComplete="off"
            value={password}
            error={errors.password}
            onChange={(e) => { setPassword(e.target.value); setErrors({ ...errors, password: undefined }); }}
            placeholder={hasPassword ? 'New password (empty keeps the old one)' : `At least ${MIN_PASSWORD_LENGTH} characters`}
            aria-label="Password"
            autoFocus={!initial.isPrivate}
          />
        )}
      </div>

      {botsLocked !== undefined && (
        <Label className="cursor-pointer">
          <Checkbox checked={botsLocked} onCheckedChange={(checked) => setBotsLocked(checked === true)} />
          Only I can add and remove bots
        </Label>
      )}

      <div className="flex justify-end gap-2">
        <Button type="button" variant="soft" onClick={onCancel}>Cancel</Button>
        <Button type="submit">{submitLabel}</Button>
      </div>
    </form>
  );
}
