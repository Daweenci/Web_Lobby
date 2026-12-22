import { useEffect, useRef, useState } from 'react';
import { Lock } from 'lucide-react';
import { t as translate, useT, type TranslationKey } from '@/i18n';
import { cn } from '@/lib/utils';
import type { GamePlayer } from '@/game/types';
import { ColorSlider } from './ColorSlider';
import { LockButton, TimeBar } from './SensesScreen';
import type { Answer, SensesView } from './types';

// Formen: Eine Form erscheint auf einem ruhigen XY-Achsenkreuz (ohne Kästchen) an
// zufälliger Position und in zufälliger Größe. Danach verschiebt man die eigene
// Form im Feld und skaliert sie mit einem Slider (oder Mausrad).

export const BASE_SHAPE_RADIUS = 0.14; // wie BaseShapeRadius in senses/shape.go
export const MIN_SHAPE_SCALE = 0.35;
export const MAX_SHAPE_SCALE = 2.6;

const SHAPE_KEYS: Record<string, TranslationKey> = {
  circle: 'senses.shape.circle',
  square: 'senses.shape.square',
  triangle: 'senses.shape.triangle',
  diamond: 'senses.shape.diamond',
  hexagon: 'senses.shape.hexagon',
  star: 'senses.shape.star',
};

export const shapeName = (shape: string | undefined, tr: (key: TranslationKey) => string = translate) =>
  tr((shape && SHAPE_KEYS[shape]) || 'senses.shape.default');

const toSvg = (v: number) => 50 + v * 50;
const limitFor = (scale: number) => Math.max(0, 1 - BASE_SHAPE_RADIUS * scale);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function polygonPoints(cx: number, cy: number, r: number, sides: number, offsetDeg = -90) {
  const pts: string[] = [];
  for (let i = 0; i < sides; i++) {
    const a = ((offsetDeg + (i * 360) / sides) * Math.PI) / 180;
    pts.push(`${(cx + Math.cos(a) * r).toFixed(2)},${(cy + Math.sin(a) * r).toFixed(2)}`);
  }
  return pts.join(' ');
}

function starPoints(cx: number, cy: number, r: number) {
  const inner = r * 0.46;
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : inner;
    const a = ((-90 + i * 36) * Math.PI) / 180;
    pts.push(`${(cx + Math.cos(a) * rad).toFixed(2)},${(cy + Math.sin(a) * rad).toFixed(2)}`);
  }
  return pts.join(' ');
}

function ShapeGlyph({ shape, x, y, scale, className }: { shape?: string; x: number; y: number; scale: number; className?: string }) {
  const cx = toSvg(x);
  const cy = toSvg(y);
  const r = BASE_SHAPE_RADIUS * scale * 50;
  switch (shape) {
    case 'square': {
      const s = r * Math.SQRT2;
      return <rect x={cx - s / 2} y={cy - s / 2} width={s} height={s} rx={Math.min(1.5, s * 0.08)} className={className} />;
    }
    case 'triangle':
      return <polygon points={polygonPoints(cx, cy, r, 3)} className={className} />;
    case 'diamond':
      return <polygon points={polygonPoints(cx, cy, r, 4)} className={className} />;
    case 'hexagon':
      return <polygon points={polygonPoints(cx, cy, r, 6, -30)} className={className} />;
    case 'star':
      return <polygon points={starPoints(cx, cy, r)} className={className} />;
    default:
      return <circle cx={cx} cy={cy} r={r} className={className} />;
  }
}

// Nur die zwei Achsen (X und Y) durch die Mitte — bewusst keine Kästchen
function Axes() {
  return (
    <g className="senses-axes" aria-hidden="true">
      <line x1={0} y1={50} x2={100} y2={50} />
      <line x1={50} y1={0} x2={50} y2={100} />
    </g>
  );
}

// Mini-Symbol für Tabellenkopf / Rundenpunkte
export function ShapeBadge({ shape, className }: { shape?: string; className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
      <ShapeGlyph shape={shape} x={0} y={0} scale={1.9} className="fill-current" />
    </svg>
  );
}

export function ShapeShow({ view, target }: { view: SensesView; target: Answer }) {
  const t = useT();
  const label = shapeName(target.shape, t);
  return (
    <div className="senses-shape-stage">
      <div className="senses-shape-board" role="img" aria-label={t('senses.shapeAria', { shape: label })}>
        <svg viewBox="0 0 100 100">
          <Axes />
          <ShapeGlyph shape={target.shape} x={target.x ?? 0} y={target.y ?? 0} scale={target.scale ?? 1} className="senses-shape-target-fill senses-shape-appear" />
        </svg>
      </div>
      <div className="senses-shape-foot">
        <TimeBar until={view.until} total={view.showMs} />
        <p className="senses-tuner-hint text-center">{t('senses.shapeShowHint', { shape: label })}</p>
      </div>
    </div>
  );
}

