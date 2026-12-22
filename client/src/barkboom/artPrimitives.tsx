/* eslint-disable react-refresh/only-export-components */
import { useState, type ReactNode } from 'react';

// Gemeinsame Zeichenbausteine im Stil der Sticker und Card-Ludo-Karten:
// dicke dunkle Kontur, zwei Farbtöne (Schatten unten rechts), große Augen. Raster 0 bis 100.

export const INK = '#2b1414';

let clipSeq = 0;

export type ToonProps = {
  d: string;
  fill: string;
  shade: string;
  shift?: [number, number]; // so weit rückt die helle Fläche vom Schattenrand ab
  w?: number;
  line?: string;
  children?: ReactNode; // Flecken und Muster, auf die Form zugeschnitten
};

// Form mit Kontur und weichem Schattenrand. Eindeutige ID pro Instanz (auch über mehrere Roots).
export function Toon({ d, fill, shade, shift = [-3, -3], w = 2.4, line = INK, children }: ToonProps) {
  const [id] = useState(() => `bb-toon-${++clipSeq}`);
  return (
    <>
      <defs><clipPath id={id}><path d={d} /></clipPath></defs>
      <path d={d} fill={shade} />
      <g clipPath={`url(#${id})`}>
        <path d={d} fill={fill} transform={`translate(${shift[0]} ${shift[1]})`} />
        {children}
      </g>
      <path d={d} fill="none" stroke={line} strokeWidth={w} strokeLinejoin="round" strokeLinecap="round" />
    </>
  );
}

// Beine, Arme, Schwänze: eine dicke Linie mit Kontur
export const Limb = ({ d, fill, w = 9, line = INK }: { d: string; fill: string; w?: number; line?: string }) => (
  <g fill="none" strokeLinecap="round" strokeLinejoin="round">
    <path d={d} stroke={line} strokeWidth={w + 4.6} />
    <path d={d} stroke={fill} strokeWidth={w} />
  </g>
);

export const Nose = ({ x, y, s = 1 }: { x: number; y: number; s?: number }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M-6-2c0-3 3-4 6-4s6 1 6 4c0 4-4 6-6 6s-6-2-6-6z" fill={INK} />
    <ellipse cx="-2" cy="-3" rx="2.2" ry="1.2" fill="#fff" opacity=".75" />
  </g>
);

export const Sparkle = ({ x, y, r, fill = '#fff' }: { x: number; y: number; r: number; fill?: string }) => (
  <path
    d={`M${x} ${y - r}Q${x + r * 0.16} ${y - r * 0.16} ${x + r} ${y}Q${x + r * 0.16} ${y + r * 0.16} ${x} ${y + r}Q${x - r * 0.16} ${y + r * 0.16} ${x - r} ${y}Q${x - r * 0.16} ${y - r * 0.16} ${x} ${y - r}z`}
    fill={fill}
  />
);

export const Heart = ({ x, y, s = 1, turn = 0 }: { x: number; y: number; s?: number; turn?: number }) => (
  <g transform={`translate(${x} ${y}) rotate(${turn}) scale(${s})`}>
    <path d="M0 8C-9 2-9-3-8-5c2-4 7-3 8 1 1-4 6-5 8-1 1 2 1 7-8 13z" fill="#ff6fa3" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
    <path d="M-5-3q1-2 3-1" fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" />
  </g>
);

export const Blush = ({ x, y, rx = 5, fill = '#ff8d8d' }: { x: number; y: number; rx?: number; fill?: string }) => (
  <ellipse cx={x} cy={y} rx={rx} ry={rx * 0.6} fill={fill} opacity=".8" />
);

// Fußsohle von vorn mit Ballen
export const Sole = ({ x, y, s = 1, turn = 0, fill, shade }: { x: number; y: number; s?: number; turn?: number; fill: string; shade: string }) => (
  <g transform={`translate(${x} ${y}) rotate(${turn}) scale(${s})`}>
    <Toon d="M-10 2C-12-8-6-12 0-12S12-8 10 2C9 9 5 11 0 11S-9 9-10 2z" fill={fill} shade={shade} shift={[-2, -2]} w={2.4 / s} />
    <path d="M-5 4c0-4 3-5 5-5s5 1 5 5c0 3-3 3-5 3s-5 0-5-3z" fill="#f28fa0" />
    <g fill="#f28fa0"><circle cx="-5.5" cy="-4" r="2" /><circle cx="0" cy="-6.5" r="2" /><circle cx="5.5" cy="-4" r="2" /></g>
  </g>
);

