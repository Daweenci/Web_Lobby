import type { ReactNode } from 'react';
import { useT } from '@/i18n';
import { cn } from '@/lib/utils';
import { chaosInfo, type ChaosKind } from './chaos';

// Ring-Ausschnitt um 0,0 von Winkel a bis b (Grad), für das Strahlenzeichen der Nuke
function sector(r1: number, r2: number, a: number, b: number) {
  const p = (r: number, deg: number) => `${50 + r * Math.cos((deg * Math.PI) / 180)} ${50 + r * Math.sin((deg * Math.PI) / 180)}`;
  return `M${p(r1, a)}L${p(r2, a)}A${r2} ${r2} 0 0 1 ${p(r2, b)}L${p(r1, b)}A${r1} ${r1} 0 0 0 ${p(r1, a)}Z`;
}

const rays = (count: number, color: string, opacity = 0.18) =>
  Array.from({ length: count }, (_, i) => (
    <path key={i} d="M50 50 44-30h12z" fill={color} opacity={opacity} transform={`rotate(${(i * 360) / count} 50 50)`} />
  ));

const pawn = (x: number, y: number, color: string, scale = 1) => (
  <g transform={`translate(${x} ${y}) scale(${scale})`}>
    <path d="M-13 10c0-6 6-6 8-15h10c2 9 8 9 8 15 0 4-6 7-13 7s-13-3-13-7z" fill={color} stroke="#0008" strokeWidth="2" />
    <circle cy="-12" r="8" fill={color} stroke="#0008" strokeWidth="2" />
    <circle cx="-3" cy="-15" r="2.5" fill="#fff" opacity=".7" />
  </g>
);

const springboard = (x: number, y: number, turn: number, scale = 1) => (
  <g transform={`translate(${x} ${y}) rotate(${turn}) scale(${scale})`}>
    <rect x="-9" y="-9" width="18" height="18" rx="4" fill="#7c8597" stroke="#1b1407" strokeWidth="1.5" />
    <rect x="-7" y="-7" width="14" height="14" rx="3" fill="#ffc933" />
    <path d="M-3-4 1 0-3 4M1-4 5 0 1 4" fill="none" stroke="#3a2705" strokeWidth="2" strokeLinecap="round" />
  </g>
);

// Fallende Springfallen auf der Trap-Rain-Karte: x, y, Drehung, Größe
const RAIN: [number, number, number, number][] = [
  [18, 16, -20, 0.8], [46, 10, 15, 0.75], [78, 20, -10, 0.85], [30, 42, 25, 1], [62, 46, -18, 1.05],
  [87, 50, 30, 0.8], [14, 68, -8, 0.9], [48, 74, 10, 1.3], [81, 82, -25, 1],
];

