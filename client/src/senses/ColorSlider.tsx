import { useRef, type KeyboardEvent, type PointerEvent } from 'react';

type Props = {
  label: string;
  value: number;
  max: number;
  track: string; // CSS-Hintergrund der Leiste
  thumb: string; // Farbe im Knopf
  onChange: (value: number) => void;
  disabled?: boolean;
  step?: number; // Pfeiltaste, mit Shift das Zehnfache
  onRelease?: () => void;
};

// Eine breite Leiste mit Farbverlauf und rundem Knopf, der die Farbe an seiner Stelle
// zeigt. Mit Maus, Finger und Pfeiltasten (Shift: größere Schritte).
export function ColorSlider({ label, value, max, track, thumb, onChange, disabled = false, step: unit = max / 100, onRelease }: Props) {
  const bar = useRef<HTMLDivElement>(null);

  const fromPointer = (e: PointerEvent) => {
    const box = bar.current!.getBoundingClientRect();
    const share = Math.min(1, Math.max(0, (e.clientX - box.left) / box.width));
    onChange(share * max);
  };

  const onKey = (e: KeyboardEvent) => {
    const step = (e.shiftKey ? 10 : 1) * unit;
    const next = { ArrowLeft: value - step, ArrowDown: value - step, ArrowRight: value + step, ArrowUp: value + step, Home: 0, End: max }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    onChange(Math.min(max, Math.max(0, next)));
  };

  return (
    <div className="senses-slider" data-disabled={disabled || undefined}>
      <span className="senses-slider-label">{label}</span>
      <div
        ref={bar}
        className="senses-slider-bar"
        style={{ background: track }}
        role="slider"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={Math.round(value)}
        aria-disabled={disabled}
        tabIndex={disabled ? -1 : 0}
        onKeyDown={disabled ? undefined : onKey}
        onPointerDown={disabled ? undefined : (e) => { e.currentTarget.setPointerCapture(e.pointerId); fromPointer(e); }}
        onPointerMove={disabled ? undefined : (e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) fromPointer(e); }}
        onPointerUp={onRelease}
        onPointerCancel={onRelease}
      >
        <span className="senses-slider-thumb" style={{ left: `${(value / max) * 100}%`, background: thumb }} />
      </div>
    </div>
  );
}
