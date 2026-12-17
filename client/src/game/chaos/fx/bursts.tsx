import { type Point } from '@/game/geometry';
import { css } from './util';

// Explosion, Rauch, Tausch

export function Boom({ at, size }: { at: Point; size: number }) {
  const scale = 0.55 + size * 0.35;
  return (
    <g transform={`translate(${at.x} ${at.y}) scale(${scale})`}>
      <circle r="260" className="chaos-shock" />
      <g className="chaos-fireball">
        <circle r="200" fill="#ff5a3d" />
        <circle r="150" cx="-40" cy="-20" fill="#ff8a3d" />
        <circle r="110" cx="30" cy="10" fill="#ffc94d" />
        <circle r="60" cx="-10" cy="-10" fill="#fff6c8" />
      </g>
      {Array.from({ length: 14 }, (_, i) => {
        const a = (i / 14) * Math.PI * 2;
        const d = 260 + ((i * 47) % 120);
        return (
          <path key={i} d="M-14-10 16-4 4 16z" className="chaos-debris-shard" fill={i % 2 ? '#2a2a2a' : '#ff8a3d'}
            style={css({ '--dx': `${Math.cos(a) * d}px`, '--dy': `${Math.sin(a) * d}px` })} />
        );
      })}
      <text className="chaos-boom-text chaos-boom-small" y="30" textAnchor="middle">BOOM!</text>
    </g>
  );
}

export function Poof({ at, color }: { at: Point; color: string }) {
  return (
    <g transform={`translate(${at.x} ${at.y})`}>
      {[0, 1, 2, 3, 4, 5].map((i) => {
        const a = (i / 6) * Math.PI * 2;
        return (
          <circle key={i} r="18" fill={i % 2 ? '#fff' : color} className="chaos-poof"
            style={css({ '--dx': `${Math.cos(a) * 44}px`, '--dy': `${Math.sin(a) * 26 + 8}px` })} />
        );
      })}
    </g>
  );
}

export function Swirl({ a, b }: { a: Point; b: Point }) {
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const nx = -(b.y - a.y) * 0.45;
  const ny = (b.x - a.x) * 0.45;
  return (
    <g className="chaos-swirl">
      <path d={`M${a.x} ${a.y}Q${mid.x + nx} ${mid.y + ny} ${b.x} ${b.y}`} pathLength={1} />
      <path d={`M${b.x} ${b.y}Q${mid.x - nx} ${mid.y - ny} ${a.x} ${a.y}`} pathLength={1} />
    </g>
  );
}
