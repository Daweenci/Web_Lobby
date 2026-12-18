import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { gameNow, useGame } from './gameStore';
import { pointOf, type Point } from './geometry';
import type { GameView } from './types';

type PieceProps = {
  view: GameView;
  seat: number;
  figure: number;
  color: string;
  selectable: boolean;
  onSelect: () => void;
  onHover: (hovering: boolean) => void;
};

// Laufen richtet sich nach der Uhr des Servers, damit alle dasselbe sehen. Alles
// andere (geschlagen, Sprungbrett, gestoppt) ist ein kurzer Flug zum neuen Platz.
export function Piece({ view, seat, figure, color, selectable, onSelect, onHover }: PieceProps) {
  const ref = useRef<SVGGElement>(null);
  const body = useRef<SVGGElement>(null);
  const shown = useRef<Point | null>(null);
  const seenEvent = useRef(0);
  const { pos, to, walkAt, shieldUntil, shieldMs, stopUntil } = view.seats[seat].figures[figure];

  // Der Stand kommt mehrmals pro Sekunde neu, die Bewegung darf deshalb nur neu
  // beginnen, wenn sich an dieser Figur etwas geändert hat
  const latest = useRef(view);
  useLayoutEffect(() => { latest.current = view; });

  useLayoutEffect(() => {
    let frame = 0;
    const at = (p: number) => pointOf(latest.current, seat, figure, p);
    const show = (p: Point, height: number, turn = 0) => {
      shown.current = p;
      ref.current?.setAttribute('transform', `translate(${p.x} ${p.y})`);
      body.current?.setAttribute('transform', `translate(0 ${-height}) scale(${1 + height / 500}) rotate(${turn} 0 -12)`);
    };
    const mix = (a: Point, b: Point, t: number) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

    const { events } = useGame.getState();
    const launched = events.some((e) =>
      e.id > seenEvent.current && e.type === 'trapped' && e.victim === seat && e.figure === figure);
    seenEvent.current = events.at(-1)?.id ?? 0;

    if (walkAt) {
      const step = () => {
        const steps = Math.min(Math.max((gameNow() - walkAt) / latest.current.stepMs, 0), to - pos);
        const done = Math.floor(steps);
        const part = Math.min((steps - done) / 0.8, 1); // kurz stehen bleiben, dann der nächste Hüpfer
        const eased = part * part * (3 - 2 * part);
        show(mix(at(pos + done), at(Math.min(pos + done + 1, to)), eased), Math.sin(Math.PI * part) * 34);
        if (steps < to - pos) frame = requestAnimationFrame(step);
      };
      step();
    } else {
      const target = at(pos);
      const from = shown.current ?? target;
      const distance = Math.hypot(target.x - from.x, target.y - from.y);
      const begin = performance.now();
      const duration = launched ? 1000 : Math.min(650, 120 + distance);
      const height = launched ? 260 : Math.min(distance * 0.35, 170);
      const fly = () => {
        const t = Math.min((performance.now() - begin) / duration, 1);
        const part = launched ? t : 1 - (1 - t) ** 2;
        show(mix(from, target, part), Math.sin(Math.PI * t) * height, launched ? -720 * t : 0);
        if (t < 1) frame = requestAnimationFrame(fly);
      };
      if (distance < 1) show(target, 0);
      else fly();
    }
    return () => cancelAnimationFrame(frame);
  }, [pos, to, walkAt, seat, figure]);

  // Bei einem Platztausch oder Neuladen nicht quer übers Brett fliegen
  useEffect(() => () => { shown.current = null; }, []);

  return (
    <g
      ref={ref}
      data-piece={`${seat}-${figure}`}
      className={selectable ? 'game-piece game-piece-selectable' : 'game-piece'}
      onClick={selectable ? onSelect : undefined}
      onPointerEnter={selectable ? () => onHover(true) : undefined}
      onPointerLeave={selectable ? () => onHover(false) : undefined}
    >
      {selectable && <circle className="game-pick-ring" r="46" />}
      <ellipse cx="0" cy="24" rx="31" ry="13" fill="#000" opacity=".4" />
      <g ref={body}>
        <g style={{ color }}>
          <path d="M-30 18c0-12 14-12 17-34h26c3 22 17 22 17 34 0 9-13 15-30 15s-30-6-30-15z" fill="currentColor" stroke="rgb(0 0 0 / .55)" strokeWidth="3" />
          <path d="M4 33c15-1 26-7 26-15 0-12-14-12-17-34H2c4 20 10 24 8 36-1 6-3 10-6 13z" fill="#000" opacity=".22" />
          <ellipse cx="0" cy="-15" rx="17" ry="6" fill="currentColor" stroke="rgb(0 0 0 / .45)" strokeWidth="2.5" />
          <circle cx="0" cy="-34" r="20" fill="currentColor" stroke="rgb(0 0 0 / .55)" strokeWidth="3" />
          <path d="M8-52a20 20 0 0 1 0 36c5-12 6-24 0-36z" fill="#000" opacity=".2" />
          <ellipse cx="-7" cy="-41" rx="6" ry="5" fill="#fff" opacity=".7" />
          <path d="M-21 18c3-6 10-10 12-22" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" opacity=".45" />
        </g>
        {/* Ob die Kuppel da ist, sagt nur der Server: solange er shieldUntil schickt, ist die Figur sicher */}
        <ShieldSlot until={shieldUntil} total={shieldMs || view.shieldMs} />
      </g>
      {/* Das Schild steht neben dem Feld und hüpft nicht mit */}
      <StopSlot until={stopUntil} total={view.stoppedMs} />
      {/* Größere Fläche zum Antippen, eine laufende Figur trifft man sonst schlecht */}
      {selectable && <circle r="62" cy="-10" fill="transparent" />}
    </g>
  );
}

