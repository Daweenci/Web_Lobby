import { useState } from 'react';
import { Drum, Eye, Music2, Shapes, Timer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Modal } from '@/components/ui/modal';
import { cn } from '@/lib/utils';
import type { SensesCategory, SensesConfig } from '@/structs';

// Feste interne Reihenfolge der Kategorien (wie Categories in senses/game.go)
const ALL_CATEGORIES: { id: SensesCategory; label: string; hint: string; icon: typeof Eye }[] = [
  { id: 'colors', label: 'Colors', hint: 'Mix a color from memory', icon: Eye },
  { id: 'tones', label: 'Tones', hint: 'Find a tone with the pitch slider', icon: Music2 },
  { id: 'rhythm', label: 'Rhythm', hint: 'Tap back a rhythm of sounds', icon: Drum },
  { id: 'shape', label: 'Shape', hint: 'Place and resize a shape on an X/Y cross', icon: Shapes },
  { id: 'time', label: 'Time', hint: 'Hold the button for the exact duration', icon: Timer },
];

const DEFAULT_CONFIG: SensesConfig = {
  categories: ALL_CATEGORIES.map((c) => c.id),
  perCategory: 2,
};

type SensesSettingsModalProps = {
  config?: SensesConfig;
  canEdit: boolean;
  onClose: () => void;
  onSave: (config: SensesConfig) => void;
};

export function SensesSettingsModal({ config, canEdit, onClose, onSave }: SensesSettingsModalProps) {
  const initial = config && config.categories.length > 0 ? config : DEFAULT_CONFIG;
  const [selected, setSelected] = useState<Set<SensesCategory>>(() => new Set(initial.categories));
  const [perCategory, setPerCategory] = useState(initial.perCategory);

  const ordered = ALL_CATEGORIES.map((c) => c.id).filter((id) => selected.has(id));
  const totalRounds = ordered.length * perCategory;

  const toggle = (id: SensesCategory) => {
    if (!canEdit) return;
    setSelected((prev) => {
      if (prev.has(id) && prev.size <= 1) return prev;
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const save = () => {
    onSave({ categories: ordered, perCategory });
    onClose();
  };

  return (
    <Modal title="Sense Check settings" onClose={onClose} className="max-w-md">
      <div className="flex flex-col gap-6">
        <div>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-sm font-semibold">Categories</h3>
            <span className="text-xs text-muted-foreground">Fixed order</span>
          </div>
          <ul className="flex flex-col gap-1.5">
            {ALL_CATEGORIES.map(({ id, label, hint, icon: Icon }) => {
              const on = selected.has(id);
              const lastOne = on && selected.size === 1;
              return (
                <li key={id}>
                  <button
                    type="button"
                    disabled={!canEdit || lastOne}
                    aria-pressed={on}
                    onClick={() => toggle(id)}
                    className={cn(
                      'flex w-full items-center gap-3 rounded-lg border px-3 py-2 text-left transition-colors',
                      on ? 'border-primary/60 bg-primary/10' : 'border-border/70 bg-card/60 opacity-65',
                      canEdit && !lastOne && 'cursor-pointer hover:bg-accent',
                      (!canEdit || lastOne) && 'cursor-default',
                    )}
                  >
                    <Checkbox checked={on} disabled={!canEdit || lastOne} tabIndex={-1} className="pointer-events-none" />
                    <Icon className={cn('size-4 shrink-0', on ? 'text-primary' : 'text-muted-foreground')} aria-hidden />
                    <span className="min-w-0 flex-1 leading-tight">
                      <span className="block text-sm font-semibold">{label}</span>
                      <span className="block text-xs text-muted-foreground">{hint}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="flex items-center justify-between gap-4">
          <div className="leading-tight">
            <h3 className="text-sm font-semibold">Rounds per category</h3>
            <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
              {perCategory}× · {totalRounds} {totalRounds === 1 ? 'round' : 'rounds'} total
            </p>
          </div>
          <div className="w-40 shrink-0">
            <input
              type="range"
              min={1}
              max={5}
              step={1}
              value={perCategory}
              disabled={!canEdit}
              aria-label="Rounds per category"
              className="volume-range w-full disabled:cursor-default disabled:opacity-70"
              style={{ '--fill': `${((perCategory - 1) / 4) * 100}%` } as React.CSSProperties}
              onChange={(e) => setPerCategory(Number(e.target.value))}
            />
            <div className="mt-1 flex justify-between px-0.5 text-[11px] text-muted-foreground tabular-nums">
              {[1, 2, 3, 4, 5].map((n) => (
                <span key={n} className={cn(n === perCategory && 'font-semibold text-foreground')}>{n}</span>
              ))}
            </div>
          </div>
        </div>

        {canEdit ? (
          <div className="flex justify-end gap-2">
            <Button variant="soft" onClick={onClose}>Cancel</Button>
            <Button onClick={save}>Save</Button>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground">Only the lobby admin can change game settings before the match starts.</p>
            <Button variant="soft" onClick={onClose}>Close</Button>
          </div>
        )}
      </div>
    </Modal>
  );
}
