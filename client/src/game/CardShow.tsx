import { useEffect, useState } from 'react';
import { cardInfo } from './cards';
import { pointOf, ringFields, ringIndex, type Point } from './geometry';
import { AbilityArt, Card, CardBack, EchoOf } from './GameCard';
import { useGame } from './gameStore';
import { IMPACT, SHOW_TIME } from './timing';
import { isCardKind, numberOf, type AbilityKind, type CardKind, type GameView, type LoggedEvent } from './types';

// Der Auftritt einer Karte, für alle sichtbar: Sie fliegt aus der Hand auf den Platz
// ihres Spielers, deckt sich auf, schickt einen Strahl zum Ziel und vergeht. Das liegt
// über der ganzen Seite, die Ziele sind deshalb Bildschirmkoordinaten.

type Spot = Point & { size: number }; // size: Schriftgröße, also Größe der Karte
type Show = {
  id: number;
  own: boolean;
  from: Spot;
  stage: Spot;
} & (
  | { card: CardKind; as?: CardKind; value?: number; target: Point | null; loot: Spot | null }
  | { card: null; count: number } // ganze Hand weggeworfen
);

const spotOf = (element: Element): Spot => {
  const r = element.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, size: parseFloat(getComputedStyle(element).fontSize) };
};
const find = (selector: string) => {
  const element = document.querySelector(selector);
  return element && spotOf(element);
};

function onScreen(p: Point): Point | null {
  const matrix = document.querySelector<SVGSVGElement>('.game-board')?.getScreenCTM();
  return matrix ? new DOMPoint(p.x, p.y).matrixTransform(matrix) : null;
}

// Wohin der Strahl fliegt. null: Es gibt nichts mehr zu treffen
function targetOf(view: GameView, before: GameView, e: LoggedEvent): Point | null {
  const figure = view.seats[e.victim]?.figures[e.figure];
  switch (e.as ?? e.card) {
    case 'lock':
    case 'thief':
      return find(`[data-plate="${e.victim}"]`);
    case 'trap': {
      const placed = view.traps.find((t) => t.owner === e.seat && !before.traps.some((old) => old.field === t.field));
      return placed ? onScreen(ringFields[ringIndex(view, placed.field)]) : null;
    }
    case 'stop':
      return onScreen(pointOf(view, e.victim, e.figure, e.to));
    case 'shield':
      return figure ? onScreen(pointOf(view, e.victim, e.figure, figure.pos)) : null;
    default:
      // Der Strahl kommt an, wenn die Figur ihren ersten Schritt gemacht hat
      return figure ? onScreen(pointOf(view, e.seat, e.figure, Math.min(figure.pos + 1, figure.to))) : null;
  }
}

function showOf(view: GameView, before: GameView, e: LoggedEvent): Show | null {
  const stage = find(`[data-stage="${e.seat}"]`);
  const plate = find(`[data-plate="${e.seat}"]`);
  if (!stage || !plate) return null;
  const own = e.seat === view.you;
  const small = { ...plate, size: stage.size * 0.25 };

  if (e.type === 'newHand') {
    const from = own ? find('.game-hand') ?? small : small;
    return { id: e.id, own, from, stage, card: null, count: before.seats[e.seat]?.cards ?? 0 };
  }
  if (e.type !== 'played' || !e.card || !isCardKind(e.card)) return null; // Bonuskarten zeigt der Chaos-Stapel selbst
  // Die eigene Karte liegt in diesem Moment noch in der Hand auf der Seite
  const gone = own ? before.hand.find((c) => !view.hand.some((h) => h.id === c.id)) : undefined;
  const from = (gone && find(`[data-card-id="${gone.id}"]`)) ?? small;
  const loot = (e.as ?? e.card) !== 'thief' ? null : own ? find('.game-hand') : small;
  return { id: e.id, own, from, stage, card: e.card, as: e.as, value: e.value, target: targetOf(view, before, e), loot };
}

