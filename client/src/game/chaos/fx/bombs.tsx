import { fieldOf } from '@/game/geometry';
import type { GameView } from '@/game/types';
import { pointOfField, type Fx } from '../store';
import { gameSeconds, useNow } from './util';

// Bomben: Mini-Bombe und heiße Kartoffel

// Runde Bombe mit Zündschnur, die abbrennt. Die Zahl steht auf der Bombe.
function BombBall({ r, left, total, real, panic }: { r: number; left: number; total: number; real: number; panic?: boolean }) {
  const burn = Math.max(0, Math.min(1, left / total));
  const s = gameSeconds(left, total, real);
  // Schnur als Kurve vom Deckel weg, sie brennt von außen her ab
  const p0 = { x: r * 0.5, y: -r * 1.0 };
  const p1 = { x: r * 0.7, y: -r * 1.7 };
  const p2 = { x: r * 1.3, y: -r * 1.65 };
  const at = (t: number) => ({
    x: (1 - t) ** 2 * p0.x + 2 * (1 - t) * t * p1.x + t * t * p2.x,
    y: (1 - t) ** 2 * p0.y + 2 * (1 - t) * t * p1.y + t * t * p2.y,
  });
  // Teilkurve von 0 bis burn (de Casteljau)
  const q1 = { x: p0.x + (p1.x - p0.x) * burn, y: p0.y + (p1.y - p0.y) * burn };
  const end = at(burn);
  return (
    <g className={panic ? 'chaos-bombball chaos-bombball-panic' : 'chaos-bombball'}>
      <ellipse cy={r * 0.92} rx={r * 0.85} ry={r * 0.28} fill="#000" opacity=".35" />
      {burn > 0.02 && <path d={`M${p0.x} ${p0.y}Q${q1.x} ${q1.y} ${end.x} ${end.y}`} fill="none" stroke="#c9a36a" strokeWidth={r * 0.16} strokeLinecap="round" />}
      <rect x={r * 0.18} y={-r * 1.15} width={r * 0.55} height={r * 0.42} rx={r * 0.08} fill="#8a919e" stroke="#05060a" strokeWidth={r * 0.07} transform={`rotate(30 ${r * 0.45} ${-r * 0.94})`} />
      <circle r={r} fill="url(#chaos-bomb-body)" stroke="#05060a" strokeWidth={r * 0.08} />
      {panic && <circle r={r} className="chaos-bomb-glow" />}
      <ellipse cx={-r * 0.42} cy={-r * 0.45} rx={r * 0.24} ry={r * 0.14} fill="#fff" opacity=".45" transform={`rotate(-35 ${-r * 0.42} ${-r * 0.45})`} />
      {burn > 0.02 && (
        <g transform={`translate(${end.x} ${end.y})`}>
          <g className="chaos-spark">
            <path d={`M0 ${-r * 0.55}L${r * 0.13} ${-r * 0.13}L${r * 0.55} 0L${r * 0.13} ${r * 0.13}L0 ${r * 0.55}L${-r * 0.13} ${r * 0.13}L${-r * 0.55} 0L${-r * 0.13} ${-r * 0.13}z`} fill="#ffe27a" />
            <circle r={r * 0.16} fill="#fff" />
          </g>
        </g>
      )}
      <text key={s} y={r * 0.37} textAnchor="middle" className="chaos-bomb-digit" fontSize={r * 1.05}>{s > 0 ? s : ''}</text>
    </g>
  );
}

export function MiniBomb({ bomb, view }: { bomb: Fx['bombs'][number]; view: GameView }) {
  const now = useNow();
  const p = pointOfField(view, bomb.field);
  const left = Math.max(0, bomb.until - now);
  return (
    <g>
      <Danger view={view} field={bomb.field} />
      <g transform={`translate(${p.x} ${p.y + 4})`}>
        <g className="chaos-bomb-drop">
          <BombBall r={26} left={left} total={bomb.total} real={3000} panic={left < bomb.total * 0.34} />
        </g>
      </g>
    </g>
  );
}

// Hängt rechts an der Figur, so bleibt das Feld frei
export function Potato({ potato }: { potato: NonNullable<Fx['potato']> }) {
  const now = useNow();
  const left = Math.max(0, potato.until - now);
  return (
    <g transform="translate(28 6)">
      <g className="chaos-potato-hop">
        <BombBall r={15} left={left} total={potato.total} real={15_000} panic={left < potato.total * 0.25} />
      </g>
    </g>
  );
}

// Die letzten Sekunden: wo es gleich knallt
export function PotatoZone({ potato, view }: { potato: NonNullable<Fx['potato']>; view: GameView }) {
  const now = useNow(200);
  const pos = view.seats[potato.seat].figures[potato.figure].pos;
  if (potato.until - now > potato.total * 0.25 || pos < 0 || pos >= 40) return null;
  return <Danger view={view} field={fieldOf(view, potato.seat, pos)} />;
}

function Danger({ view, field }: { view: GameView; field: number }) {
  return (
    <g>
      {[-2, -1, 0, 1, 2].map((d) => {
        const p = pointOfField(view, (field + d + 40) % 40);
        return <circle key={d} cx={p.x} cy={p.y} r="46" className="chaos-danger" style={{ animationDelay: `${Math.abs(d) * 60}ms` }} />;
      })}
    </g>
  );
}
