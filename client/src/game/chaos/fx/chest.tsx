import { useState } from 'react';
import { gameDate } from '@/game/gameStore';
import { type Point } from '@/game/geometry';
import type { GameView } from '@/game/types';
import { pointOfField, type Fx } from '../store';
import { css } from './util';

// Truhe

// Die Truhe fällt aufs Feld und versinkt darin, dann wird ein dickes rotes X wie auf einer
// Schatzkarte darübergemalt. Wer genau darauf landet, holt sie heraus: sie springt hoch,
// geht auf und verstreut Münzen.
const GROUND = 12; // bis hier ist die Truhe zu sehen, darunter steckt sie im Feld

// Zwei Pinselstriche für das X: von a nach b, mit trockenen Streifen an den Enden wie bei
// einem fast leeren Pinsel
const X_STROKES: { a: Point; b: Point; delay: number }[] = [
  { a: { x: -24, y: -22 }, b: { x: 24, y: 22 }, delay: 0.15 },
  { a: { x: 24, y: -22 }, b: { x: -24, y: 22 }, delay: 0.5 },
];

function dryStreaks({ a, b }: { a: Point; b: Point }) {
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  const u = { x: (b.x - a.x) / len, y: (b.y - a.y) / len };
  const n = { x: -u.y, y: u.x };
  // Abstand quer zum Strich, Ende (0 = Anfang, 1 = Schluss), Länge der Lücke
  const gaps: [number, number, number][] = [[3.5, 0, 11], [-4.5, 0, 6], [5, 1, 9], [-2, 1, 13], [-5.5, 1, 5]];
  return gaps.map(([k, end, l], i) => {
    const o = end ? b : a;
    const dir = end ? -1 : 1;
    const x1 = o.x + n.x * k - u.x * dir * 3;
    const y1 = o.y + n.y * k - u.y * dir * 3;
    return <path key={i} d={`M${x1} ${y1}l${u.x * dir * (l + 3)} ${u.y * dir * (l + 3)}`} stroke="#000" strokeWidth="1.3" strokeLinecap="round" />;
  });
}

// Schatztruhe aus Holzplanken mit Messingbeschlägen, Unterkante bei y = 48
function ChestBox({ open }: { open: boolean }) {
  return (
    <g>
      <defs>
        <linearGradient id="chaos-chest-wood" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#b8702f" /><stop offset="1" stopColor="#7a4319" />
        </linearGradient>
        <linearGradient id="chaos-chest-lidwood" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#c98240" /><stop offset="1" stopColor="#8f5021" />
        </linearGradient>
        <linearGradient id="chaos-chest-brass" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff0a8" /><stop offset=".45" stopColor="#f2c14a" /><stop offset="1" stopColor="#b07c14" />
        </linearGradient>
        <clipPath id="chaos-chest-lidclip"><path d="M-46-2V-20Q-46-44 0-44T46-20V-2z" /></clipPath>
      </defs>
      {/* Deckel: gewölbt, klappt beim Öffnen nach hinten */}
      <g className="chaos-chest-lid">
        <path d="M-46-2V-20Q-46-44 0-44T46-20V-2z" fill="url(#chaos-chest-lidwood)" />
        <g clipPath="url(#chaos-chest-lidclip)">
          <path d="M-46-22H46M-46-33H46" stroke="#5c3012" strokeWidth="2" opacity=".55" />
          <rect x="-39" y="-50" width="10" height="50" fill="url(#chaos-chest-brass)" stroke="#3a2008" strokeWidth="2" />
          <rect x="29" y="-50" width="10" height="50" fill="url(#chaos-chest-brass)" stroke="#3a2008" strokeWidth="2" />
          <path d="M-40-38Q0-50 40-38" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity=".25" fill="none" />
        </g>
        <path d="M-46-2V-20Q-46-44 0-44T46-20V-2z" fill="none" stroke="#2c1606" strokeWidth="4" strokeLinejoin="round" />
        <rect x="-48" y="-7" width="96" height="8" rx="2" fill="url(#chaos-chest-brass)" stroke="#2c1606" strokeWidth="3" />
      </g>
      {open && <ellipse cx="0" cy="-2" rx="42" ry="8" fill="#ffe27a" />}
      {/* Kasten */}
      <rect x="-46" y="0" width="92" height="48" rx="5" fill="url(#chaos-chest-wood)" stroke="#2c1606" strokeWidth="4" />
      <path d="M-44 16H44M-44 32H44" stroke="#5c3012" strokeWidth="2" opacity=".6" />
      <path d="M-24 8q6-2 12 0M10 24q8-2 14 0M-30 40q6-2 10 0" stroke="#e8a35c" strokeWidth="1.5" fill="none" opacity=".45" strokeLinecap="round" />
      <rect x="-39" y="0" width="10" height="48" fill="url(#chaos-chest-brass)" stroke="#3a2008" strokeWidth="2" />
      <rect x="29" y="0" width="10" height="48" fill="url(#chaos-chest-brass)" stroke="#3a2008" strokeWidth="2" />
      <g fill="#fff3c4" stroke="#6b4508" strokeWidth="1">
        {[-34, 34].flatMap((x) => [6, 24, 42].map((y) => <circle key={`${x}${y}`} cx={x} cy={y} r="2" />))}
      </g>
      {/* Schloss */}
      <path d="M-11 0h22v14q0 9-11 13-11-4-11-13z" fill="url(#chaos-chest-brass)" stroke="#2c1606" strokeWidth="3" strokeLinejoin="round" />
      <circle cx="0" cy="9" r="3.2" fill="#2c1606" />
      <path d="M-1.6 10h3.2l1 7h-5.2z" fill="#2c1606" />
    </g>
  );
}