export const rays = (count: number, color: string, opacity = 0.16, cx = 50, cy = 50) =>
  Array.from({ length: count }, (_, i) => (
    <path key={i} d={`M${cx} ${cy}l-7-110h14z`} fill={color} opacity={opacity} transform={`rotate(${(i * 360) / count} ${cx} ${cy})`} />
  ));

export const at = (cx: number, cy: number, rx: number, ry: number, a: number) =>
  `${(cx + rx * Math.cos(a)).toFixed(1)} ${(cy + ry * Math.sin(a)).toFixed(1)}`;

// Gezackter Stern (Comic-Knall)
export const burst = (cx: number, cy: number, outer: number, inner: number, points: number) =>
  `M${Array.from({ length: points * 2 }, (_, i) => {
    const r = i % 2 ? inner : outer;
    return at(cx, cy, r, r, (i * Math.PI) / points - Math.PI / 2);
  }).join('L')}z`;

// Wolke aus lauter Bögen (Locken, Rauch)
export function cloud(cx: number, cy: number, rx: number, ry: number, bumps: number) {
  const r = ((Math.PI * (rx + ry)) / bumps) * 0.62;
  const p = (i: number) => at(cx, cy, rx, ry, (i * 2 * Math.PI) / bumps - Math.PI / 2);
  return `M${p(0)}${Array.from({ length: bumps }, (_, i) => `A${r.toFixed(1)} ${r.toFixed(1)} 0 0 1 ${p(i + 1)}`).join('')}z`;
}

export const MiniCard = ({ x, y, turn, s = 1, color }: { x: number; y: number; turn: number; s?: number; color: string }) => (
  <g transform={`translate(${x} ${y}) rotate(${turn}) scale(${s})`}>
    <rect x="-7" y="-10" width="14" height="20" rx="2.5" fill="#fff6dd" stroke={INK} strokeWidth="2" />
    <rect x="-4.4" y="-7.4" width="8.8" height="14.8" rx="1.2" fill={color} />
    <g fill="#fff"><ellipse cy="2" rx="2.4" ry="2" /><circle cx="-2.6" cy="-1.4" r="1.1" /><circle cy="-2.6" r="1.1" /><circle cx="2.6" cy="-1.4" r="1.1" /></g>
  </g>
);

// Einheitliche entschärfte Bombe für alle „Bauch kraulen“-Karten: kein Gesicht,
// schlichte schwarze Kugel mit Glanz, kurzer erloschener Lunte und sanftem Rauchwölkchen.
export const DefusedBomb = ({ x, y, s = 1, flip = false }: { x: number; y: number; s?: number; flip?: boolean }) => (
  <g transform={`translate(${x} ${y}) scale(${flip ? -s : s} ${s})`}>
    {/* Metallkappe + erloschene Lunte */}
    <rect x="-3.4" y="-12.2" width="6.8" height="4.2" rx="1.3" fill="#8b93a6" stroke={INK} strokeWidth="1.9" transform="rotate(24 0 -10)" />
    <path d="M2.5 -11.5 Q6 -16.5 11.5 -16" fill="none" stroke={INK} strokeWidth="4.6" strokeLinecap="round" />
    <path d="M2.5 -11.5 Q6 -16.5 11.5 -16" fill="none" stroke="#d8b582" strokeWidth="2" strokeLinecap="round" />
    {/* Sanftes Rauchwölkchen direkt an der Luntenspitze */}
    <path d="M12 -18 C11 -21.5 14 -24 17 -22.5 C19 -24.5 22.5 -22 21 -19.2 C22.5 -16.5 19.5 -14.2 16.5 -15.5 C14.5 -14.5 12 -16 12 -18 Z" fill="#eef4f6" stroke={INK} strokeWidth="1.6" strokeLinejoin="round" />
    <circle cx="10.2" cy="-19.5" r="1.4" fill="#eef4f6" stroke={INK} strokeWidth="1.2" />
    {/* Bombenkörper */}
    <circle cx="0" cy="0" r="9.5" fill="#252834" stroke={INK} strokeWidth="2.2" />
    <path d="M7.8 -4.8 A9.5 9.5 0 0 1 -6.8 6.6 C-0.5 9.2 6.8 4.2 7.8 -4.8 Z" fill="#11131b" />
    <ellipse cx="-3.6" cy="-3.6" rx="3.1" ry="1.8" fill="#fff" opacity=".82" transform="rotate(-36 -3.6 -3.6)" />
  </g>
);

