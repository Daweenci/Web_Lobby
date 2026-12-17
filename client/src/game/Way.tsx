import { useState } from 'react';
import { SEAT_COLORS } from './colors';
import { serverNow } from './gameStore';
import { pointOf } from './geometry';
import { threatsOf } from './rules';
import type { GameView } from './types';

type WayProps = { view: GameView; seat: number; figure: number };

// Der restliche Weg einer laufenden Figur und das Feld, auf dem sie landen wird.
// Was sie hinter sich hat, verschwindet. Braucht für jeden Lauf einen neuen key.
export function Way({ view, seat, figure }: WayProps) {
  const { pos, to, walkAt } = view.seats[seat].figures[figure];
  // Einmal gemessen, sonst verschiebt jeder neue Stand die laufenden Animationen
  const [elapsed] = useState(() => serverNow() - walkAt);
  const points = Array.from({ length: to - pos + 1 }, (_, i) => pointOf(view, seat, figure, pos + i));
  const end = points[points.length - 1];
  const hits = threatsOf(view).some((t) => t.by === seat); // dann steht dort schon das Fadenkreuz

  return (
    <g className="game-way" style={{ color: SEAT_COLORS[seat].main }} data-way={`${seat}-${figure}`} aria-hidden>
      {points.slice(1).map((p, i) => (
        <g key={i} className="game-way-step" data-at={`${p.x} ${p.y}`} style={{ animationDelay: `${(i + 1) * view.stepMs - elapsed}ms` }}>
          <path d={`M${points[i].x} ${points[i].y}L${p.x} ${p.y}`} stroke="#fff" strokeWidth="22" strokeLinecap="round" />
          <path d={`M${points[i].x} ${points[i].y}L${p.x} ${p.y}`} stroke="currentColor" strokeWidth="14" strokeLinecap="round" />
          {i < points.length - 2 && <circle cx={p.x} cy={p.y} r="17" fill="currentColor" stroke="#fff" strokeWidth="5" />}
        </g>
      ))}
      {!hits && <g transform={`translate(${end.x} ${end.y})`} data-at={`${end.x} ${end.y}`}>
        <g className="game-way-end">
          <circle r="48" fill="currentColor" fillOpacity=".85" stroke="#fff" strokeWidth="15" />
          <circle r="48" fill="none" stroke="currentColor" strokeWidth="8" />
          <circle r="20" fill="currentColor" stroke="#fff" strokeWidth="6" />
        </g>
      </g>}
    </g>
  );
}