const ART: Record<ChaosKind, ReactNode> = {
  nuke: (
    <>
      {rays(12, '#fff3b0', 0.25)}
      <circle cx="50" cy="50" r="40" fill="#1d1600" />
      <circle cx="50" cy="50" r="36" fill="#ffd43b" />
      {[-90, 30, 150].map((mid) => <path key={mid} d={sector(10, 31, mid - 30, mid + 30)} fill="#1d1600" />)}
      <circle cx="50" cy="50" r="7" fill="#1d1600" />
      <circle cx="50" cy="50" r="40" fill="none" stroke="#fff" strokeWidth="2" strokeDasharray="4 6" opacity=".6" />
    </>
  ),
  fog: (
    <>
      {/* Nebelbänder über dem Brett, dahinter nur noch schemenhaft eine Figur */}
      <defs>
        <linearGradient id="card-mist" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#e9eff7" stopOpacity="0" /><stop offset=".25" stopColor="#e9eff7" stopOpacity=".95" />
          <stop offset=".75" stopColor="#e9eff7" stopOpacity=".95" /><stop offset="1" stopColor="#e9eff7" stopOpacity="0" />
        </linearGradient>
        <filter id="card-mist-blur" x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="2.2" /></filter>
      </defs>
      <g opacity=".55">{pawn(50, 50, '#3f86f0', 1.6)}</g>
      <g opacity=".35">{pawn(22, 70, '#e8484d', 1)}{pawn(80, 74, '#33a867', 0.9)}</g>
      <g filter="url(#card-mist-blur)" fill="url(#card-mist)">
        <path d="M-4 30q18-8 36-2t36 0 36-2v12q-18 6-36 2t-36 0-36 2z" opacity=".7" />
        <path d="M-6 50q20-7 38-1t38-1 34-2v14q-16 6-34 2t-38 0-38 2z" opacity=".85" />
        <path d="M-4 70q18-6 36 0t36-1 36 1v14q-18 5-36 1t-36 0-36 1z" opacity=".9" />
        <path d="M2 88q16-5 32 0t32-1 32 1v10H2z" opacity=".75" />
      </g>
      <g fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" opacity=".8">
        <path d="M14 42q10-4 22 0" /><path d="M58 60q12-4 24 0" /><path d="M24 80q10-3 20 0" />
      </g>
    </>
  ),
  train: (
    <>
      <g fill="#fff" opacity=".85">
        <circle cx="66" cy="14" r="7" /><circle cx="76" cy="8" r="5" /><circle cx="84" cy="4" r="3.5" />
      </g>
      <rect x="58" y="16" width="12" height="16" rx="2" fill="#2a2a2a" />
      <rect x="20" y="28" width="60" height="54" rx="12" fill="#3b0f08" />
      <rect x="22" y="26" width="56" height="52" rx="11" fill="#e2553a" />
      <rect x="30" y="34" width="40" height="17" rx="5" fill="#bfe9ff" stroke="#3b0f08" strokeWidth="2.5" />
      <path d="M33 37h10l-6 11h-4z" fill="#fff" opacity=".6" />
      <circle cx="50" cy="64" r="8" fill="#ffe27a" stroke="#3b0f08" strokeWidth="2.5" />
      <circle cx="50" cy="64" r="13" fill="#ffe27a" opacity=".3" />
      <circle cx="31" cy="66" r="3" fill="#ffd2c4" /><circle cx="69" cy="66" r="3" fill="#ffd2c4" />
      <path d="M22 80h56l-8 12H30z" fill="#2a2a2a" />
      <path d="M34 82l-3 9M44 82l-1 9M56 82l1 9M66 82l3 9" stroke="#e2553a" strokeWidth="2.5" />
    </>
  ),
  trapRain: (
    <>
      {/* Springfallen prasseln in Mengen herunter, jede mit Fallstreifen */}
      {RAIN.map(([x, y, turn, size]) => (
        <g key={`${x}-${y}`}>
          <path d={`M${x} ${y - 7 - 11 * size}v${-10 - 8 * size}`} stroke="#b9c4ff" strokeWidth="2.2" strokeLinecap="round" opacity=".6" />
          {springboard(x, y, turn, size)}
        </g>
      ))}
      <g fill="#0b0f33" opacity=".35"><ellipse cx="48" cy="96" rx="14" ry="2.5" /><ellipse cx="80" cy="96" rx="9" ry="2" /></g>
    </>
  ),
  tornado: (
    <>
      {/* Trichter mit Windbändern, Staub am Boden */}
      <defs>
        <linearGradient id="card-twister" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#6fb9ae" /><stop offset=".45" stopColor="#f2fffc" /><stop offset="1" stopColor="#7cc4b9" />
        </linearGradient>
      </defs>
      <ellipse cx="52" cy="95" rx="30" ry="6" fill="#0d3531" opacity=".45" />
      {/* Öffnung oben, damit der Trichter hinten zu ist */}
      <ellipse cx="50" cy="16" rx="38" ry="5.5" fill="#2f7d72" stroke="#0d3531" strokeWidth="2.5" />
      <path d="M12 16Q50 26 88 16 78 34 68 48 58 62 56 78 55 90 51 94 47 92 47 80 45 62 33 48 20 32 12 16z" fill="url(#card-twister)" stroke="#0d3531" strokeWidth="2.5" strokeLinejoin="round" />
      <g fill="none" stroke="#3f9488" strokeLinecap="round">
        <path d="M18 24q32 10 64 0" strokeWidth="3" />
        <path d="M27 37q24 8 47 0" strokeWidth="2.6" />
        <path d="M36 50q16 6 30 0" strokeWidth="2.2" />
        <path d="M43 63q10 4 18 0" strokeWidth="1.9" />
        <path d="M47 75q5 3 10 0" strokeWidth="1.6" />
      </g>
      <g fill="none" stroke="#fff" strokeLinecap="round" opacity=".7">
        <path d="M30 29q14 5 30 4" strokeWidth="2" />
        <path d="M40 43q10 3 20 2" strokeWidth="1.8" />
      </g>
      <g fill="#c7f2ea" opacity=".55">
        <ellipse cx="38" cy="92" rx="9" ry="4" /><ellipse cx="66" cy="91" rx="8" ry="4" /><ellipse cx="52" cy="96" rx="12" ry="3.5" />
      </g>
      <g fill="none" stroke="#c7f2ea" strokeWidth="2" strokeLinecap="round" strokeDasharray="5 5">
        <path d="M10 66q6-16 20-20" /><path d="M90 46q-4 18-18 24" />
      </g>
      <g transform="rotate(-35 14 68)">{pawn(14, 70, '#e8484d', 0.62)}</g>
      <g transform="rotate(30 86 44)">{pawn(86, 42, '#3f86f0', 0.56)}</g>
      {springboard(78, 72, 40, 0.75)}
      <g fill="#c7f2ea"><circle cx="24" cy="54" r="2" /><circle cx="76" cy="58" r="1.6" /><circle cx="70" cy="30" r="1.8" /></g>
    </>
  ),
  chest: (
    <>
      {rays(10, '#ffe9a3', 0.3)}
      <defs>
        <linearGradient id="card-wood" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#b06a2c" /><stop offset="1" stopColor="#6a3610" />
        </linearGradient>
        <linearGradient id="card-brass" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff0a0" /><stop offset=".5" stopColor="#f2b830" /><stop offset="1" stopColor="#a86c00" />
        </linearGradient>
        <radialGradient id="card-gold" cx=".5" cy=".3" r=".7">
          <stop offset="0" stopColor="#fff6b8" /><stop offset=".55" stopColor="#ffcf3a" /><stop offset="1" stopColor="#c98400" />
        </radialGradient>
      </defs>
      {/* offener, gewölbter Deckel von innen */}
      <path d="M14 50C14 28 26 17 50 16 74 17 86 28 86 50z" fill="url(#card-wood)" stroke="#2c1606" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M20 48C21 32 30 23 50 22 70 23 79 32 80 48z" fill="#3a1b06" />
      <path d="M14 50C14 28 26 17 50 16 74 17 86 28 86 50" fill="none" stroke="url(#card-brass)" strokeWidth="3.5" />
      <path d="M32 19.5 30 49M68 19.5 70 49" stroke="url(#card-brass)" strokeWidth="3" />
      {/* Goldhaufen quillt über */}
      <path d="M17 53Q22 40 33 41 40 31 51 34 62 29 69 39 80 39 83 53z" fill="url(#card-gold)" stroke="#8a5a00" strokeWidth="1.8" strokeLinejoin="round" />
      <g fill="url(#card-gold)" stroke="#8a5a00" strokeWidth="1.4">
        <ellipse cx="30" cy="45" rx="5.5" ry="3" /><ellipse cx="46" cy="38" rx="5.5" ry="3" /><ellipse cx="62" cy="40" rx="5.5" ry="3" /><ellipse cx="72" cy="47" rx="5" ry="2.8" />
        <ellipse cx="40" cy="47" rx="5" ry="2.8" /><ellipse cx="56" cy="46" rx="5" ry="2.8" />
      </g>
      <path d="M50 26l5 5-5 7-5-7z" fill="#ff4d6d" stroke="#5a0a1c" strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M48 29l2-2 2 2" fill="none" stroke="#ffc2cf" strokeWidth="1.2" />
      {/* Kiste mit Planken, Messingbändern und Schloss */}
      <rect x="15" y="51" width="70" height="36" rx="4" fill="url(#card-wood)" stroke="#2c1606" strokeWidth="2.5" />
      <path d="M17 64h66M17 76h66" stroke="#4a240a" strokeWidth="1.6" />
      <path d="M17 57h66" stroke="#d08a45" strokeWidth="1.2" opacity=".7" />
      <rect x="15" y="51" width="70" height="6" fill="url(#card-brass)" stroke="#2c1606" strokeWidth="2" />
      <rect x="26" y="51" width="7" height="36" fill="url(#card-brass)" stroke="#2c1606" strokeWidth="1.8" />
      <rect x="67" y="51" width="7" height="36" fill="url(#card-brass)" stroke="#2c1606" strokeWidth="1.8" />
      <g fill="#7a4a00"><circle cx="29.5" cy="62" r="1.3" /><circle cx="29.5" cy="72" r="1.3" /><circle cx="29.5" cy="82" r="1.3" /><circle cx="70.5" cy="62" r="1.3" /><circle cx="70.5" cy="72" r="1.3" /><circle cx="70.5" cy="82" r="1.3" /></g>
      <path d="M43 55h14v10q0 6-7 9-7-3-7-9z" fill="url(#card-brass)" stroke="#2c1606" strokeWidth="2" strokeLinejoin="round" />
      <path d="M50 60.5a2.2 2.2 0 1 1 0.01 0l1.4 5h-2.8z" fill="#2c1606" />
      <g fill="#fff">
        <path d="M84 26l1.5 4 4 1.5-4 1.5-1.5 4-1.5-4-4-1.5 4-1.5z" /><path d="M16 30l1 2.6 2.6 1-2.6 1-1 2.6-1-2.6-2.6-1 2.6-1z" />
      </g>
    </>
  ),
  crown: (
    <>
      {rays(14, '#fff2a6', 0.25)}
      <path d="M16 72 12 30l20 18 18-30 18 30 20-18-4 42z" fill="#f5cf4a" stroke="#6b4b00" strokeWidth="3" strokeLinejoin="round" />
      <path d="M16 72h68v10H16z" fill="#e0ad1f" stroke="#6b4b00" strokeWidth="3" />
      <circle cx="12" cy="30" r="5" fill="#fff6c8" stroke="#6b4b00" strokeWidth="2" />
      <circle cx="50" cy="18" r="6" fill="#fff6c8" stroke="#6b4b00" strokeWidth="2" />
      <circle cx="88" cy="30" r="5" fill="#fff6c8" stroke="#6b4b00" strokeWidth="2" />
      <circle cx="33" cy="77" r="3.5" fill="#e0474c" /><circle cx="50" cy="77" r="3.5" fill="#3f86f0" /><circle cx="67" cy="77" r="3.5" fill="#33a867" />
      <path d="M50 44l5 9-5 9-5-9z" fill="#e667b1" stroke="#6b4b00" strokeWidth="2" />
    </>
  ),
  quickdraw: (
    <>
      <g fill="none" stroke="#ffd2b8" strokeWidth="3" strokeLinecap="round" opacity=".7">
        <path d="M4 30h16M2 44h22M6 58h14" />
      </g>
      <g transform="rotate(-14 45 55)">
        <rect x="24" y="26" width="34" height="48" rx="5" fill="#2b1a40" stroke="#e6c67f" strokeWidth="3" />
      </g>
      <g transform="rotate(10 60 50)">
        <rect x="42" y="22" width="34" height="48" rx="5" fill="#f2763a" stroke="#e6c67f" strokeWidth="3" />
        <text x="59" y="55" textAnchor="middle" fontSize="24" fontWeight="900" fill="#fff">6</text>
      </g>
      <path d="M62 6 40 52h16L44 94l34-54H60z" fill="#fff36b" stroke="#43160a" strokeWidth="3" strokeLinejoin="round" />
    </>
  ),
  potato: (
    <>
      {/* runde Bombe mit brennender Lunte */}
      <path d="M58 26q5-13 15-14" fill="none" stroke="#c9a36a" strokeWidth="4" strokeLinecap="round" />
      <path d="M73 4 77-3 79 4 86 2 81 7 87 11 79 11 78 18 74 12 67 14 71 8 65 4z" fill="#ffd43b" stroke="#ff6a00" strokeWidth="1.5" />
      <rect x="47" y="22" width="16" height="12" rx="3" fill="#8a919e" stroke="#05060a" strokeWidth="2" transform="rotate(30 55 28)" />
      <circle cx="48" cy="58" r="29" fill="#22252c" stroke="#000" strokeWidth="2.5" />
      <ellipse cx="37" cy="46" rx="8" ry="5" fill="#fff" opacity=".35" transform="rotate(-35 37 46)" />
    </>
  ),
  goldenJoker: (
    <>
      {rays(12, '#fff2a6', 0.3)}
      <path d="M22 62C8 42 8 26 16 18c9 2 17 10 20 20C38 24 43 14 50 8c7 6 12 16 14 30 3-10 11-18 20-20 8 8 8 24-6 44z" fill="#c08a00" />
      <path d="M50 8c7 6 12 16 14 30 3-10 11-18 20-20 8 8 8 24-6 44H50z" fill="#ffe27a" />
      <g fill="#fffbe6" stroke="#8a5a00" strokeWidth="2">
        <circle cx="16" cy="16" r="6" /><circle cx="50" cy="6" r="6" /><circle cx="84" cy="16" r="6" />
      </g>
      <rect x="20" y="58" width="60" height="30" rx="8" fill="#5a3a00" stroke="#ffe27a" strokeWidth="3" />
      <text x="50" y="81" textAnchor="middle" fontSize="22" fontWeight="900" fill="#ffe27a">1–12</text>
    </>
  ),
  superShield: (
    <>
      {rays(12, '#bff0ff', 0.28)}
      <circle cx="50" cy="50" r="46" fill="none" stroke="#ffd34d" strokeWidth="3" strokeDasharray="5 5" />
      <path d="M50 6c12 9 25 12 38 12 0 38-9 63-38 78C21 81 12 56 12 18c13 0 26-3 38-12z" fill="#ffd34d" />
      <path d="M50 14c10 7 20 10 31 10-1 31-9 51-31 64-22-13-30-33-31-64 11 0 21-3 31-10z" fill="#2b86c9" />
      <path d="M50 14v74C28 75 20 55 19 24c11 0 21-3 31-10z" fill="#62c0f5" />
      <text x="50" y="64" textAnchor="middle" fontSize="30" fontWeight="900" fill="#fff" stroke="#0b2d4d" strokeWidth="1.5">×3</text>
    </>
  ),
  miniBomb: (
    <>
      <path d="M62 26q6-14 16-14" fill="none" stroke="#3a2a1a" strokeWidth="4" strokeLinecap="round" />
      <path d="M78 4 82-3 84 4 91 2 86 7 92 11 84 11 83 18 79 12 72 14 76 8 70 4z" fill="#ffd43b" stroke="#ff6a00" strokeWidth="1.5" />
      <rect x="52" y="22" width="16" height="12" rx="3" fill="#555" transform="rotate(30 60 28)" />
      <circle cx="46" cy="58" r="32" fill="#222" stroke="#000" strokeWidth="2.5" />
      <ellipse cx="34" cy="46" rx="9" ry="6" fill="#fff" opacity=".35" transform="rotate(-35 34 46)" />
      <g fill="#ff5a5a">{[-2, -1, 0, 1, 2].map((i) => <circle key={i} cx={46 + i * 9} cy="96" r="3.5" opacity={i === 0 ? 1 : 0.6} />)}</g>
    </>
  ),
  swap: (
    <>
      {pawn(28, 60, '#e8484d', 1.3)}
      {pawn(72, 60, '#3f86f0', 1.3)}
      <g fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M28 30q22-24 44 0" /><path d="m64 20 8 10-12 2" />
        <path d="M72 90q-22 18-44 0" /><path d="m36 98-8-8 11-4" />
      </g>
    </>
  ),
  bigStop: null,
};

