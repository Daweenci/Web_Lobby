import type { ReactNode } from 'react';
import { useT } from '@/i18n';
import { cn } from '@/lib/utils';
import { cardInfo } from './cards';
import { numberOf, type AbilityKind, type CardKind } from './types';

type CardProps = {
  kind: CardKind;
  value?: number; // gewählte Zahl beim Joker
  className?: string;
  children?: ReactNode; // liegt über der Karte, zum Beispiel die Sperre
};

// Bei Echo in der Ecke die Karte, die wiederholt wird
// Sie flackert neu auf, sobald sich die wiederholte Karte ändert
export const EchoOf = ({ kind }: { kind: CardKind }) => (
  <span key={kind} className="game-card-echo"><Card kind={kind} /></span>
);

// Alle Maße hängen an der Schriftgröße, die Karte wird also über font-size skaliert
export function Card({ kind, value, className, children }: CardProps) {
  const t = useT();
  const { name, text, color, dark } = cardInfo(kind, t);
  const n = numberOf(kind);
  return (
    <span
      className={cn('game-card', kind === 'echo' && 'game-card-astral', className)}
      style={{ '--card-color': color, '--card-dark': dark } as React.CSSProperties}
    >
      <span className="game-card-face">
        <span className="game-card-art">
          {n ? <NumberArt n={n} /> : <AbilityArt kind={kind as AbilityKind} />}
          {value ? <span className="game-card-value">{value}</span> : null}
        </span>
        <span className="game-card-name">{name}</span>
        {text && <span className="game-card-text">{text}</span>}
      </span>
      {children}
    </span>
  );
}

export const CardBack = ({ className }: { className?: string }) => (
  <span className={cn('game-card game-card-back', className)} aria-hidden>
    <svg viewBox="0 0 70 98" className="size-full">
      <path d="M35 18 60 49 35 80 10 49z" fill="none" stroke="currentColor" strokeWidth="2" opacity=".55" />
      <path d="M35 30 50 49 35 68 20 49z" fill="currentColor" opacity=".25" />
      <circle cx="35" cy="49" r="5" fill="currentColor" />
    </svg>
  </span>
);

// Große Zahl, darunter der Weg mit genau so vielen Feldern
function NumberArt({ n }: { n: number }) {
  return (
    <svg viewBox="0 0 100 112" className="size-full">
      {Array.from({ length: 9 }, (_, i) => (
        <path key={i} d="M50 50 44-30 56-30z" fill="#fff" opacity=".07" transform={`rotate(${i * 40} 50 50)`} />
      ))}
      <text x="50" y="76" textAnchor="middle" fontSize="80" fontWeight="900" fill="#000" opacity=".35">{n}</text>
      <text x="50" y="72" textAnchor="middle" fontSize="80" fontWeight="900" fill="#fff">{n}</text>
      {Array.from({ length: n }, (_, i) => {
        const x = 50 + (i - (n - 1) / 2) * 14;
        const y = 95 - Math.sin((Math.PI * (i + 0.5)) / n) * 5;
        return <circle key={i} cx={x} cy={y} r="4.6" fill={i === n - 1 ? '#fff' : 'rgb(255 255 255 / .5)'} />;
      })}
    </svg>
  );
}