export function ShapeEditor({
  view,
  sendGuess,
}: {
  view: SensesView;
  sendGuess: (answer: Answer, lock: boolean) => void;
}) {
  const t = useT();
  const locked = view.seats[view.you]?.locked ?? false;
  const init = view.guess ?? view.start!;
  const shape = view.shape ?? init.shape;
  const [answer, setAnswer] = useState<Answer>({
    h: 0, s: 0, v: 0, hz: 0,
    shape,
    x: init.x ?? 0,
    y: init.y ?? 0,
    scale: init.scale ?? 1,
  });
  const [dragging, setDragging] = useState(false);
  const svgRef = useRef<SVGSVGElement>(null);
  const grab = useRef<{ dx: number; dy: number } | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const pending = useRef<Answer | null>(null);

  useEffect(() => () => clearTimeout(timer.current), []);

  const commit = (next: Answer) => {
    setAnswer(next);
    pending.current = next;
    if (timer.current !== undefined) return;
    timer.current = window.setTimeout(() => {
      timer.current = undefined;
      if (pending.current) sendGuess(pending.current, false);
      pending.current = null;
    }, 100);
  };

  const lock = () => {
    clearTimeout(timer.current);
    timer.current = undefined;
    pending.current = null;
    sendGuess(answer, true);
  };

  const pointOf = (clientX: number, clientY: number) => {
    const rect = svgRef.current!.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * 2 - 1,
      y: ((clientY - rect.top) / rect.height) * 2 - 1,
    };
  };

  const moveTo = (x: number, y: number, scale = answer.scale ?? 1) => {
    const lim = limitFor(scale);
    commit({ ...answer, shape, x: clamp(x, -lim, lim), y: clamp(y, -lim, lim), scale });
  };

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (locked) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = pointOf(e.clientX, e.clientY);
    const cx = answer.x ?? 0;
    const cy = answer.y ?? 0;
    const dist = Math.hypot(p.x - cx, p.y - cy);
    // Wer direkt auf die Form greift, zieht relativ; ein Klick daneben springt dorthin
    const inside = dist <= BASE_SHAPE_RADIUS * (answer.scale ?? 1) * 1.15;
    grab.current = inside ? { dx: cx - p.x, dy: cy - p.y } : { dx: 0, dy: 0 };
    setDragging(true);
    moveTo(p.x + grab.current.dx, p.y + grab.current.dy);
  };

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging || !grab.current || locked) return;
    const p = pointOf(e.clientX, e.clientY);
    moveTo(p.x + grab.current.dx, p.y + grab.current.dy);
  };

  const onPointerUp = () => {
    setDragging(false);
    grab.current = null;
  };

  const setScale = (next: number) => {
    if (locked) return;
    const scale = clamp(next, MIN_SHAPE_SCALE, MAX_SHAPE_SCALE);
    moveTo(answer.x ?? 0, answer.y ?? 0, scale);
  };

  const onWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (locked) return;
    e.preventDefault();
    const step = e.deltaY < 0 ? 0.05 : -0.05;
    setScale((answer.scale ?? 1) + step);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (locked) return;
    const step = e.shiftKey ? 0.06 : 0.015;
    if (e.key === 'ArrowLeft') { e.preventDefault(); moveTo((answer.x ?? 0) - step, answer.y ?? 0); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); moveTo((answer.x ?? 0) + step, answer.y ?? 0); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); moveTo(answer.x ?? 0, (answer.y ?? 0) - step); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); moveTo(answer.x ?? 0, (answer.y ?? 0) + step); }
  };

  const scale = answer.scale ?? 1;

  return (
    <div className="senses-shape-stage">
      <div
        className={cn('senses-shape-board senses-shape-edit', dragging && 'senses-shape-dragging', locked && 'senses-shape-locked')}
        tabIndex={locked ? -1 : 0}
        onWheel={onWheel}
        onKeyDown={onKeyDown}
        aria-label={t('senses.shapeEditAria', { shape: shapeName(shape, t) })}
      >
        <svg
          ref={svgRef}
          viewBox="0 0 100 100"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          <Axes />
          <ShapeGlyph shape={shape} x={answer.x ?? 0} y={answer.y ?? 0} scale={scale} className="senses-shape-mine-fill" />
          <circle cx={toSvg(answer.x ?? 0)} cy={toSvg(answer.y ?? 0)} r={1.1} className="senses-shape-center-dot" />
        </svg>
        {locked && (
          <div className="senses-shape-overlay-lock">
            <span className="senses-locked"><Lock className="size-5" /> {t('senses.lockedIn')}</span>
          </div>
        )}
      </div>

      <div className="senses-shape-foot">
        <TimeBar until={view.until} total={view.guessMs} urgent={5000} />
        <div className="senses-shape-bar">
          <div className="min-w-0 flex-1">
            <ColorSlider
              label={t('senses.shapeSize', { pct: Math.round(scale * 100) })}
              value={scale - MIN_SHAPE_SCALE}
              max={MAX_SHAPE_SCALE - MIN_SHAPE_SCALE}
              step={0.01}
              disabled={locked}
              thumb="#f4f4f5"
              track="linear-gradient(to right, #34343c, #8a8a96 55%, #dcdce4)"
              onChange={(v) => setScale(MIN_SHAPE_SCALE + v)}
            />
          </div>
          <LockButton locked={locked} lock={lock} />
        </div>
      </div>
    </div>
  );
}