// size: feste Größe, wenn die Zeichnung in einem anderen SVG steckt
export function ChaosArt({ kind, className, size }: { kind: ChaosKind; className?: string; size?: number }) {
  const t = useT();
  const content = kind === 'bigStop' ? (
    <>
      {rays(16, '#ffd3dc', 0.3)}
      <g stroke="#cfefff" strokeWidth="2" strokeLinecap="round" opacity=".8">
        <path d="M10 14l6 6M16 14l-6 6M84 80l6 6M90 80l-6 6M86 14l4 4M90 14l-4 4" />
      </g>
      <path d="M33 10h34l24 24v32L67 90H33L9 66V34z" fill="#7d1119" />
      <path d="M34 14h32l21 21v30L66 86H34L13 65V35z" fill="#ef5a5c" stroke="#ffe9e4" strokeWidth="3" />
      <text x="50" y="58" textAnchor="middle" fontSize="20" fontWeight="900" fill="#fff" letterSpacing="1">STOP</text>
      <path d="M22 72h56" stroke="#fff" strokeWidth="3" opacity=".5" />
      <text x="50" y="80" textAnchor="middle" fontSize="9" fontWeight="800" fill="#fff">{t('chaos.bigStop.artSub')}</text>
    </>
  ) : ART[kind];
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} className={cn('overflow-visible', className)}>{content}</svg>
  );
}

