import { Bomb, Crosshair, Palette, Type, type LucideIcon } from 'lucide-react';
import { SEAT_COLORS } from '@/game/colors';

// Kleines Bild je Spiel für die Auswahl in der Lobby
export function GameThumb({ game, className }: { game: string; className?: string }) {
  const soon = SOON[game];
  if (soon) return <SoonThumb {...soon} className={className} />;
  switch (game) {
    case 'sense-check':
      return <SenseThumb className={className} />;
    case 'blanked':
      return <BlankedThumb className={className} />;
    case 'bark-boom':
      return <BarkBoomThumb className={className} />;
    default:
      return <LudoThumb className={className} />;
  }
}

// Platzhalter-Bilder für die Spiele, die es noch nicht gibt
const SOON: Record<string, { icon: LucideIcon; from: string; to: string }> = {
  'word-rush': { icon: Type, from: '#7b4dff', to: '#2a1366' },
  'tank-arena': { icon: Crosshair, from: '#5f8f3a', to: '#1f3414' },
  'pixel-draw': { icon: Palette, from: '#ff7a59', to: '#7a1f3d' },
  'mine-duel': { icon: Bomb, from: '#4a5568', to: '#111827' },
};

function SoonThumb({ icon: Icon, from, to, className }: { icon: LucideIcon; from: string; to: string; className?: string }) {
  return (
    <span
      className={`flex items-center justify-center rounded-[14%] border-2 border-[#c9a14a] text-white ${className ?? ''}`}
      style={{ background: `radial-gradient(circle at 50% 35%, ${from}, ${to})` }}
      aria-hidden
    >
      <Icon className="size-1/2" strokeWidth={2.2} />
    </span>
  );
}

// Ein Kreuz aus Feldern, die vier Ecken in den Farben der Plätze, ein paar Figuren und eine Karte
function LudoThumb({ className }: { className?: string }) {
  const track: [number, number][] = [];
  for (let i = 0; i < 9; i++) {
    track.push([14 + i * 9, 41], [14 + i * 9, 59], [41, 14 + i * 9], [59, 14 + i * 9]);
  }
  const corners: [number, number][] = [[23, 23], [77, 23], [77, 77], [23, 77]];
  const pieces: [number, number, number][] = [[32, 41, 0], [59, 23, 1], [68, 59, 2], [41, 77, 3]];
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      <defs>
        <radialGradient id="thumb-bg" cx="50%" cy="40%" r="75%">
          <stop offset="0" stopColor="#34407a" />
          <stop offset="1" stopColor="#151a36" />
        </radialGradient>
      </defs>
      <rect x="1" y="1" width="98" height="98" rx="14" fill="url(#thumb-bg)" stroke="#c9a14a" strokeWidth="2" />
      {corners.map(([x, y], i) => (
        <g key={i} fill={SEAT_COLORS[i].main} opacity=".85">
          <circle cx={x - 5} cy={y - 5} r="3.6" /><circle cx={x + 5} cy={y - 5} r="3.6" />
          <circle cx={x - 5} cy={y + 5} r="3.6" /><circle cx={x + 5} cy={y + 5} r="3.6" />
        </g>
      ))}
      {track.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="3.3" fill="#f2ead8" />)}
      <circle cx="50" cy="50" r="5" fill="#f3c65a" />
      {pieces.map(([x, y, seat]) => (
        <g key={seat} transform={`translate(${x} ${y})`} fill={SEAT_COLORS[seat].main} stroke="rgb(0 0 0 / .5)" strokeWidth=".8">
          <path d="M-4.5 2.5c0-2 2-2 2.5-5h4c.5 3 2.5 3 2.5 5 0 1.5-2 2.2-4.5 2.2s-4.5-.7-4.5-2.2z" />
          <circle cy="-5" r="3" />
        </g>
      ))}
      <g transform="translate(80 74) rotate(14)">
        <rect x="-10" y="-14" width="20" height="28" rx="3" fill="#c0392b" stroke="#f3d27a" strokeWidth="1.6" />
        <text y="5" textAnchor="middle" fontSize="16" fontWeight="900" fill="#fff">6</text>
      </g>
    </svg>
  );
}

