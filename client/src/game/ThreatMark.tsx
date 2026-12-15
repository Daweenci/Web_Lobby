import { SEAT_COLORS } from './colors';
import { pointOf } from './geometry';
import type { Threat } from './rules';
import type { GameView } from './types';

// Diese Figur wird gleich geschlagen: Fadenkreuz in der Farbe des Angreifers und ein
// Warnschild darüber. Bei der eigenen Figur blinkt zusätzlich ein roter Ring.
export function ThreatMark({ view, threat }: { view: GameView; threat: Threat }) {
  const { seat, figure, by } = threat;
  const p = pointOf(view, seat, figure, view.seats[seat].figures[figure].pos);
  return (
    <g transform={`translate(${p.x} ${p.y})`} className="pointer-events-none" data-threat={`${seat}-${figure}`} aria-hidden>
      {seat === view.you && <circle className="game-threat-alarm" r="84" fill="none" stroke="#ff2b2b" strokeWidth="26" />}
      <g className="game-threat-aim" fill="none" strokeLinecap="round">
        {[{ color: '#fff', width: 17 }, { color: SEAT_COLORS[by].main, width: 9 }].map(({ color, width }) => (
          <path
            key={color} stroke={color} strokeWidth={width}
            d="M-58-24A63 63 0 0 1-24-58M24-58A63 63 0 0 1 58-24M58 24A63 63 0 0 1 24 58M-24 58A63 63 0 0 1-58 24M0-76v22M76 0H54M0 76V54M-76 0h22"
          />
        ))}
      </g>
      <g transform={`translate(0 ${p.y < 150 ? 112 : -104})`}> {/* oben wäre es abgeschnitten */}
        <g className="game-threat-sign">
          <path d="M0-34 36 28h-72z" fill="#ff3434" stroke="#fff" strokeWidth="9" strokeLinejoin="round" />
          <path d="M0-12V8" stroke="#fff" strokeWidth="9" strokeLinecap="round" />
          <circle cy="20" r="5" fill="#fff" />
        </g>
      </g>
    </g>
  );
}
