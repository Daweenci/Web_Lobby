import { cn } from '@/lib/utils';

type LevelBarProps = { value: number; onChange: (value: number) => void; label: string; describedBy?: string; names?: readonly string[] };

// Stufe 1 bis 5 als fünf Balken, die bis zum gewählten Wert gefüllt sind. Ein Klick
// auf einen Balken wählt ihn, die Pfeiltasten gehen eine Stufe weiter.
export function LevelBar({ value, onChange, label, describedBy, names }: LevelBarProps) {
  const step = (e: React.KeyboardEvent) => {
    const delta = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
    if (!delta) return;
    e.preventDefault();
    const next = Math.min(5, Math.max(1, value + delta));
    onChange(next);
    (e.currentTarget.parentElement?.children[next - 1] as HTMLElement | undefined)?.focus();
  };
  return (
    <div className="grid grid-cols-5 gap-1" role="radiogroup" aria-label={label} aria-describedby={describedBy}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n} type="button" role="radio" aria-checked={n === value} tabIndex={n === value ? 0 : -1}
          aria-label={names ? `${n}: ${names[n - 1]}` : String(n)}
          onClick={() => onChange(n)} onKeyDown={step}
          className="group/bar cursor-pointer rounded py-2 outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span
            className={cn(
              'block h-2.5 rounded-full transition-colors',
              n <= value ? 'bg-primary group-hover/bar:brightness-110' : 'bg-foreground/12 group-hover/bar:bg-foreground/25',
            )}
          />
        </button>
      ))}
    </div>
  );
}