export function CardShow({ dimOwn }: { dimOwn: boolean }) {
  const [shows, setShows] = useState<Show[]>([]);

  useEffect(() => {
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
    const unsubscribe = useGame.subscribe((state, previous) => {
      if (state.events === previous.events || !state.view || !previous.view) return;
      const { view } = state;
      const before = previous.view;
      const last = previous.events.at(-1)?.id ?? 0;
      const fresh = state.events.filter((e) => e.id > last);

      if (!calm.matches && fresh.some((e) => e.type === 'captured' || e.type === 'trapped')) {
        document.querySelector('.game-board-box')?.animate(
          [0, -7, 6, -4, 3, 0].map((x, i) => ({ transform: `translate(${x}px, ${i % 2 ? x / 2 : -x / 2}px)` })),
          { duration: 320 },
        );
      }

      const added = fresh.flatMap((e) => showOf(view, before, e) ?? []);
      if (!added.length) return;
      setShows((current) => [...current, ...added]);
      const timer = setTimeout(() => {
        timers.delete(timer);
        setShows((current) => current.filter((s) => !added.includes(s)));
      }, SHOW_TIME);
      timers.add(timer);
    });
    return () => {
      unsubscribe();
      timers.forEach(clearTimeout);
    };
  }, []);

  return (
    <div
      className={dimOwn ? 'game-show game-show-dim' : 'game-show'} aria-hidden
      style={{ '--show': `${SHOW_TIME}ms`, '--impact': `${IMPACT}ms` } as React.CSSProperties}
    >
      {shows.map((show) => show.card === null
        ? <ThrownHand key={show.id} {...show} />
        : <CastCard key={show.id} {...show} />)}
    </div>
  );
}

const place = (at: Spot, from: Spot) => ({
  left: at.x, top: at.y, fontSize: at.size,
  '--from-x': `${from.x - at.x}px`, '--from-y': `${from.y - at.y}px`, '--from-scale': from.size / at.size,
}) as React.CSSProperties;

function CastCard({ own, from, stage, card, as, value, target, loot }: Extract<Show, { card: CardKind }>) {
  const { color } = cardInfo(card);
  const effect = as ?? card;
  const stamped = effect === 'lock' || effect === 'thief';
  return (
    <>
      <div
        className={own ? 'game-cast game-cast-own' : 'game-cast'} data-played={card}
        style={{ ...place(stage, from), '--glow': color } as React.CSSProperties}
      >
        <div className="game-cast-turn">
          <Card kind={card} value={effect === 'joker' ? value : undefined}>{as && <EchoOf kind={as} />}</Card>
          <CardBack className="game-cast-back" />
        </div>
      </div>
      {target && <Beam from={stage} to={target} color={color} strong={numberOf(effect) === 0} />}
      {target && stamped && (
        <div className="game-cast-stamp" style={{ left: target.x, top: target.y }}><AbilityArt kind={effect as AbilityKind} /></div>
      )}
      {target && loot && (
        <div className="game-loot" style={place({ ...target, size: 9 }, { ...loot, size: 9 })}><CardBack /></div>
      )}
    </>
  );
}

// Ein Schweif aus Funken auf einem Bogen. Hinten kleiner und schwächer
function Beam({ from, to, color, strong }: { from: Point; to: Point; color: string; strong: boolean }) {
  const bend = { x: (from.x + to.x) / 2 + (to.y - from.y) * 0.18, y: (from.y + to.y) / 2 - (to.x - from.x) * 0.18 };
  const path = `path("M${from.x} ${from.y} Q${bend.x} ${bend.y} ${to.x} ${to.y}")`;
  const count = strong ? 16 : 9;
  const widest = (strong ? 26 : 16) * (window.innerWidth < 700 ? 0.55 : 1);
  return (
    <>
      {Array.from({ length: count }, (_, i) => {
        const size = widest * (1 - i / (count + 3));
        return (
          <i
            key={i} className="game-beam"
            style={{
              width: size, height: size, fontSize: widest * 0.6, offsetPath: path, '--glow': color, '--lag': `${i * 9}ms`,
              background: i < 3 ? '#fff' : color,
            } as React.CSSProperties}
          />
        );
      })}
    </>
  );
}

function ThrownHand({ from, stage, count }: Extract<Show, { card: null }>) {
  return Array.from({ length: Math.min(count, 10) }, (_, i) => {
    const side = i - (count - 1) / 2;
    return (
      <div
        key={i} className="game-thrown" data-played="newHand"
        style={{
          ...place({ ...stage, size: stage.size * 0.6 }, from),
          '--fan-x': `${side * 2.2}em`, '--fan-turn': `${side * 11}deg`, animationDelay: `${i * 35}ms`,
        } as React.CSSProperties}
      >
        <CardBack />
      </div>
    );
  });
}
