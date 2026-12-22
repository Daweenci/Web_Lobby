import { useState } from 'react';
import { Bomb, Check, Crosshair, Shuffle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { useT, type TranslationKey } from '@/i18n';
import { cn } from '@/lib/utils';
import type { BarkConfig, BarkInsertMode } from '@/structs';

const DEFAULT_CONFIG: BarkConfig = {
  bombs: 3,
  insertMode: 'choose',
};

const INSERT_OPTIONS: { id: BarkInsertMode; labelKey: TranslationKey; hintKey: TranslationKey; icon: typeof Crosshair }[] = [
  { id: 'choose', labelKey: 'barkSettings.modeChoose', hintKey: 'barkSettings.modeChooseHint', icon: Crosshair },
  { id: 'shuffle', labelKey: 'barkSettings.modeShuffle', hintKey: 'barkSettings.modeShuffleHint', icon: Shuffle },
];

type BarkSettingsModalProps = {
  config?: BarkConfig;
  canEdit: boolean;
  onClose: () => void;
  onSave: (config: BarkConfig) => void;
};

export function BarkSettingsModal({ config, canEdit, onClose, onSave }: BarkSettingsModalProps) {
  const t = useT();
  const initial = config && config.bombs >= 1 && config.bombs <= 4 ? config : DEFAULT_CONFIG;
  const [bombs, setBombs] = useState(initial.bombs);
  const [insertMode, setInsertMode] = useState<BarkInsertMode>(initial.insertMode || 'choose');

  const save = () => {
    onSave({ bombs, insertMode });
    onClose();
  };

  return (
    <Modal title={t('barkSettings.title')} onClose={onClose} className="max-w-md">
      <div className="flex flex-col gap-6">
        <div className="flex items-center justify-between gap-4">
          <div className="leading-tight">
            <h3 className="flex items-center gap-1.5 text-sm font-semibold">
              <Bomb className="size-4 text-primary" aria-hidden />
              {t('barkSettings.bombs')}
            </h3>
            <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
              {bombs === 1 ? t('bark.bombsOne') : t('bark.bombsMany', { count: bombs })}
            </p>
          </div>
          <div className="w-40 shrink-0">
            <input
              type="range"
              min={1}
              max={4}
              step={1}
              value={bombs}
              disabled={!canEdit}
              aria-label={t('barkSettings.bombs')}
              className="volume-range w-full disabled:cursor-default disabled:opacity-70"
              style={{ '--fill': `${((bombs - 1) / 3) * 100}%` } as React.CSSProperties}
              onChange={(e) => setBombs(Number(e.target.value))}
            />
            <div className="mt-1 flex justify-between px-0.5 text-[11px] text-muted-foreground tabular-nums">
              {[1, 2, 3, 4].map((n) => (
                <span key={n} className={cn(n === bombs && 'font-semibold text-foreground')}>{n}</span>
              ))}
            </div>
          </div>
        </div>

        <div>
          <h3 className="mb-2 text-sm font-semibold">{t('barkSettings.afterDefuse')}</h3>
          <div className="flex flex-col gap-1.5" role="radiogroup" aria-label={t('barkSettings.afterDefuse')}>
            {INSERT_OPTIONS.map(({ id, labelKey, hintKey, icon: Icon }) => {
              const active = insertMode === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  disabled={!canEdit}
                  onClick={() => canEdit && setInsertMode(id)}
                  className={cn(
                    'flex w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors',
                    active ? 'border-primary/60 bg-primary/10' : 'border-border/70 bg-card/60 opacity-75',
                    canEdit && 'cursor-pointer hover:bg-accent',
                    !canEdit && 'cursor-default',
                  )}
                >
                  <Icon className={cn('size-4 shrink-0', active ? 'text-primary' : 'text-muted-foreground')} aria-hidden />
                  <span className="min-w-0 flex-1 leading-tight">
                    <span className="block text-sm font-semibold">{t(labelKey)}</span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">{t(hintKey)}</span>
                  </span>
                  {active && <Check className="size-4 shrink-0 text-primary" aria-hidden />}
                </button>
              );
            })}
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