const SHIELD_RING = 2 * Math.PI * 58;

const SHIELD_LEAVE = 450; // so lange wächst die Kuppel kurz und schrumpft dann ins Nichts

// Hält die Kuppel noch kurz fest, wenn der Server das Ende meldet, damit sie schön verschwindet
function ShieldSlot({ until, total }: { until: number; total: number }) {
  const [last, setLast] = useState(until);
  if (until > 0 && until !== last) setLast(until);
  useEffect(() => {
    if (until > 0 || !last) return;
    const timer = setTimeout(() => setLast(0), SHIELD_LEAVE);
    return () => clearTimeout(timer);
  }, [until, last]);
  if (!last) return null;
  return <ShieldDome key={last} until={last} total={total} leaving={until === 0} />;
}

// Alle Animationen starten per Script genau einmal. CSS-Animationen würden neu anfangen,
// sobald das Brett die Figuren umsortiert (laufende liegen oben) und die Figur dabei umzieht.
function ShieldDome({ until, total, leaving }: { until: number; total: number; leaving: boolean }) {
  const dome = useRef<SVGGElement>(null);
  const ring = useRef<SVGCircleElement>(null);
  const turn = useRef<SVGGElement>(null);
  // Der Ring ist nur ein Richtwert, verschwinden lässt die Kuppel erst die Nachricht vom Server
  useLayoutEffect(() => {
    const done = Math.max(0, total - (until - gameNow())); // nach einem Neuladen schon ein Stück leer
    const drain = ring.current?.animate(
      [{ strokeDashoffset: 0 }, { strokeDashoffset: SHIELD_RING }],
      { duration: total, easing: 'linear', fill: 'forwards' },
    );
    if (drain) drain.currentTime = done;
    const spin = turn.current?.animate(
      [{ transform: 'rotate(0deg)' }, { transform: 'rotate(360deg)' }],
      { duration: 7000, iterations: Infinity },
    );
    if (spin) spin.currentTime = done; // dreht nach einem Neuladen dort weiter, wo sie wäre
    const pop = done < 300 ? dome.current?.animate(
      [{ opacity: 0, transform: 'scale(0.2)' }, { opacity: 1, transform: 'scale(1)' }],
      { duration: 350, easing: 'cubic-bezier(0.3, 1.7, 0.5, 1)' },
    ) : undefined;
    return () => { drain?.cancel(); spin?.cancel(); pop?.cancel(); };
  }, [until, total]);
  useLayoutEffect(() => {
    if (!leaving) return;
    const gone = dome.current?.animate(
      [
        { opacity: 1, transform: 'scale(1)' },
        { opacity: 1, transform: 'scale(1.22)', offset: 0.35, easing: 'ease-in' },
        { opacity: 0, transform: 'scale(0)' },
      ],
      { duration: SHIELD_LEAVE, easing: 'ease-out', fill: 'forwards' },
    );
    return () => gone?.cancel();
  }, [leaving]);
  return (
    <g transform="translate(0 -10)">
      <g ref={dome} className="game-shield" data-leaving={leaving || undefined}>
        <circle r="56" fill="url(#game-shield-fill)" />
        <g ref={turn} fill="none" stroke="#dff5ff" strokeWidth="2.5" opacity=".6">
          <path d="m0-50 43 25v50L0 50l-43-25v-50z" />
          <path d="m0-28 24 14v28L0 28l-24-14v-28zM0-50v22M43-25 24-14M43 25 24 14M0 50V28M-43 25l19-11M-43-25l19 11" />
        </g>
        <ellipse cx="-18" cy="-28" rx="17" ry="9" fill="#fff" opacity=".5" transform="rotate(-35 -18 -28)" />
        <circle r="58" fill="none" stroke="#0b2740" strokeOpacity=".55" strokeWidth="9" />
        <circle
          ref={ring} className="game-shield-time" r="58" fill="none" stroke="#b5ecff" strokeWidth="8"
          strokeDasharray={SHIELD_RING} transform="rotate(-90)"
        />
      </g>
    </g>
  );
}