const ART: Record<AbilityKind, ReactNode> = {
  stop: (
    <>
      {Array.from({ length: 12 }, (_, i) => (
        <path key={i} d="M50-6 53 12h-6z" fill="#ffd3c9" opacity=".5" transform={`rotate(${i * 30} 50 50)`} />
      ))}
      <path d="M36 16h28l20 20v28L64 84H36L16 64V36z" fill="#7d1119" />
      <path d="M37 19h26l18 18v26L63 81H37L19 63V37z" fill="#ef5a5c" stroke="#ffe9e4" strokeWidth="3" />
      <path
        d="M38 52V37a4 4 0 0 1 8 0v-5a4 4 0 0 1 8 0v4a4 4 0 0 1 8 0v7a4 4 0 0 1 7 1v12c0 9-7 15-15 15-7 0-11-3-14-8l-8-12c-2-4 3-7 6-4z"
        fill="#fff"
      />
    </>
  ),
  shield: (
    <>
      <circle cx="50" cy="50" r="46" fill="#a9e2ff" opacity=".14" />
      <circle cx="50" cy="50" r="36" fill="#a9e2ff" opacity=".16" />
      <path d="M50 8c11 8 23 11 35 11 0 34-8 58-35 73C23 77 15 53 15 19c12 0 24-3 35-11z" fill="#e8f7ff" />
      <path d="M50 16c9 6 18 9 28 9-1 28-8 46-28 58-20-12-27-30-28-58 10 0 19-3 28-9z" fill="#2b86c9" />
      <path d="M50 16v67C30 71 23 53 22 25c10 0 19-3 28-9z" fill="#62c0f5" />
      <path d="m50 33 5 11 12 1-9 8 3 12-11-6-11 6 3-12-9-8 12-1z" fill="#fff" />
    </>
  ),
  trap: (
    <>
      <ellipse cx="52" cy="88" rx="38" ry="7" fill="#000" opacity=".35" />
      <path d="M16 80h70l-5 9H21z" fill="#4b3a72" />
      <path d="M36 80h34L36 71h34L38 61h30L40 52h26" fill="none" stroke="#e8edf7" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      <g transform="rotate(-20 52 44)">
        <rect x="14" y="40" width="76" height="15" rx="5" fill="#a86a00" />
        <rect x="14" y="36" width="76" height="14" rx="5" fill="#ffc933" />
        <path d="M24 36h10l-7 14H17zM48 36h10l-7 14H41zM72 36h10l-7 14H65z" fill="#2b1d05" />
      </g>
      <path d="M60 24C50 6 30 4 17 18" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" />
      <path d="m13 6 1 17 16-3" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  lock: (
    <>
      <g fill="none" stroke="#5c6a80" strokeWidth="6">
        <path d="M-4 22 104 84M-4 84 104 22" strokeDasharray="11 5" strokeLinecap="round" />
      </g>
      <path d="M33 48V34a17 17 0 0 1 34 0v14" fill="none" stroke="#e7edf5" strokeWidth="9" />
      <rect x="22" y="45" width="56" height="44" rx="8" fill="#8a5a12" />
      <rect x="22" y="43" width="56" height="42" rx="8" fill="#f0b63c" />
      <path d="M22 51a8 8 0 0 1 8-8h40a8 8 0 0 1 8 8v4H22z" fill="#ffd777" />
      <circle cx="50" cy="61" r="6.5" fill="#4a2f05" />
      <path d="M47 63h6l3 13H44z" fill="#4a2f05" />
    </>
  ),
  joker: (
    <>
      {['#ff5d6c', '#ffb33e', '#f6ee5a', '#58d68d', '#5aa9ff', '#b07bff'].map((c, i) => (
        <path key={c} d="M50 50 20-40h60z" fill={c} opacity=".35" transform={`rotate(${i * 60} 50 50)`} />
      ))}
      <path d="M22 66C8 46 8 30 16 22c9 2 17 10 20 20C38 28 43 18 50 12c7 6 12 16 14 30 3-10 11-18 20-20 8 8 8 24-6 44z" fill="#b62b86" />
      <path d="M50 12c7 6 12 16 14 30 3-10 11-18 20-20 8 8 8 24-6 44H50z" fill="#ffc83d" />
      <rect x="20" y="62" width="60" height="13" rx="6" fill="#fff" />
      <g fill="#fff3c4" stroke="#8a5a00" strokeWidth="2">
        <circle cx="16" cy="20" r="6" /><circle cx="50" cy="10" r="6" /><circle cx="84" cy="20" r="6" />
      </g>
    </>
  ),
  echo: (
    <>
      {[44, 32, 20].map((r, i) => (
        <circle key={r} cx="50" cy="50" r={r} fill="none" stroke="#bff7f3" strokeWidth={7 - i * 2} opacity={1 - i * 0.3} />
      ))}
      <path d="M58 26A26 26 0 1 1 26 44" fill="none" stroke="#fff" strokeWidth="9" strokeLinecap="round" />
      <path d="M44 14 62 26 46 40" fill="none" stroke="#fff" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  thief: (
    <>
      <circle cx="50" cy="46" r="38" fill="#0b2a20" />
      <path d="M18 44c0-22 14-34 32-34s32 12 32 34c-8-7-20-10-32-10s-24 3-32 10z" fill="#12503b" />
      <path d="M14 44c10-9 22-12 36-12s26 3 36 12c-3 13-13 20-22 18-6-1-9-7-14-7s-8 6-14 7c-9 2-19-5-22-18z" fill="#0a0f0d" />
      <path d="M24 46c6-5 13-5 18 1-6 5-13 5-18-1zM76 46c-6-5-13-5-18 1 6 5 13 5 18-1z" fill="#baffdf" />
      <g transform="rotate(14 72 76)">
        <rect x="60" y="60" width="24" height="33" rx="4" fill="#f4e9cc" stroke="#7b5b1c" strokeWidth="2" />
        <path d="m72 68 6 8-6 8-6-8z" fill="#c0392b" />
      </g>
      <path d="M38 66c4 5 20 5 24 0" fill="none" stroke="#baffdf" strokeWidth="3" strokeLinecap="round" />
    </>
  ),
};

export const AbilityArt = ({ kind }: { kind: AbilityKind }) => (
  <svg viewBox="0 0 100 100" className="size-full overflow-visible">{ART[kind]}</svg>
);