export function Chest({ chest, view }: { chest: NonNullable<Fx['chest']>; view: GameView }) {
  const p = pointOfField(view, chest.field);
  const open = !!chest.opened;
  const clip = `chaos-ground-${chest.field}`;
  // Wer später dazukommt (oder neu lädt), sieht die Truhe ohne Vergraben einfach liegen
  const [settled] = useState(() => gameDate() > chest.until);
  return (
    <g transform={`translate(${p.x} ${p.y})`} className={settled ? 'chaos-chest-settled' : undefined}>
      <defs>
        <clipPath id={clip}><rect x="-80" y="-400" width="160" height={400 + GROUND} /></clipPath>
        {/* raue Pinselkanten */}
        <filter id="chaos-brush" x="-30%" y="-30%" width="160%" height="160%">
          <feTurbulence type="fractalNoise" baseFrequency="0.12" numOctaves="2" seed="7" />
          <feDisplacementMap in="SourceGraphic" scale="3.5" />
        </filter>
        <mask id="chaos-x-dry" maskUnits="userSpaceOnUse" x="-40" y="-40" width="80" height="80">
          <rect x="-40" y="-40" width="80" height="80" fill="#fff" />
          {X_STROKES.map((st, i) => <g key={i}>{dryStreaks(st)}</g>)}
        </mask>
      </defs>
      {/* die Truhe selbst, unter der Erde abgeschnitten */}
      <g clipPath={`url(#${clip})`}>
        <g className={open ? 'chaos-chest-pop' : 'chaos-chest-dig'}>
          <g transform="translate(0 -6) scale(.55)">
            {open && (
              <g className="chaos-chest-rays">
                {Array.from({ length: 10 }, (_, i) => <path key={i} d="M0 0-14-120h28z" fill="#ffe9a3" opacity=".55" transform={`rotate(${i * 36})`} />)}
              </g>
            )}
            <g transform="translate(0 -14)"><ChestBox open={open} /></g>
          </g>
        </g>
      </g>
      {/* Das X wird mit dem Pinsel draufgemalt, erst ein Strich, dann der zweite */}
      {!open && (
        <g className="chaos-x-mark">
          <g filter="url(#chaos-brush)" mask="url(#chaos-x-dry)">
            {X_STROKES.map(({ a, b, delay }, i) => (
              <path
                key={i} d={`M${a.x} ${a.y}Q${(a.x + b.x) / 2 + (i ? 2 : -2)} ${(a.y + b.y) / 2 + 1} ${b.x} ${b.y}`}
                pathLength={1} className="chaos-x-stroke" style={{ animationDelay: `${delay}s` }}
              />
            ))}
          </g>
        </g>
      )}
      {open && (
        <g>
          {Array.from({ length: 18 }, (_, i) => {
            const a = (i / 18) * Math.PI * 2;
            const d = 110 + ((i * 53) % 80);
            return (
              <circle
                key={i} r="11" className="chaos-coin" fill="#ffd34d" stroke="#8a5a00" strokeWidth="3.5"
                style={css({ '--dx': `${Math.cos(a) * d}px`, '--dy': `${Math.sin(a) * d - 130}px`, animationDelay: `${450 + (i % 6) * 40}ms` })}
              />
            );
          })}
        </g>
      )}
    </g>
  );
}

export function Heat({ scores, view }: { scores: Record<number, number>; view: GameView }) {
  const values = Object.values(scores);
  const top = Math.max(...values);
  const bottom = Math.min(...values);
  return (
    <g>
      {Object.entries(scores).map(([field, score]) => {
        const p = pointOfField(view, Number(field));
        const t = top === bottom ? 1 : (score - bottom) / (top - bottom);
        return (
          <g key={field} transform={`translate(${p.x} ${p.y})`}>
            <circle r="40" fill={`hsl(${t * 120} 80% 50%)`} opacity=".55" />
            <text y="10" textAnchor="middle" fontSize="28" fontWeight="800" fill="#fff" stroke="#000" strokeWidth="1">{score.toFixed(1)}</text>
          </g>
        );
      })}
    </g>
  );
}