// Gleicher Aufbau wie die Karten im Spiel (GameCard), damit sie dazupassen
export function ChaosCard({ kind, className }: { kind: ChaosKind; className?: string }) {
  const t = useT();
  const { name, card, text, color, dark, bonus } = chaosInfo(kind, t);
  return (
    <span
      className={cn('game-card', bonus ? 'chaos-card-bonus' : 'chaos-card-event', className)}
      style={{ '--card-color': color, '--card-dark': dark } as React.CSSProperties}
    >
      <span className="game-card-face">
        <span className="game-card-art"><ChaosArt kind={kind} className="size-full" /></span>
        <span className="game-card-name">{name}</span>
        <span className="game-card-text">{card ?? text}</span>
      </span>
      <span className="chaos-card-tag">{bonus ? t('chaos.bonus') : t('chaos.chaos')}</span>
    </span>
  );
}

// Rückseite des Chaos-Stapels: ein Strudel mit Blitz
export const ChaosBack = ({ className, style }: { className?: string; style?: React.CSSProperties }) => (
  <span className={cn('game-card chaos-chaos-back', className)} style={style} aria-hidden>
    <svg viewBox="0 0 70 98" className="size-full">
      <path
        d="M35 49m0-3a3 3 0 1 1-3 3 7 7 0 0 1 7-7 11 11 0 0 1 11 11 15 15 0 0 1-15 15 19 19 0 0 1-19-19 23 23 0 0 1 23-23 27 27 0 0 1 27 27"
        fill="none" stroke="#c9a7ff" strokeWidth="2.6" strokeLinecap="round" opacity=".55"
      />
      <path d="M40 22 26 52h10l-6 24 16-32H36z" fill="#ffe14d" stroke="#3a1060" strokeWidth="2" strokeLinejoin="round" />
      <g fill="#ffe14d" opacity=".8"><circle cx="12" cy="14" r="1.8" /><circle cx="58" cy="20" r="1.4" /><circle cx="56" cy="84" r="1.8" /><circle cx="14" cy="80" r="1.4" /></g>
    </svg>
  </span>
);
