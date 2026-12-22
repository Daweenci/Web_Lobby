import { useEffect } from 'react';
import { Undo2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useT } from '@/i18n';
import { cn } from '@/lib/utils';
import { Card } from './GameCard';
import { usableFigures } from './rules';
import type { GameView, NumberKind } from './types';

type JokerPickerProps = {
  view: GameView;
  value: number; // 0, solange nichts gewählt ist
  onPick: (value: number) => void;
  onCancel: () => void;
};

const NUMBERS: NumberKind[] = ['1', '2', '3', '4', '5', '6'];

// Liegt anstelle der Hand da. Auch nach der Wahl, damit man sich noch umentscheiden kann
export function JokerPicker({ view, value, onPick, onCancel }: JokerPickerProps) {
  const t = useT();
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.ctrlKey || e.metaKey || e.altKey) return;
      if (NUMBERS.includes(e.key as NumberKind)) onPick(Number(e.key));
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onPick]);

  return (
    <div className="game-hand-row">
      <div className="game-hand game-hand-numbers" role="group" aria-label={t('ludo.jokerGroupAria')}>
        {NUMBERS.map((kind, i) => {
          const n = i + 1;
          return (
            <span
              key={kind} style={{ '--tilt': i - 2.5 } as React.CSSProperties}
              className={cn(
                'game-hand-slot', value === n && 'game-hand-slot-selected',
                usableFigures(view, 'joker', n).length === 0 && 'game-hand-slot-useless',
              )}
            >
              <button onClick={() => onPick(n)} aria-label={t('ludo.jokerAs', { n })} aria-pressed={value === n}>
                <Card kind={kind} />
              </button>
            </span>
          );
        })}
      </div>
      <div className="game-hand-side">
        <Button size="sm" variant="secondary" onClick={onCancel}><Undo2 /> {t('common.back')}</Button>
      </div>
    </div>
  );
}
