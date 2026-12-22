import { useState } from 'react';
import { Drum, Eye, Music2, Shapes, Timer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Modal } from '@/components/ui/modal';
import { useT, type TranslationKey } from '@/i18n';
import { cn } from '@/lib/utils';
import type { SensesCategory, SensesConfig } from '@/structs';

// Feste interne Reihenfolge der Kategorien (wie Categories in senses/game.go)
const ALL_CATEGORIES: { id: SensesCategory; labelKey: TranslationKey; hintKey: TranslationKey; icon: typeof Eye }[] = [
  { id: 'colors', labelKey: 'senses.cat.colors', hintKey: 'sensesSettings.cat.colors.hint', icon: Eye },
  { id: 'tones', labelKey: 'senses.cat.tones', hintKey: 'sensesSettings.cat.tones.hint', icon: Music2 },
  { id: 'rhythm', labelKey: 'senses.cat.rhythm', hintKey: 'sensesSettings.cat.rhythm.hint', icon: Drum },
  { id: 'shape', labelKey: 'senses.cat.shape', hintKey: 'sensesSettings.cat.shape.hint', icon: Shapes },
  { id: 'time', labelKey: 'senses.cat.time', hintKey: 'sensesSettings.cat.time.hint', icon: Timer },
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
  const t = useT();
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
    <Modal title={t('sensesSettings.title')} onClose={onClose} className="max-w-md">
      <div className="flex flex-col gap-6">
        <div>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-sm font-semibold">{t('sensesSettings.categories')}</h3>
            <span className="text-xs text-muted-foreground">{t('sensesSettings.fixedOrder')}</span>
          </div>
          <ul className="flex flex-col gap-1.5">
            {ALL_CATEGORIES.map(({ id, labelKey, hintKey, icon: Icon }) => {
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
                      <span className="block text-sm font-semibold">{t(labelKey)}</span>
                      <span className="block text-xs text-muted-foreground">{t(hintKey)}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="flex items-center justify-between gap-4">
          <div className="leading-tight">
            <h3 className="text-sm font-semibold">{t('sensesSettings.roundsPerCat')}</h3>
            <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
              {t('sensesSettings.totalSummary', {
                per: perCategory,
                total: totalRounds,
                unit: totalRounds === 1 ? t('common.roundSingular') : t('common.roundPlural'),
              })}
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
              aria-label={t('sensesSettings.roundsPerCat')}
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
            <Button variant="soft" onClick={onClose}>{t('common.cancel')}</Button>
            <Button onClick={save}>{t('common.save')}</Button>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground">{t('sensesSettings.adminOnly')}</p>
            <Button variant="soft" onClick={onClose}>{t('common.close')}</Button>
          </div>
        )}
      </div>
    </Modal>
  );
}
