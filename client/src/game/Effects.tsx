import { useEffect, useState } from 'react';
import { backAngle, fieldOf, pointOf, type Point } from './geometry';
import { SEAT_COLORS } from './colors';
import { AbilityArt } from './GameCard';
import { useGame } from './gameStore';
import { Springboard } from './Springboard';
import { IMPACT } from './timing';
import type { AbilityKind, GameView, LoggedEvent } from './types';

type EffectData = { delay?: number } & (
  | { kind: 'burst' | 'ripple' | 'wave' | 'sparkle'; at: Point; color: string }
  | { kind: 'stamp'; at: Point; card: AbilityKind }
  | { kind: 'spring'; at: Point; angle: number; color: string }
);
type Effect = EffectData & { id: number };

const LIFETIME = 1800;

// Was man zu einem Ereignis auf dem Brett sieht. Den Auftritt der Karte davor macht CardShow
function effectsOf(view: GameView, e: LoggedEvent): EffectData[] {
  const spot = (pos: number) => pointOf(view, e.victim, e.figure, pos);
  const color = SEAT_COLORS[e.seat]?.main ?? '#7c8597'; // ohne Besitzer: Falle aus dem Fallenregen

  switch (e.type) {
    case 'played': {
      const figure = view.seats[e.victim]?.figures[e.figure];
      switch (e.as ?? e.card) {
        case 'stop':
          return [
            { kind: 'stamp', at: spot(e.to), card: 'stop', delay: IMPACT },
            { kind: 'wave', at: spot(e.to), color: '#ff6b6b', delay: IMPACT },
          ];
        case 'shield':
          return figure.walkAt ? [] : [
            { kind: 'wave', at: spot(figure.pos), color: '#7fd6ff', delay: IMPACT },
          ];
        default:
          return [];
      }
    }
    case 'landed':
      return [{ kind: 'ripple', at: spot(e.to), color }];
    case 'captured':
    case 'blown':
      return [
        { kind: 'burst', at: spot(e.from), color: SEAT_COLORS[e.victim].main },
        { kind: 'wave', at: spot(e.from), color: '#fff' },
      ];
    case 'blocked':
      return [
        { kind: 'wave', at: spot(e.from), color: '#7fd6ff' },
        { kind: 'burst', at: spot(e.from), color: '#bfeaff' },
      ];
    case 'trapped':
      return [
        { kind: 'spring', at: spot(e.from), angle: backAngle(view, fieldOf(view, e.victim, e.from)), color },
        { kind: 'burst', at: spot(e.from), color: '#ffc933' },
      ];
    case 'trapBroken':
      // Die Falle schnappt zu und zersplittert am Schild
      return [
        { kind: 'spring', at: spot(e.from), angle: backAngle(view, fieldOf(view, e.victim, e.from)), color },
        { kind: 'wave', at: spot(e.from), color: '#7fd6ff', delay: 250 },
        { kind: 'burst', at: spot(e.from), color: '#ffc933', delay: 250 },
      ];
    case 'goal':
      return [{ kind: 'sparkle', at: spot(e.to), color: '#ffd166' }, { kind: 'wave', at: spot(e.to), color: '#ffd166' }];
    default:
      return [];
  }
}

let nextEffect = 1;

export function Effects() {
  const [effects, setEffects] = useState<Effect[]>([]);

  useEffect(() => {
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const unsubscribe = useGame.subscribe((state, previous) => {
      if (state.events === previous.events || !state.view) return;
      const view = state.view;
      const last = previous.events.at(-1)?.id ?? 0;
      const added = state.events
        .filter((e) => e.id > last)
        .flatMap((e) => effectsOf(view, e))
        .map((e): Effect => ({ ...e, id: nextEffect++ }));
      if (!added.length) return;
      setEffects((current) => [...current, ...added]);
      const timer = setTimeout(() => {
        timers.delete(timer);
        setEffects((current) => current.filter((e) => !added.includes(e)));
      }, LIFETIME);
      timers.add(timer);
    });
    return () => {
      unsubscribe();
      timers.forEach(clearTimeout);
    };
  }, []);

  return (
    <g className="pointer-events-none" aria-hidden>
      {effects.map((e) => <EffectView key={e.id} effect={e} />)}
    </g>
  );
}

function EffectView({ effect: e }: { effect: Effect }) {
  const style = { '--delay': `${e.delay ?? 0}ms` } as React.CSSProperties;

  const place = `translate(${e.at.x} ${e.at.y})`;
  switch (e.kind) {
    case 'stamp':
      return (
        <g transform={place} style={style}>
          <g className="game-stamp">
            <svg x="-80" y="-95" width="160" height="160" viewBox="0 0 100 100" overflow="visible"><AbilityArt kind={e.card} /></svg>
          </g>
        </g>
      );
    case 'spring':
      return <g transform={place}><Springboard angle={e.angle} color={e.color} fired /></g>;
    case 'ripple':
      return <g transform={place}><circle className="game-ripple" r="46" fill="none" stroke={e.color} strokeWidth="7" style={style} /></g>;
    case 'wave':
      return (
        <g transform={place} fill="none" stroke={e.color} style={style}>
          <circle className="game-wave" r="60" strokeWidth="12" />
          <circle className="game-wave game-wave-late" r="60" strokeWidth="5" />
        </g>
      );
    default: {
      const count = e.kind === 'sparkle' ? 16 : 12;
      return (
        <g transform={place} style={style}>
          {Array.from({ length: count }, (_, i) => {
            const angle = (i / count) * 2 * Math.PI + (i % 2) * 0.3;
            const distance = 90 + ((i * 47) % 70);
            return (
              <path
                key={i} className={e.kind === 'sparkle' ? 'game-sparkle' : 'game-shard'}
                d={e.kind === 'sparkle' ? 'M0-16 4-4 16 0 4 4 0 16-4 4-16 0-4-4z' : 'M-9-7 10-3 3 10z'}
                fill={i % 3 === 0 ? '#fff' : e.color}
                style={{ '--dx': `${Math.cos(angle) * distance}px`, '--dy': `${Math.sin(angle) * distance}px` } as React.CSSProperties}
              />
            );
          })}
        </g>
      );
    }
  }
}