const STOP_LEAVE = 300;

// Wie beim Schild: Das Ende sagt der Server, danach klappt das Schild noch kurz weg
function StopSlot({ until, total }: { until: number; total: number }) {
  const [last, setLast] = useState(until);
  if (until > 0 && until !== last) setLast(until);
  useEffect(() => {
    if (until > 0 || !last) return;
    const timer = setTimeout(() => setLast(0), STOP_LEAVE);
    return () => clearTimeout(timer);
  }, [until, last]);
  if (!last) return null;
  return <StopSign key={last} until={last} total={total} leaving={until === 0} />;
}

// "Du wartest hier": ein Stoppschild auf einem Pfosten neben der Figur. Der helle Rand
// läuft ab, solange sie warten muss.
function StopSign({ until, total, leaving }: { until: number; total: number; leaving: boolean }) {
  const sign = useRef<SVGGElement>(null);
  const rim = useRef<SVGPathElement>(null);
  useLayoutEffect(() => {
    const done = Math.max(0, total - (until - gameNow()));
    const drain = rim.current?.animate(
      [{ strokeDashoffset: 0 }, { strokeDashoffset: 1 }],
      { duration: total, easing: 'linear', fill: 'forwards' },
    );
    if (drain) drain.currentTime = done;
    const pop = done < 300 ? sign.current?.animate(
      [{ transform: 'scale(0, 0)' }, { transform: 'scale(1.15, 0.9)', offset: 0.6 }, { transform: 'scale(1, 1)' }],
      { duration: 380, easing: 'ease-out' },
    ) : undefined;
    return () => { drain?.cancel(); pop?.cancel(); };
  }, [until, total]);
  useLayoutEffect(() => {
    if (!leaving) return;
    const gone = sign.current?.animate(
      [{ transform: 'scale(1, 1)', opacity: 1 }, { transform: 'scale(0, 1)', opacity: 0 }],
      { duration: STOP_LEAVE, easing: 'ease-in', fill: 'forwards' },
    );
    return () => gone?.cancel();
  }, [leaving]);
  const octagon = 'M-9-22h18l13 13v18L9 22H-9L-22 9V-9z';
  return (
    <g transform="translate(46 26) scale(1.3)" className="pointer-events-none">
      <g ref={sign} className="game-stop-sign">
        <ellipse cx="0" cy="0" rx="12" ry="5" fill="#000" opacity=".35" />
        <rect x="-3" y="-58" width="6" height="58" rx="2" fill="#c9ccd6" stroke="#3a3f4f" strokeWidth="2" />
        <g transform="translate(0 -72)">
          <path d={octagon} fill="#c3242c" stroke="#5a0c12" strokeWidth="3" transform="scale(1.12)" />
          <path d={octagon} fill="#e8454b" />
          <path ref={rim} d={octagon} fill="none" stroke="#fff" strokeWidth="3.5" pathLength={1} strokeDasharray="1" transform="scale(0.86)" />
          <text y="5" textAnchor="middle" fontSize="13" fontWeight="900" fill="#fff" letterSpacing=".5">STOP</text>
        </g>
      </g>
    </g>
  );
}