const scoreTone = (pts: number) => (pts >= 75 ? 'good' : pts >= 45 ? 'okay' : 'off');
const posSubScore = (t: Answer, g: Answer) => Math.max(0, Math.round(100 - (Math.hypot((t.x ?? 0) - (g.x ?? 0), (t.y ?? 0) - (g.y ?? 0)) * 100) / 0.7));
const scaleSubScore = (t: Answer, g: Answer) => (!t.scale || !g.scale ? 0 : Math.max(0, Math.round(100 - Math.abs(Math.log2(g.scale / t.scale)) * 100)));

function ShapeCompareCanvas({ target, guess, points, small = false }: { target: Answer; guess?: Answer; points: number; small?: boolean }) {
  const tone = scoreTone(points);
  const tx = toSvg(target.x ?? 0);
  const ty = toSvg(target.y ?? 0);
  const gx = toSvg(guess?.x ?? 0);
  const gy = toSvg(guess?.y ?? 0);
  return (
    <div className={cn('senses-shape-board senses-shape-compare-board', small && 'senses-shape-compare-small')}>
      <svg viewBox="0 0 100 100">
        <Axes />
        {guess && (
          <ShapeGlyph
            shape={target.shape}
            x={guess.x ?? 0}
            y={guess.y ?? 0}
            scale={guess.scale ?? 1}
            className={cn('senses-shape-guess', `senses-shape-${tone}`)}
          />
        )}
        <ShapeGlyph
          shape={target.shape}
          x={target.x ?? 0}
          y={target.y ?? 0}
          scale={target.scale ?? 1}
          className="senses-shape-original"
        />
        {guess && <line x1={tx} y1={ty} x2={gx} y2={gy} className="senses-shape-link" />}
        <circle cx={tx} cy={ty} r={small ? 1.8 : 1.3} className="senses-shape-origin-dot" />
        {guess && <circle cx={gx} cy={gy} r={small ? 1.6 : 1.2} className={cn('senses-shape-guess-dot', `senses-shape-dot-${tone}`)} />}
      </svg>
    </div>
  );
}

export function ShapeReveal({ view, players }: { view: SensesView; players: GamePlayer[] }) {
  const t = useT();
  const round = view.round;
  const target = view.target!;
  const rows = view.seats
    .map((s, seat) => ({ seat, guess: s.guesses?.[round], points: s.points[round] ?? 0 }))
    .sort((a, b) => b.points - a.points);
  const mine = rows.find((r) => r.seat === view.you);
  const others = rows.filter((r) => r.seat !== view.you);

  return (
    <div className={cn('senses-reveal', others.length === 0 && 'senses-reveal-solo')}>
      <div className="senses-compare senses-shape-reveal">
        <div className="senses-shape-reveal-head">
          <span className="senses-chip">{shapeName(target.shape, t)}</span>
          <span className="senses-shape-legend"><i className="senses-legend-orig" /> {t('senses.original')}</span>
          <span className="senses-shape-legend"><i className={cn('senses-legend-mine', mine && `senses-legend-${scoreTone(mine.points)}`)} /> {t('senses.yours')}</span>
        </div>
        <ShapeCompareCanvas target={target} guess={mine?.guess} points={mine?.points ?? 0} />
        {mine && (
          <div className="senses-points senses-rhythm-points">
            <b>{mine.points}</b>
            <span>{t('senses.pointsRank', { rank: rows.indexOf(mine) + 1, total: rows.length })}</span>
            {mine.guess && <span>{t('senses.shapeSplit', { pos: posSubScore(target, mine.guess), size: scaleSubScore(target, mine.guess) })}</span>}
          </div>
        )}
      </div>
      {others.length > 0 && (
        <ol className={cn('senses-others', others.length > 4 && 'senses-others-many')}>
          {others.map((r, i) => (
            <li key={r.seat} className="senses-other" style={{ animationDelay: `${250 + i * 80}ms` }}>
              <ShapeCompareCanvas target={target} guess={r.guess} points={r.points} small />
              <span className="senses-other-name">
                <span className="truncate font-semibold">{players[r.seat]?.name}</span>
                <b>{r.points}</b>
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