// Ein Farbkreis um ein Auge: Sinne prüfen, zuerst die Farben
function SenseThumb({ className }: { className?: string }) {
  const arc = (i: number) => {
    const a0 = (i / 12) * 2 * Math.PI - Math.PI / 2, a1 = ((i + 1) / 12) * 2 * Math.PI - Math.PI / 2 - 0.06;
    const p = (a: number, r: number) => `${50 + r * Math.cos(a)} ${50 + r * Math.sin(a)}`;
    return `M${p(a0, 38)}A38 38 0 0 1 ${p(a1, 38)}L${p(a1, 28)}A28 28 0 0 0 ${p(a0, 28)}Z`;
  };
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      <defs>
        <radialGradient id="sense-bg" cx="50%" cy="40%" r="75%">
          <stop offset="0" stopColor="#38383e" />
          <stop offset="1" stopColor="#141416" />
        </radialGradient>
      </defs>
      <rect x="1" y="1" width="98" height="98" rx="14" fill="url(#sense-bg)" stroke="#c9a14a" strokeWidth="2" />
      {Array.from({ length: 12 }, (_, i) => <path key={i} d={arc(i)} fill={`hsl(${i * 30} 85% 58%)`} />)}
      <path d="M31 50Q50 33 69 50Q50 67 31 50Z" fill="#f4f4f5" />
      <circle cx="50" cy="50" r="7.5" fill="hsl(205 70% 48%)" />
      <circle cx="50" cy="50" r="3.2" fill="#141416" />
      <circle cx="52.5" cy="47.5" r="1.6" fill="#fff" />
    </svg>
  );
}

// Schwarze Fragekarte + weiße Antwortkarte mit 18+-Stempel
function BlankedThumb({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      <defs>
        <radialGradient id="blanked-bg" cx="50%" cy="35%" r="75%">
          <stop offset="0" stopColor="#2c2438" />
          <stop offset="1" stopColor="#100e14" />
        </radialGradient>
      </defs>
      <rect x="1" y="1" width="98" height="98" rx="14" fill="url(#blanked-bg)" stroke="#c9a14a" strokeWidth="2" />
      <g transform="translate(36 52) rotate(-10)">
        <rect x="-22" y="-30" width="44" height="60" rx="6" fill="#0d0d10" stroke="#fff" strokeOpacity=".22" strokeWidth="2" />
        <rect x="-15" y="-20" width="26" height="4" rx="2" fill="#f4f4f5" />
        <rect x="-15" y="-11" width="18" height="4" rx="2" fill="#f4f4f5" opacity=".7" />
        <rect x="-15" y="1" width="30" height="4" rx="2" fill="#f2a93b" />
        <text x="-15" y="22" fontSize="9" fontWeight="900" fill="#f2a93b">18+</text>
      </g>
      <g transform="translate(65 53) rotate(11)">
        <rect x="-22" y="-30" width="44" height="60" rx="6" fill="#f7f7f8" stroke="#18181b" strokeWidth="2" />
        <rect x="-15" y="-20" width="28" height="4" rx="2" fill="#18181b" />
        <rect x="-15" y="-11" width="21" height="4" rx="2" fill="#18181b" opacity=".7" />
        <rect x="-15" y="-2" width="14" height="4" rx="2" fill="#18181b" opacity=".5" />
      </g>
    </svg>
  );
}

// Bark & Boom: Pfote + funkende Bombe im warmen Card-Ludo-Rahmen
function BarkBoomThumb({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      <defs>
        <radialGradient id="bark-bg" cx="50%" cy="35%" r="75%">
          <stop offset="0" stopColor="#6b281c" />
          <stop offset="1" stopColor="#1e0d0b" />
        </radialGradient>
      </defs>
      <rect x="1" y="1" width="98" height="98" rx="14" fill="url(#bark-bg)" stroke="#c9a14a" strokeWidth="2" />
      <path d="M58 29q5-11 15-11" fill="none" stroke="#e6c67f" strokeWidth="4" strokeLinecap="round" />
      <path d="M74 14l4-5 1 6 6-1-4 5 5 3-6 1-1 6-3-5-6 1 4-5-5-3z" fill="#ffd43b" stroke="#ff5e2b" strokeWidth="1.2" />
      <rect x="47" y="25" width="14" height="10" rx="3" fill="#7d8594" transform="rotate(24 54 30)" />
      <circle cx="48" cy="58" r="26" fill="#1f1e24" stroke="#ff7b47" strokeWidth="2.5" />
      {/* Pfoten-Abdruck auf der Bombe */}
      <g fill="#f3c65a">
        <ellipse cx="48" cy="65" rx="9" ry="7" />
        <circle cx="37" cy="54" r="3.6" />
        <circle cx="44.5" cy="49.5" r="3.8" />
        <circle cx="52.5" cy="49.5" r="3.8" />
        <circle cx="59.5" cy="54" r="3.6" />
      </g>
    </svg>
  );
}
