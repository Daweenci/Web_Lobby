import type { ReactNode } from 'react';
import { Blush, burst, cloud, Heart, INK, Limb, MiniCard, Nose, rays, Sole, Sparkle, Toon } from './artPrimitives';
import type { BarkCardKind } from './types';

// Weitere Motive für Passen, Betteln, Mischen und Zukunft. Gleicher Stil wie
// BarkCardArt: dicke dunkle Kontur, zwei Farbtöne, große Augen. Raster 0 bis 100.

// ---------- Kleine Helfer ----------

// Goldene Schnarch-Zs, jeweils [x, y, Größe]
const zzz = (list: [number, number, number][]) =>
  list.map(([x, y, s]) => (
    <g key={`${x}-${y}`} transform={`translate(${x} ${y}) rotate(10) scale(${s})`} fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d="M-4-5h8l-8 10h8" stroke={INK} strokeWidth="7" /><path d="M-4-5h8l-8 10h8" stroke="#ffd84d" strokeWidth="3.4" />
    </g>
  ));

// Nasses Kulleraugenpaar, Glanzlichter wandern mit dem Blick (dx, dy)
const wetEyes = (xs: [number, number], y: number, r: number, iris: string, dx = 0, dy = 0) =>
  xs.map((x) => (
    <g key={x} transform={`translate(${x} ${y}) scale(${r / 14})`}>
      <ellipse rx="14" ry="15.5" fill="#fff" stroke={INK} strokeWidth={(2.4 * 14) / r} />
      <g transform={`translate(${dx} ${dy})`}>
        <ellipse rx="11.4" ry="12.6" fill="#2c1512" />
        <path d="M-10 5a11.4 12.6 0 0 0 20 0q-10-7-20 0z" fill={iris} />
        <circle cx="-4" cy="-5.6" r="4.6" fill="#fff" /><circle cx="5" cy="1" r="2.3" fill="#fff" />
        <Sparkle x={4.6} y={-6.6} r={3.4} />
      </g>
      <path d="M-12.6 6.6q4 3.4 7.4.6t7 .8 11-1.6q-3 8.6-12.8 8.6T-12.6 6.6z" fill="#a9e6ff" opacity=".92" />
    </g>
  ));

// Sanfte Welpenaugen: fast ganz dunkle Iris, warmer Rand unten, ein großes Glanzlicht
const puppyEyes = (xs: [number, number], y: number, r: number, iris = '#a8582a') =>
  xs.map((x) => (
    <g key={x} transform={`translate(${x} ${y}) scale(${r / 12})`}>
      <ellipse rx="12" ry="13.4" fill="#fff" stroke={INK} strokeWidth={(2.4 * 12) / r} />
      <ellipse cy=".4" rx="11" ry="12.4" fill="#33170f" />
      <path d="M-9.9 5.8a11 12.4 0 0 0 19.8 0q-9.9-5.4-19.8 0z" fill={iris} />
      <circle cx="-3.4" cy="-4.6" r="4.9" fill="#fff" /><circle cx="4.6" cy="2" r="2.2" fill="#fff" />
    </g>
  ));

const tear = (x: number, y: number, s = 1, turn = 0) => (
  <g transform={`translate(${x} ${y}) rotate(${turn}) scale(${s})`}>
    <path d="M0-8c4 6 5 8 5 11a5 5 0 0 1-10 0c0-3 1-5 5-11z" fill="#7dd3ff" stroke={INK} strokeWidth={2 / s} strokeLinejoin="round" />
    <path d="M-2 3q0 2 1.6 2.6" fill="none" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" />
  </g>
);

const nightDisc = (
  <>
    <circle cx="50" cy="50" r="46" fill="#17305f" opacity=".45" />
    <g fill="#fff"><circle cx="20" cy="10" r="1.3" /><circle cx="3" cy="44" r="1.3" /><circle cx="97" cy="46" r="1.2" /><circle cx="54" cy="4" r="1.2" /></g>
  </>
);

const bombIcon = (
  <>
    <circle cy="1.6" r="4.4" fill={INK} /><path d="M2.6-2.4q1-3.4 4-3" fill="none" stroke={INK} strokeWidth="1.6" strokeLinecap="round" />
    <circle cx="-1.6" cy=".2" r="1.1" fill="#fff" />
  </>
);

// ---------- Die Motive ----------

export const ART_PACK_B: Partial<Record<BarkCardKind, ReactNode[]>> = {
  skip: [
    // Decken-Burrito, nur das Gesicht schaut heraus
    <>
      {nightDisc}
      <Sparkle x={4} y={12} r={5} fill="#fff3b0" /><Sparkle x={95} y={62} r={4} fill="#fff3b0" /><Sparkle x={8} y={80} r={3.5} fill="#fff3b0" />
      <g transform="translate(1 3) rotate(-13 50 55) scale(.93)">
        {/* Kissen */}
        <Toon d="M10 9C30 15 68 14 88 6c4 0 6 4 4 8-4 12-4 22 0 33 1 5-2 8-6 7-22-6-50-5-72 2-5 1-8-3-6-7 4-12 3-22-1-33-1-5-1-7 3-7z" fill="#fff" shade="#c5d3ee" shift={[-2, -4]}>
          <path d="M14 16q6 4 9 10M86 14q-5 4-8 10" fill="none" stroke="#c5d3ee" strokeWidth="2.4" strokeLinecap="round" />
        </Toon>
        {/* Zipfel unten */}
        <Toon d="M40 85c-7 4-13 10-10 13 4 3 11-1 14-1 2 4 11 4 13 0 5 1 12 3 14-1 2-4-5-8-12-12z" fill="#8fd8ff" shade="#4ba6e6" />
        {/* Rolle */}
        <Toon d="M50 4C73 4 85 20 84 40c-1 24-10 50-34 50S17 64 16 40C15 20 27 4 50 4z" fill="#8fd8ff" shade="#4ba6e6" shift={[-4, -4]}>
          <g fill="none" stroke="#fff" strokeWidth="6.5"><path d="M8 60Q26 80 50 80M8 76Q24 94 50 94M8 44Q14 66 62 66" /></g>
        </Toon>
        {/* übergeschlagene Deckenkante */}
        <Toon d="M83 32c6 26-4 50-26 58-12 3-22-1-27-11 22-2 38-14 43-34z" fill="#a9e2ff" shade="#4ba6e6" shift={[-3, -3]}>
          <g fill="none" stroke="#fff" strokeWidth="6.5"><path d="M64 62l20 14M74 44l20 10M50 73l12 22" /></g>
        </Toon>
        <path d="M36 82q24-4 36-24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeDasharray="3.4 4" opacity=".95" />
        {/* Wulst ums Gesicht */}
        <Toon d={cloud(49, 35, 27, 24, 13)} fill="#d8f2ff" shade="#7cc4f2" shift={[-2, -3]} />
        <Toon d="M49 15c15 0 23 9 23 21S62 56 49 56 26 48 26 36s8-21 23-21z" fill="#f2b45e" shade="#cf8636">
          <path d="M49 10c3 8 3 13 6 18 6 5 14 8 12 17-3 14-33 14-36 0-2-9 6-12 12-17 3-5 3-10 6-18z" fill="#fff4de" />
          <path d="M22 12h12c2 9-2 17-10 22zM76 12H64c-2 9 2 17 10 22z" fill="#b8641f" />
        </Toon>
        <path d="M31 35q5.5 5.5 11 0M56 35q5.5 5.5 11 0" fill="none" stroke={INK} strokeWidth="2.8" strokeLinecap="round" />
        <path d="M33 26q3-2 6-1M59 25q3-1 6 1" fill="none" stroke="#8a4a14" strokeWidth="2.4" strokeLinecap="round" />
        <Blush x={33} y={43} rx={4.4} /><Blush x={65} y={43} rx={4.4} />
        <path d="M46 47.5h8v3.5c0 5.5-8 5.5-8 0z" fill="#ff8fa3" stroke={INK} strokeWidth="1.8" strokeLinejoin="round" />
        <path d="M41 46q4 3.5 8 0 4 3.5 8 0" fill="none" stroke={INK} strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
        <Nose x={49} y={41} s={0.95} />
      </g>
      {zzz([[73, 13, 0.75], [84, 2, 1.05], [101, -3, 1.4]])}
    </>,

    // Bauch nach oben in der Hängematte zwischen Stern und Wolke
    <>
      {nightDisc}
      <Sparkle x={26} y={9} r={4} fill="#fff3b0" />
      <ellipse cx="50" cy="96" rx="34" ry="3.5" fill="#0c1c40" opacity=".45" />
      {/* Pfosten */}
      <Limb d="M-1 98V30M101 98V30" fill="#b9793f" w={5} />
      <path d="M-2.5 44v10M-2.5 66v6M99.5 50v8M99.5 72v10" stroke="#e2ab6c" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M0 40L14 60M0 40l22 30M100 40L86 60M100 40L78 70" stroke={INK} strokeWidth="4.6" strokeLinecap="round" />
      <path d="M0 40L14 60M0 40l22 30M100 40L86 60M100 40L78 70" stroke="#ffe9bd" strokeWidth="1.9" strokeLinecap="round" />
      <Toon d={burst(0, 25, 14, 7, 5)} fill="#ffe27a" shade="#eeb02f" shift={[-2, -2]} />
      <path d="M-4 25q1.5 1.8 3 0M2 25q1.5 1.8 3 0" fill="none" stroke="#8a5a00" strokeWidth="1.7" strokeLinecap="round" />
      <Toon d={cloud(100, 28, 13, 8, 8)} fill="#fff" shade="#b9cdf2" shift={[-2, -3]} />
      <path d="M94 29q1.5 1.8 3 0M101 29q1.5 1.8 3 0" fill="none" stroke="#5a6fa5" strokeWidth="1.7" strokeLinecap="round" />
      {/* hintere Stoffkante */}
      <Toon d="M9 58C26 44 74 44 91 58 84 76 16 76 9 58z" fill="#d9502f" shade="#a83519" />
      <Limb d="M84 54Q96 46 90 36" fill="#8f4e26" w={5} />
      {/* Bauch */}
      <Toon d="M62 34c17 0 25 12 24 26-1 12-12 18-26 18S38 70 38 58c0-14 10-24 24-24z" fill="#dc9a58" shade="#b87335">
        <ellipse cx="62" cy="52" rx="16" ry="15" fill="#fff1dc" />
      </Toon>
      <path d="M61 46v3M59.5 47.5h3" stroke="#c98549" strokeWidth="1.8" strokeLinecap="round" />
      <Limb d="M70 60Q74 50 71 42" fill="#dc9a58" w={8} /><Limb d="M80 62Q87 54 86 47" fill="#dc9a58" w={8} />
      <Sole x={70} y={35} s={0.76} turn={-10} fill="#fff1dc" shade="#e3bd95" /><Sole x={87} y={41} s={0.76} turn={18} fill="#fff1dc" shade="#e3bd95" />
      {/* Kopf */}
      <g transform="rotate(-10 34 44)">
        <Toon d="M50 30c12-2 19 9 16 24-2 9-10 11-13 4-3-8-4-18-3-28z" fill="#8f4e26" shade="#6b3515" />
        <Toon d="M34 19c15 0 24 10 24 24S49 67 34 67 10 57 10 43s9-24 24-24z" fill="#dc9a58" shade="#b87335">
          <path d="M34 14c3 9 3 17 7 24 5 6 14 8 11 19-4 14-32 14-36 0-3-11 6-13 11-19 4-7 4-15 7-24z" fill="#fff1dc" />
        </Toon>
        <Toon d="M18 28C7 24-3 34-4 50c0 9 8 13 13 7 5-8 8-18 9-29z" fill="#8f4e26" shade="#6b3515" />
        <path d="M25 55q9 5 18 0c0 8-4 11-9 11s-9-3-9-11z" fill="#7a1f2b" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
        <path d="M36 60c2-3 8-2 8 1l1 6c0 5-7 5-8 1z" fill="#ff8fa3" stroke={INK} strokeWidth="1.8" strokeLinejoin="round" />
        <Nose x={34} y={51.5} s={1} />
        <Blush x={18} y={54} rx={4} /><Blush x={51} y={54} rx={4} />
        {/* Schlafmaske */}
        <path d="M11 37q23-7 46 0" fill="none" stroke={INK} strokeWidth="6.5" /><path d="M10 37q24-7 48 0" fill="none" stroke="#c23b78" strokeWidth="2.6" />
        <Toon d="M34 31c6-4 18-4 20 2 2 8-3 15-10 15-5 0-7-4-10-4s-5 4-10 4c-7 0-12-7-10-15 2-6 14-6 20-2z" fill="#ff8cba" shade="#d14f86" shift={[-1, -2]}>
          <path d="M18 24v28M27 24v28M36 24v28M45 24v28M54 24v28" stroke="#fff" strokeWidth="4" opacity=".9" />
        </Toon>
        <path d="M19 38q4.5 4.5 9 0M40 38q4.5 4.5 9 0" fill="none" stroke={INK} strokeWidth="2.6" strokeLinecap="round" />
        <path d="M20 41l-1.5 2M23.5 42v2.5M27 41l1.5 2M41 41l-1.5 2M44.5 42v2.5M48 41l1.5 2" stroke={INK} strokeWidth="1.5" strokeLinecap="round" />
      </g>
      {/* Stoff vorn */}
      <Toon d="M9 57c10 14 26 17 41 17s31-3 41-17c2 22-16 36-41 36S7 79 9 57z" fill="#ff7a4d" shade="#cf4522" shift={[-1, -5]}>
        <g fill="none" stroke="#fff1d6" strokeWidth="6"><path d="M18 60q4 20 14 34M36 66q2 16 8 32M64 66q-2 16-8 32M82 60q-4 20-14 34" /></g>
      </Toon>
      {/* Arm baumelt über den Rand */}
      <Limb d="M60 66Q68 73 65 85" fill="#dc9a58" w={8} />
      <path d="M63 85v3.5M67 85.5v3.5" stroke={INK} strokeWidth="1.6" strokeLinecap="round" />
      <path d="M10 84q4 7 11 10M90 84q-4 7-11 10" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" opacity=".7" />
      {zzz([[50, 17, 0.75], [62, 6, 1.05], [79, -1, 1.4]])}
    </>,

    // Bauch nach oben auf dem königlichen Samtkissen
    <>
      {nightDisc}
      <g fill="#ffd84d" stroke={INK} strokeWidth="1.6" strokeLinejoin="round"><path d={burst(44, 4, 5.4, 2.5, 5)} /><path d={burst(66, 13, 4.2, 1.9, 5)} /><path d={burst(2, 8, 4.6, 2.1, 5)} /></g>
      <ellipse cx="50" cy="97" rx="46" ry="3" fill="#0c1c40" opacity=".5" />
      {/* Quasten an den Zipfeln */}
      {([[6, 62, 118], [94, 62, -118], [6, 89, 62], [94, 89, -62]] as const).map(([x, y, turn]) => (
        <g key={`${x}-${y}`} transform={`translate(${x} ${y}) rotate(${turn})`}>
          <Toon d="M-3 2h6l2.6 10q-5.6 3-11.2 0z" fill="#ffd84d" shade="#d9961c" shift={[-1, -1]} w={2} />
          <path d="M-1.4 6l-.6 5M1.6 6l.6 5" stroke="#b97a12" strokeWidth="1.2" strokeLinecap="round" />
          <circle r="3.4" fill="#ffd84d" stroke={INK} strokeWidth="2" />
        </g>
      ))}
      {/* Kissen mit goldener Kordel */}
      {[[INK, 8.4], ['#ffd04a', 4.4]].map(([color, w]) => (
        <path key={color} d="M7 60C16 66 28 58 50 58s34 8 43 2c4 0 5 4 3 7-5 7-5 12 0 19 2 4 0 7-4 7-12-3-24 3-42 3S20 90 8 93c-4 0-6-3-4-7 5-7 5-12 0-19-2-3-1-7 3-7z" fill={`${color}`} stroke={`${color}`} strokeWidth={w} strokeLinejoin="round" />
      ))}
      <Toon d="M7 60C16 66 28 58 50 58s34 8 43 2c4 0 5 4 3 7-5 7-5 12 0 19 2 4 0 7-4 7-12-3-24 3-42 3S20 90 8 93c-4 0-6-3-4-7 5-7 5-12 0-19-2-3-1-7 3-7z" fill="#a55cf0" shade="#6f30bf" shift={[-1, -6]} w={1.6}>
        <ellipse cx="48" cy="68" rx="43" ry="8" fill="#6f30bf" />
        <path d="M14 85q8-1 15 2M13 79q3-.6 6 0" fill="none" stroke="#dcbcff" strokeWidth="2.6" strokeLinecap="round" />
      </Toon>
      <Limb d="M10 62Q-2 66 2 78" fill="#d98a35" w={6} />
      {/* hintere Beinchen */}
      <Limb d="M34 40Q38 30 34 21" fill="#d9923e" w={9} />
      <Limb d="M58 42Q63 29 57 23" fill="#d9923e" w={8} />
      <Toon d="M54 13c5-1 9 3 9 7.5s-4 7.5-9 7.5-9-3-9-7 4-7 9-8z" fill="#fff1dc" shade="#e3bd95" w={2.3} />
      {/* Kugelbauch */}
      <Toon d="M35 29c20 0 33 12 33 25 0 12-13 18-33 18S3 67 3 52C3 38 16 29 35 29z" fill="#f7b75c" shade="#d18a35" shift={[-2, -4]}>
        <ellipse cx="38" cy="39" rx="26" ry="17" fill="#fff1dc" />
      </Toon>
      <path d="M36 38q3-2 4 1t-3 2" fill="none" stroke="#d18a35" strokeWidth="1.9" strokeLinecap="round" />
      <Sole x={33} y={17} s={0.72} turn={8} fill="#fff1dc" shade="#e3bd95" />
      <Limb d="M15 48Q13 36 11 29" fill="#f7b75c" w={10} />
      <Sole x={10} y={25} s={0.8} turn={-14} fill="#fff1dc" shade="#e3bd95" />
      {/* Kopf liegt auf der Seite, Schlappohren fallen aufs Kissen */}
      <g transform="translate(76 51) rotate(48)">
        <Toon d="M-15-15C-18-27-10-34-2-31c7 3 7 12 0 16-5 3-10 3-15 0z" fill="#c9772a" shade="#99531a"><path d="M-12-17c-1-7 3-11 7-9 4 3 2 8-2 9z" fill="#ffb3b8" /></Toon>
        <Toon d="M0-22c15 0 24 9 24 22S15 22 0 22-24 13-24 0-15-22 0-22z" fill="#f7b75c" shade="#d18a35" shift={[-3, -1]}>
          <path d="M0-26c3 7 3 13 6 18 7 3 14 7 12 16-3 14-33 14-36 0-2-9 5-13 12-16 3-5 3-11 6-18z" fill="#fff1dc" />
        </Toon>
        <Toon d="M17-17c10-3 18 5 17 17-1 9-9 11-13 5-4-6-6-14-4-22z" fill="#c9772a" shade="#99531a" />
        <path d="M-17-1q5 5.5 10 0M7-1q5 5.5 10 0" fill="none" stroke={INK} strokeWidth="2.8" strokeLinecap="round" />
        <Blush x={-16} y={8} rx={4.2} /><Blush x={16} y={8} rx={4.2} />
        <path d="M-1 12h7v4c0 5-7 5-7 0z" fill="#ff8fa3" stroke={INK} strokeWidth="1.8" strokeLinejoin="round" />
        <path d="M-9 10.5q4.5 4.5 9 0 4.5 4.5 9 0" fill="none" stroke={INK} strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
        <Nose x={0} y={6} s={0.9} />
      </g>
      {/* vordere Pfote, schlaff abgeknickt */}
      <Limb d="M46 56Q49 40 43 33" fill="#f7b75c" w={9} />
      <Toon d="M46 27c5 1 6 7 3 10-3 4-7 8-11 6-4-1-4-6-2-9 2-4 5-8 10-7z" fill="#fff1dc" shade="#e3bd95" w={2.3} /><path d="M37 38l3 2M39.5 34.5l3 2" stroke={INK} strokeWidth="1.6" strokeLinecap="round" />
      {zzz([[78, 17, 0.8], [87, 5, 1.1], [101, -3, 1.4]])}
    </>,
  ],

  favor: [
    // Leerer Napf im Maul, sogar die Spinne ist schon eingezogen
    <>
      {rays(12, '#ffe0f4', 0.2)}
      <circle cx="50" cy="48" r="44" fill="#ffd9f0" opacity=".35" />
      {/* Hängeohren */}
      <Toon d="M27 14C11 10 0 24 0 46c0 16 6 28 14 26 9-3 11-24 16-40z" fill="#d98a35" shade="#ab6320" />
      <Toon d="M73 14c16-4 27 10 27 32 0 16-6 28-14 26-9-3-11-24-16-40z" fill="#d98a35" shade="#ab6320" />
      <Toon d="M50 2c22 0 35 14 35 34S71 70 50 70 15 56 15 36 28 2 50 2z" fill="#ffd28a" shade="#e0a24c">
        <ellipse cx="50" cy="57" rx="23" ry="17" fill="#fff6e2" />
      </Toon>
      <path d="M44 3q3 4 2 9M50 1.5q1 5 0 10M57 3q-3 4-2 9" fill="none" stroke="#d98a35" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M21 20q5-8 15-10M79 20q-5-8-15-10" fill="none" stroke="#ab6320" strokeWidth="4" strokeLinecap="round" />
      {wetEyes([33, 67], 34, 14, '#b3672a', 0, -1)}
      {tear(18, 51, 1, 8)}{tear(82, 51, 1, -8)}{tear(10, 86, 0.75, 14)}
      <Blush x={27} y={54} rx={5} fill="#ff8fb0" /><Blush x={73} y={54} rx={5} fill="#ff8fb0" />
      {/* Napf, Öffnung zum Betrachter gekippt */}
      <Toon d="M17 74C17 62 32 56 50 56s33 6 33 18l-6 16c-3 6-14 8-27 8s-24-2-27-8z" fill="#dfe8f2" shade="#8a9bb3" shift={[-3, -3]} />
      <path d="M27 91q8 4 18 4" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
      <Toon d="M50 56c19 0 33 7 33 17S69 90 50 90 17 83 17 73s14-17 33-17z" fill="#f4f8fc" shade="#a9b8cc" shift={[-1, -2]} />
      <ellipse cx="50" cy="74" rx="26.5" ry="12" fill="#5d6d88" stroke={INK} strokeWidth="2" />
      <path d="M26 79a26.5 12 0 0 0 48 0q-24 6-48 0z" fill="#8c9db8" />
      {/* Spinnennetz und letzter Krümel */}
      <g fill="none" stroke="#fff" strokeWidth="1.3" strokeLinecap="round" opacity=".9"><path d="M75 70L58 66M75 70L57 73M75 70L63 81M69 68.5q-2 1.5-1 2.5t1 4.5M64 67.5q-3 2-2 4.5t4 6" /></g>
      <path d="M41 77l4-1 2 3-3 2.5-4-1z" fill="#c9803a" stroke={INK} strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M33 73l-2-2M36.5 72v-2.5" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" />
      {/* Lefzen beißen auf den Rand */}
      <path d="M43 60l2.5 6 3-6zM57 60l-2.5 6-3-6z" fill="#fff" stroke={INK} strokeWidth="1.7" strokeLinejoin="round" />
      <Toon d="M50 49c-8-4-18 0-18 7 0 6 11 9 18 4 7 5 18 2 18-4 0-7-10-11-18-7z" fill="#fff6e2" shade="#e8c792" shift={[-1, -2]} w={2.2} />
      <g fill={INK}><circle cx="38" cy="56" r="1" /><circle cx="42" cy="54.5" r="1" /><circle cx="62" cy="56" r="1" /><circle cx="58" cy="54.5" r="1" /></g>
      <Nose x={50} y={51} s={1.05} />
      <Sparkle x={92} y={6} r={5.5} fill="#ffe3f3" /><Sparkle x={6} y={10} r={4.5} fill="#ffe3f3" /><Sparkle x={96} y={84} r={5} fill="#ffe3f3" />
    </>,

    // Kinn und Pfötchen auf der Tischkante, Blick nach oben
    <>
      {rays(12, '#ffe0f4', 0.22, 50, 46)}
      <circle cx="50" cy="42" r="46" fill="#ffd9f0" opacity=".35" />
      {/* Tischplatte und Vorderkante */}
      <Toon d="M-24 74H124V88H-24z" fill="#f0b06a" shade="#d98f47" shift={[0, -4]}>
        <path d="M-14 78.5h15M100 78h16M-6 82h7M94 82h9" fill="none" stroke="#d08a44" strokeWidth="1.8" strokeLinecap="round" />
      </Toon>
      <Toon d="M-24 88H124V114H-24z" fill="#b8692f" shade="#8f4a1c" shift={[0, 3]}>
        <path d="M-12 95.5h22M42 96h20M92 95h20M20 98.6h9M74 98.8h8" fill="none" stroke="#8f4a1c" strokeWidth="1.8" strokeLinecap="round" />
      </Toon>
      <ellipse cx="50" cy="80.5" rx="45" ry="4.6" fill="#8f4a1c" opacity=".5" />
      {/* Schlappohren, die Spitzen liegen auf dem Tisch */}
      <Toon d="M24 20C8 16-3 32-5 52c-1 14 1 27 10 28 10 0 14-14 18-32z" fill="#dc8c36" shade="#b3641d" />
      <Toon d="M76 20c16-4 27 12 29 32 1 14-1 27-10 28-10 0-14-14-18-32z" fill="#dc8c36" shade="#b3641d" />
      {/* Kopf, das Kinn liegt breit auf */}
      <Toon d="M50 7c22 0 35 12 36 32 6 6 7 18 2 27-6 11-21 17-38 17s-32-6-38-17c-5-9-4-21 2-27C15 19 28 7 50 7z" fill="#ffcf7d" shade="#e6a548">
        <path d="M50 0c2 14 2 26 8 36 5 8 9 11 18 15 12 4 16 12 12 20-8 14-68 14-76 0-4-8 0-16 12-20 9-4 13-7 18-15 6-10 6-22 8-36z" fill="#fff6e4" />
      </Toon>
      <path d="M44 8q3 3.5 2 8M50 6q1.5 5 0 9.5M56 8q-3 3.5-2 8" fill="none" stroke="#dc8c36" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M21 30q7-1 13-7.5M79 30q-7-1-13-7.5" fill="none" stroke="#b3641d" strokeWidth="3.6" strokeLinecap="round" />
      {puppyEyes([31, 69], 46, 13)}
      <Blush x={20} y={65} rx={6} fill="#ff9dba" /><Blush x={80} y={65} rx={6} fill="#ff9dba" />
      <path d="M44 69.5q3 3.2 6 0 3 3.2 6 0" fill="none" stroke={INK} strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M47.5 74.5q2.5-1.6 5 0" fill="none" stroke={INK} strokeWidth="1.8" strokeLinecap="round" />
      <Nose x={50} y={63} s={0.9} />
      {/* Pfötchen über der Kante */}
      {[28, 72].map((x) => (
        <g key={x} transform={`translate(${x} 83)`}>
          <Toon d="M0-8c6 0 9.5 4 9.5 9S6 10 0 10-9.5 6-9.5 1-6-8 0-8z" fill="#fff6e4" shade="#e3bd95" shift={[-1, -2]} />
          <path d="M-3.2 4.5v4M3.2 4.5v4" stroke={INK} strokeWidth="1.7" strokeLinecap="round" />
        </g>
      ))}
      <Heart x={3} y={6} s={0.95} turn={-14} /><Heart x={97} y={4} s={1.05} turn={14} /><Heart x={21} y={-5} s={0.6} turn={-8} /><Heart x={78} y={-6} s={0.6} turn={10} />
      <Sparkle x={50} y={-5} r={5} fill="#ffe3f3" /><Sparkle x={-5} y={24} r={4} /><Sparkle x={105} y={24} r={4} />
    </>,

    // Baby-Welpe mit Riesenschleife und gefalteten Pfötchen
    <>
      {rays(12, '#ffe0f4', 0.22)}
      <circle cx="50" cy="52" r="45" fill="#ffd9f0" opacity=".35" />
      <ellipse cx="50" cy="96" rx="34" ry="3.6" fill="#8a1a55" opacity=".4" />
      <Limb d="M68 90Q86 90 85 78" fill="#fff" w={7} />
      <Toon d="M50 62c15 0 23 11 23 21S65 97 50 97 27 93 27 83s8-21 23-21z" fill="#fff" shade="#e6cfdc" />
      <Sole x={33} y={91} s={0.66} turn={-14} fill="#fff" shade="#e6cfdc" /><Sole x={67} y={91} s={0.66} turn={14} fill="#fff" shade="#e6cfdc" />
      {/* weiche Schlappohren */}
      <Toon d="M25 29C12 26 3 36 2 50c-1 11 5 18 12 16 8-3 9-15 13-27z" fill="#f0a045" shade="#c9742a" />
      <Toon d="M75 29c13-3 22 7 23 21 1 11-5 18-12 16-8-3-9-15-13-27z" fill="#f0a045" shade="#c9742a" />
      {/* Kopf mit Pausbacken */}
      <Toon d="M50 15c19 0 32 10 33 26 5 5 5 13 0 19-6 9-19 13-33 13s-27-4-33-13c-5-6-5-14 0-19 1-16 14-26 33-26z" fill="#fff" shade="#e6cfdc">
        <path d="M50 8c1 14-2 20-8 26-8 7-20 8-30 6V8zM50 8c-1 14 2 20 8 26 8 7 20 8 30 6V8z" fill="#f6b25c" />
      </Toon>
      <path d="M25 36q5-1 10-5M75 36q-5-1-10-5" fill="none" stroke="#b8641f" strokeWidth="3" strokeLinecap="round" />
      {puppyEyes([33, 67], 49, 11)}
      <Blush x={24} y={62} rx={5.5} fill="#ff9dba" /><Blush x={76} y={62} rx={5.5} fill="#ff9dba" />
      <path d="M44.8 64.6q2.8 3 5.2 0 2.4 3 5.2 0" fill="none" stroke={INK} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <Nose x={50} y={59.5} s={0.76} />
      {/* Pfötchen vor der Brust */}
      <Limb d="M32 78Q35 85 44 82" fill="#fff" w={7} /><Limb d="M68 78Q65 85 56 82" fill="#fff" w={7} />
      <Toon d="M50 76c-5-3-11 0-11 5.5s5 8.5 11 7.5z" fill="#fff" shade="#e6cfdc" w={2.2} /><Toon d="M50 76c5-3 11 0 11 5.5s-5 8.5-11 7.5z" fill="#fff" shade="#e6cfdc" w={2.2} />
      <path d="M41.5 80l3.5.6M42 84l3.5-.2M58.5 80l-3.5.6M58 84l-3.5-.2" stroke={INK} strokeWidth="1.5" strokeLinecap="round" />
      {/* Schleife */}
      <g transform="translate(50 9) rotate(-6) scale(.96)">
        <Toon d="M-3 4c-7 2-11 5-13 10l6-.5 3.5 5c3-4 4-9 5-14z" fill="#e8246f" shade="#a80f4a" /><Toon d="M3 4c7 2 11 5 13 10l-6-.5-3.5 5C4 15 2 10 1 5z" fill="#e8246f" shade="#a80f4a" />
        <Toon d="M-4 0C-14-14-32-20-38-13c-5 7-5 20 1 26 8 6 24-1 33-11z" fill="#ff6fa8" shade="#d8316f">
          <g fill="#fff" opacity=".95"><circle cx="-30" cy="-8" r="2.6" /><circle cx="-31" cy="5" r="2.6" /><circle cx="-20" cy="-5" r="2.4" /><circle cx="-20" cy="6" r="2.4" /></g><path d="M-6 1l-9-3M-6 3l-8 2" stroke="#a80f4a" strokeWidth="2" strokeLinecap="round" />
        </Toon>
        <Toon d="M4 0C14-14 32-20 38-13c5 7 5 20-1 26-8 6-24-1-33-11z" fill="#ff6fa8" shade="#d8316f">
          <g fill="#fff" opacity=".95"><circle cx="28" cy="-9" r="2.6" /><circle cx="31" cy="4" r="2.6" /><circle cx="18" cy="-5" r="2.4" /><circle cx="21" cy="6" r="2.4" /></g><path d="M6 1l9-3M6 3l8 2" stroke="#a80f4a" strokeWidth="2" strokeLinecap="round" />
        </Toon>
        <Toon d="M0-7c6 0 8 3 8 8s-2 9-8 9-8-4-8-9 2-8 8-8z" fill="#ff9cc4" shade="#d8316f" shift={[-2, -2]} />
      </g>
      <Heart x={8} y={80} s={0.85} turn={-14} /><Heart x={99} y={22} s={0.85} turn={14} /><Heart x={0} y={22} s={0.65} turn={-10} /><Heart x={98} y={74} s={0.6} turn={12} />
      <Sparkle x={17} y={93} r={3.5} /><Sparkle x={92} y={90} r={4} />
    </>,
  ],

  shuffle: [
    // Bulldogge im Bulldozer: der gelbe Mini-Lader schleudert Erde und Karten hoch
    <>
      {rays(12, '#e6d9ff', 0.2, 50, 60)}
      {/* Tempostriche */}
      <path d="M-4 66h-8M-5 75h-7" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" opacity=".7" />
      {/* Boden und Erdhaufen vor der Schaufel */}
      <Toon d="M-24 116V93C10 91 40 93 62 92 74 82 92 80 124 76v40z" fill="#a06a3e" shade="#6b3f22" shift={[0, 4]} />
      <g transform="translate(6 6.5) rotate(-4 24 94) scale(.93)">
        {/* Sitzlehne */}
        <Toon d="M-7 30c0-4 9-4 10 0l3 30H-6z" fill="#5a5474" shade="#38324e" />
        {/* Fahrer */}
        <Toon d="M24 40c13 0 17 12 17 26H6c0-14 5-26 18-26z" fill="#fff" shade="#d8cbe6" />
        <Toon d="M7 41c10 7 24 7 34 0l2 7c-10 8-28 8-38 0z" fill="#ff5a4d" shade="#b8261f" shift={[-1, -2]} />
        <g transform="translate(27 15) rotate(4)">
          {/* Rosenöhrchen */}
          <Toon d="M-17-17C-22-29-33-31-37-24c-3 6 3 15 13 18z" fill="#d9773a" shade="#a9501f" />
          <Toon d="M17-17C22-29 33-31 37-24c3 6-3 15-13 18z" fill="#d9773a" shade="#a9501f" />
          <Toon d="M0-26c17 0 27 10 28 25 5 5 6 12 2 18-5 8-17 11-30 11s-25-3-30-11c-4-6-3-13 2-18 1-15 11-25 28-25z" fill="#fff" shade="#d8cbe6">
            <path d="M4-30h30V8C22 14 8 10 5-2 3-10 3-20 4-30z" fill="#ee9450" />
          </Toon>
          {puppyEyes([-13, 13], -1, 9.5)}
          <path d="M-21.5-15.5l12 4.2M7-14.5q6-5 12.5-1.5" fill="none" stroke={INK} strokeWidth="3.6" strokeLinecap="round" />
          <Blush x={-22} y={11} rx={5} fill="#ff9dba" /><Blush x={23} y={11} rx={5} fill="#ff9dba" />
          {/* breites Grinsen mit Unterbiss */}
          <path d="M-16 11q16 6 32-1c1 9-6 14-15 14s-17-5-17-13z" fill="#7a1f2b" stroke={INK} strokeWidth="2.3" strokeLinejoin="round" />
          <path d="M-7 21q8-5 15-.5-3 2.7-7 2.7t-8-2.2z" fill="#ff8fa3" />
          <path d="M-11.5 20.5l2-7 3.6 8.6zM12 19.6l-2.4-7-3.2 8.8z" fill="#fff" stroke={INK} strokeWidth="1.6" strokeLinejoin="round" />
          <Nose x={0} y={7} s={0.95} />
          {/* Schutzbrille auf der Stirn */}
          <path d="M-25-17Q0-33 25-17" fill="none" stroke={INK} strokeWidth="8" /><path d="M-25-17Q0-33 25-17" fill="none" stroke="#5a5474" strokeWidth="3.6" />
          {[-9.5, 9.5].map((x) => (
            <g key={x}><circle cx={x} cy="-26" r="7.4" fill="#8df0ff" stroke={INK} strokeWidth="6.6" /><circle cx={x} cy="-26" r="7.4" fill="none" stroke="#ff7a4d" strokeWidth="2.8" /><path d={`M${x - 3.6}-25.4l4.6-4.6`} stroke="#fff" strokeWidth="2.4" strokeLinecap="round" /></g>
          ))}
        </g>
        {/* Lenkrad und Pfote */}
        <path d="M54 56L51 46" stroke={INK} strokeWidth="5" strokeLinecap="round" />
        <ellipse cx="51" cy="44" rx="4.4" ry="9.5" fill="none" stroke={INK} strokeWidth="4.6" transform="rotate(-24 51 44)" />
        <Limb d="M33 52Q41 57 48 49" fill="#fff" w={7.5} />
        {/* Ketten */}
        <path d="M4 73H50C60 73 63 79 63 84S60 95 50 95H4C-6 95-9 89-9 84S-6 73 4 73z" fill={INK} stroke={INK} strokeWidth="6.5" strokeDasharray="5 3.6" />
        <Toon d="M4 73H50C60 73 63 79 63 84S60 95 50 95H4C-6 95-9 89-9 84S-6 73 4 73z" fill="#5a5474" shade="#38324e" shift={[-1, -3]} />
        {[5, 27, 49].map((x) => <g key={x}><circle cx={x} cy="84" r="7" fill="#ffd02e" stroke={INK} strokeWidth="2.4" /><circle cx={x} cy="84" r="2.4" fill={INK} /></g>)}
        {/* Karosserie */}
        <Toon d="M-3 60c0-3 2-4 5-4h26c3 0 4-5 8-5h24c5 0 7 3 7 7v18H-3z" fill="#ffd02e" shade="#e08f12" shift={[-2, -5]}>
          <path d="M39 54.5h17" stroke="#fff3b0" strokeWidth="3" strokeLinecap="round" />
        </Toon>
        <g transform="translate(14 66) scale(.9)" fill="#fff" stroke={INK} strokeWidth="1.6"><ellipse cy="3" rx="5" ry="4" /><circle cx="-5.6" cy="-2.6" r="2.3" /><circle cy="-4.6" r="2.3" /><circle cx="5.6" cy="-2.6" r="2.3" /></g>
      </g>
      {/* Erde in der Schaufel */}
      <g transform="translate(-3 1)">
      <Toon d="M69 40c2-9 9-10 13-7 5-6 13-3 14 4 7 0 10 6 8 12 6 3 7 10 3 16L84 76z" fill="#a06a3e" shade="#6b3f22" />
      {/* Hubarm und Schaufel */}
      <Limb d="M48 68L74 53" fill="#ffb81f" w={7} />
      <circle cx="48" cy="68" r="3" fill="#fff3b0" stroke={INK} strokeWidth="2" />
      <Toon d="M66 35c2-3 6-3 8 0 6 11 16 19 32 22 3 1 4 3 3 6-1 4-3 7-7 9-9 5-22 6-29 1-9-7-11-26-7-38z" fill="#dfe8f2" shade="#8a9bb3" shift={[-2, -4]}>
        <path d="M70.5 44q.5 14 7 22" fill="none" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" /><g fill="#8a9bb3"><circle cx="84" cy="60" r="1.8" /><circle cx="95" cy="64.5" r="1.8" /></g>
      </Toon>
      </g>
      {/* alles fliegt */}
      <g fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" opacity=".85"><path d="M75 26Q74 16 69 9M91 29Q93 22 92 12M104 44Q109 37 109 30" /></g>
      <MiniCard x={65} y={-6} turn={-22} s={1.3} color="#ff4b3e" /><MiniCard x={89} y={-4} turn={10} s={1.3} color="#2dc7be" /><MiniCard x={104} y={16} turn={30} s={1.2} color="#ff5d9e" />
      <g fill="#a06a3e" stroke={INK} strokeWidth="1.9" strokeLinejoin="round"><path d="M80 14l6-2 4 5-4 5-6-2zM104-10l5-1 2 5-5 2zM74-14l4-1 2 4-4 2z" /></g>
    </>,

    // Buddelwelpe in voller Fahrt: eine Pfote schaufelt im Loch, die andere wirft Sand und Karten hoch
    <>
      {rays(12, '#e6d9ff', 0.2, 42, 80)}
      <circle cx="42" cy="38" r="46" fill="#d9c6ff" opacity=".28" />
      {/* Brust, nach vorn über das Loch gebeugt */}
      <Toon d="M46 52c18 0 27 14 27 38H16c0-24 11-38 30-38z" fill="#d98a4a" shade="#b3642c"><ellipse cx="44" cy="78" rx="15" ry="20" fill="#fff6e4" /></Toon>
      {/* Sandhügel mit frisch gegrabener Mulde */}
      <Toon d="M-24 116V84C-8 76 2 79 14 77c20-3 36-1 52 1 14-6 34-4 58 6v32z" fill="#eebb74" shade="#c98a45" shift={[0, 4]} />
      <ellipse cx="36" cy="86" rx="35" ry="10.5" fill="#5a2d14" stroke={INK} strokeWidth="2.2" /><path d="M5 83q31-13 62 0-8-6-31-6T5 83z" fill="#8a5028" stroke="#8a5028" strokeWidth="1.5" />
      {/* halb ausgebuddelte Karte, der Knochen fliegt schon */}
      <MiniCard x={82} y={82} turn={20} s={1.25} color="#ffc21f" />
      <g transform="translate(-3 49) rotate(-72) scale(1.05)"><path d="M-8-3c-1-4-7-3-6 1-4 1-3 6 0 6 1 4 6 3 6-1H8c0 4 5 5 6 1 3 0 4-5 0-6 1-4-5-5-6-1z" fill="#fff" stroke={INK} strokeWidth="1.9" strokeLinejoin="round" /></g>
      {/* Schaufelpfote taucht ins Loch */}
      <Limb d="M28 56Q2 62 27 84" fill="#d98a4a" w={11} />
      <g transform="translate(6 3) rotate(-16 24 86)">
        <Toon d="M24 76c7 0 11 5 11 10s-4 10-11 10-11-5-11-10 4-10 11-10z" fill="#fff6e4" shade="#e3bd95" shift={[-1, -2]}><path d="M10 87q4-3 7 0t7 0 7 0 7 0v12H10z" fill="#9a5a2e" /></Toon>
        <path d="M20.5 87v5M27.5 87v5" stroke={INK} strokeWidth="1.7" strokeLinecap="round" />
      </g>
      {/* Wurfpfote mit einer Ladung Erde */}
      <Toon d="M82 42C78 34 84 27 89 29 91 23 99 23 101 29 107 29 109 37 103 42z" fill="#a8683a" shade="#7a4522" shift={[-2, -2]} />
      <Limb d="M58 66Q86 80 91 54" fill="#d98a4a" w={11} />
      <Toon d="M92 37c7 0 11 5 11 10s-4 10-11 10-11-5-11-10 4-10 11-10z" fill="#fff6e4" shade="#e3bd95" shift={[-1, -2]}><path d="M78 36h28v7q-4 3-7 0t-7 0-7 0-7 0z" fill="#9a5a2e" /></Toon>
      <path d="M88.5 40v4M95.5 40v4" stroke={INK} strokeWidth="1.7" strokeLinecap="round" />
      <g transform="translate(41 34) rotate(-9) scale(.84) translate(-50 -46)">
        {/* fliegende Ohren */}
        <Toon d="M27 18C14 4-4-3-12 5c-7 8 1 23 13 30 8 5 15 7 21 7z" fill="#8a4a24" shade="#653214" w={2.8} />
        <Toon d="M73 18C82 2 98-10 108-4c9 6 4 22-7 31-8 6-16 10-23 12z" fill="#8a4a24" shade="#653214" w={2.8} />
        <Toon d="M50 10c22 0 34 12 35 30 6 6 7 17 2 26-6 11-20 18-37 18s-31-7-37-18c-5-9-4-20 2-26 1-18 13-30 35-30z" fill="#d98a4a" shade="#b3642c" w={2.8}>
          <path d="M50 2c2 14 2 25 8 34 5 8 9 10 18 14 11 4 15 12 11 20-8 16-66 16-74 0-4-8 0-16 11-20 9-4 13-6 18-14 6-9 6-20 8-34z" fill="#fff6e4" />
        </Toon>
        <path d="M22 27q5-6 11-6M78 27q-5-6-11-6" fill="none" stroke="#8a4a24" strokeWidth="3.8" strokeLinecap="round" />
        {/* Matsch auf der Nase */}
        <path d="M42 51c0-5 5-8 9-6 5-2 9 2 8 6 5 3 4 9-1 9.5H43c-6-.5-6-7-1-9.5z" fill="#9a5a2e" /><g fill="#9a5a2e"><circle cx="62.5" cy="61" r="1.9" /><circle cx="37" cy="58" r="1.6" /></g>
        {puppyEyes([31, 69], 44, 12.5)}
        <Blush x={19} y={61} rx={6} fill="#ff9dba" /><Blush x={81} y={61} rx={6} fill="#ff9dba" />
        {/* strahlendes Lachen */}
        <path d="M36.5 64q7 4 13.5 1 6.5 3 13.5-1c1 9.5-5 14.5-13.5 14.5S35.5 73.5 36.5 64z" fill="#7a1f2b" stroke={INK} strokeWidth="2.6" strokeLinejoin="round" />
        <path d="M41.5 74q8.5-6 17 0-3 3.4-8.5 3.4t-8.5-3.4z" fill="#ff8fa3" />
        <path d="M34.5 62.5q8 5.5 15.5 1.5 7.5 4 15.5-1.5" fill="none" stroke={INK} strokeWidth="2.7" strokeLinecap="round" strokeLinejoin="round" />
        <Nose x={50} y={57} s={0.95} />
      </g>
      {/* vorderer Rand */}
      <Toon d="M-24 116V90C-10 86-2 86 4 89c12 9 48 9 61 0 14-5 34-3 59 3v24z" fill="#eebb74" shade="#c98a45" shift={[0, 3]} />
      {/* Wurfbahn */}
      <g fill="none" stroke="#fff" strokeWidth="2.8" strokeLinecap="round"><path d="M103 72Q111 62 110 50M7 76Q0 71 1 63" /></g>
      <MiniCard x={102} y={12} turn={24} s={1.3} color="#ff5d9e" /><MiniCard x={78} y={-6} turn={-16} s={1.25} color="#2dc7be" />
      <g fill="#b9763d" stroke={INK} strokeWidth="1.9" strokeLinejoin="round"><path d="M55 78l6-3 5 4-3 6-6 0zM41 72l5-1 2 4-4 3-4-2zM82 17l6-2 4 5-4 5-6-2zM94-14l5-1 2 5-5 2z" /></g>
    </>,

    // Bauarbeiter-Welpe platzt mit Schaufel aus der Baugrube
    <>
      {rays(12, '#e6d9ff', 0.17, 50, 80)}
      <g fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" opacity=".6"><path d="M12 70Q4 56 6 44M92 74Q100 66 101 56" /></g>
      {/* Grubenrand hinten */}
      <Toon d="M-20 112V84C-8 74 8 78 18 74c18-4 46-4 64 0 10 4 26 0 38 10v28z" fill="#a06a3e" shade="#6b3f22" shift={[0, 3]} />
      <ellipse cx="50" cy="81" rx="41" ry="11.5" fill="#2a140a" stroke={INK} strokeWidth="2.2" />
      {/* Körper und Kopf */}
      <Toon d="M50 52c13 0 18 14 18 42H32c0-28 5-42 18-42z" fill="#8492b5" shade="#5f6c90"><ellipse cx="50" cy="82" rx="11" ry="22" fill="#fff" /></Toon>
      <g transform="rotate(-6 46 46)">
        <Toon d="M24 34C12 28 0 34 0 46c0 10 9 14 15 9 6-4 9-10 11-17z" fill="#4c5777" shade="#353e58" />
        <Toon d="M68 34c12-6 24 0 24 12 0 10-9 14-15 9-6-4-9-10-11-17z" fill="#4c5777" shade="#353e58" />
        <Toon d="M46 16c19 0 29 11 29 27S65 70 46 70 17 59 17 43s10-27 29-27z" fill="#8492b5" shade="#5f6c90">
          <path d="M46 26c3 6 6 10 13 11 9 2 13 9 11 17-4 18-44 18-48 0-2-8 2-15 11-17 7-1 10-5 13-11z" fill="#fff" />
        </Toon>
        <ellipse cx="34" cy="40" rx="8" ry="8.5" fill="#fff" stroke={INK} strokeWidth="2.4" /><ellipse cx="58" cy="40" rx="8" ry="8.5" fill="#fff" stroke={INK} strokeWidth="2.4" />
        <circle cx="36" cy="41" r="4.8" fill={INK} /><circle cx="58" cy="41" r="4.8" fill={INK} /><circle cx="34.5" cy="39.5" r="1.7" fill="#fff" /><circle cx="56.5" cy="39.5" r="1.7" fill="#fff" />
        <path d="M25 33.5l14 3M67 33.5l-14 3" stroke={INK} strokeWidth="4" strokeLinecap="round" />
        {/* dreckige Schnauze */}
        <path d="M34 48q12-7 24 0 3 6-3 8-9 2-18 0-6-2-3-8z" fill="#a06a3e" />
        <g fill="#a06a3e"><circle cx="27" cy="55" r="2" /><circle cx="65" cy="54" r="2.2" /><circle cx="62" cy="60" r="1.3" /></g>
        <path d="M49 60c1-3 9-4 10 0l1 6c0 6-9 6-10 1z" fill="#ff8fa3" stroke={INK} strokeWidth="2" strokeLinejoin="round" /><path d="M54.5 61.5l.6 5" stroke="#d8526b" strokeWidth="1.5" strokeLinecap="round" />
        <path d="M46 55v3M35 58.5q5.5 4 11 0 7 5 15-1.5" fill="none" stroke={INK} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        <Nose x={46} y={50} s={1.1} />
        {/* Bauhelm */}
        <Toon d="M20 26C20 4 32-6 46-6s26 10 26 32c-16-5-36-5-52 0z" fill="#ffd02e" shade="#e08f12" shift={[-3, -2]}><path d="M27 18Q28 6 36 1" fill="none" stroke="#fff3b0" strokeWidth="3.4" strokeLinecap="round" /></Toon>
        <Toon d="M40-7c4-2 8-2 12 0l1 28q-7-1-14 0z" fill="#ffe27a" shade="#e08f12" shift={[-2, 0]} w={2.2} />
        <Toon d="M14 27Q46 13 78 27c3 3 0 6-3 5Q46 22 17 32c-3 1-6-2-3-5z" fill="#ffd02e" shade="#e08f12" shift={[-1, -2]} />
      </g>
      {/* Schaufel */}
      <g transform="translate(86 60) rotate(13)">
        <path d="M0 34V-30" stroke={INK} strokeWidth="8" strokeLinecap="round" /><path d="M0 34V-30" stroke="#d98a45" strokeWidth="3.6" strokeLinecap="round" />
        <Toon d="M-10-30c-1-10 2-20 10-27 8 7 11 17 10 27-3 3-17 3-20 0z" fill="#e4edf6" shade="#8fa2bd" shift={[-3, -1]}><path d="M0-34v-12" stroke="#8fa2bd" strokeWidth="2.2" strokeLinecap="round" /></Toon>
      </g>
      <Limb d="M68 80Q80 82 85 70" fill="#8492b5" w={9} />
      <Toon d="M78 66c-1-6 3-9 8-8s8 4 7 9-4 7-8 7-7-3-7-8z" fill="#fff" shade="#c9d3e4" /><path d="M81 62.5l4 1M80.5 67l4 .5" stroke={INK} strokeWidth="1.6" strokeLinecap="round" />
      {/* Grubenrand vorn */}
      <Toon d="M-20 112V84C-8 80 0 82 9 83 15 98 85 98 91 83c9-2 20-4 31 0v28z" fill="#a06a3e" shade="#6b3f22" shift={[0, 4]}><g fill="#6b3f22"><ellipse cx="10" cy="93" rx="3" ry="1.6" /><ellipse cx="90" cy="94" rx="3" ry="1.6" /><ellipse cx="34" cy="97" rx="2.4" ry="1.2" /></g></Toon>
      <Limb d="M36 74Q20 72 17 85" fill="#8492b5" w={9} />
      <Toon d="M9 88c0-5 4-8 9-7s8 3 7 8-4 6-8 6-8-2-8-7z" fill="#fff" shade="#c9d3e4" /><path d="M15 89v4M19.5 89v4" stroke={INK} strokeWidth="1.6" strokeLinecap="round" />
      {/* alles fliegt */}
      <MiniCard x={3} y={20} turn={-24} s={1.1} color="#ff4b3e" /><MiniCard x={3} y={64} turn={-14} s={1} color="#2dc7be" /><MiniCard x={74} y={-3} turn={16} s={0.95} color="#ff5d9e" />
      <g transform="translate(12 -5) rotate(-24) scale(.95)"><path d="M-8-3c-1-4-7-3-6 1-4 1-3 6 0 6 1 4 6 3 6-1H8c0 4 5 5 6 1 3 0 4-5 0-6 1-4-5-5-6-1z" fill="#fff" stroke={INK} strokeWidth="2.4" strokeLinejoin="round" /></g>
      <g fill="#a06a3e" stroke={INK} strokeWidth="1.8" strokeLinejoin="round"><path d="M-5 32l6-2 5 4-3 6-7-1zM78 20l5-2 4 4-3 5-6-2zM102 42l5-1 2 5-5 2zM20 9l4-1 2 4-4 2zM76 44l4-1 2 4-4 2z" /></g>
    </>,
  ],

  future: [
    // Madame Wau liest aus der Kristallkugel
    <>
      {rays(12, '#d8fffb', 0.18)}
      {/* Umhang */}
      <Toon d="M2 112c0-30 18-44 48-44s48 14 48 44z" fill="#6b3fb5" shade="#47267f"><g fill="#ffe27a"><path d={burst(15, 91, 4, 1.8, 5)} /><path d={burst(86, 93, 4, 1.8, 5)} /></g></Toon>
      {/* Ohren mit Kreole */}
      <Toon d="M26 24C10 26 4 42 7 57c2 9 12 9 16 2 4-8 6-20 7-32z" fill="#7d431c" shade="#592c10" /><Toon d="M74 24c16 2 22 18 19 33-2 9-12 9-16 2-4-8-6-20-7-32z" fill="#7d431c" shade="#592c10" />
      <circle cx="13" cy="67" r="5" fill="none" stroke={INK} strokeWidth="5" /><circle cx="13" cy="67" r="5" fill="none" stroke="#ffd04a" strokeWidth="2.2" />
      <Toon d="M50 10c20 0 30 12 30 28S69 66 50 66 20 54 20 38s10-28 30-28z" fill="#cf7a38" shade="#a3541c">
        <path d="M50 30c4 6 8 8 14 11 10 4 8 26-14 27-22-1-24-23-14-27 6-3 10-5 14-11z" fill="#fff1dc" />
        <path d="M18 60q32 16 64 0v12H18z" fill="#7ffbee" opacity=".55" />
      </Toon>
      <ellipse cx="37" cy="35" rx="9" ry="10" fill="#fff" stroke={INK} strokeWidth="2.3" /><ellipse cx="63" cy="35" rx="9" ry="10" fill="#fff" stroke={INK} strokeWidth="2.3" />
      <circle cx="39.5" cy="39" r="4.8" fill={INK} /><circle cx="60.5" cy="39" r="4.8" fill={INK} /><path d="M36.5 41q3 3 6 0M57.5 41q3 3 6 0" fill="none" stroke="#5ff5ea" strokeWidth="1.8" strokeLinecap="round" /><circle cx="38" cy="37" r="1.5" fill="#fff" /><circle cx="59" cy="37" r="1.5" fill="#fff" />
      <path d="M28 27l15 4M57 29q6-6 14-5" fill="none" stroke="#592c10" strokeWidth="4" strokeLinecap="round" />
      <Nose x={50} y={48} s={1.05} />
      {/* Turban */}
      <Toon d="M50-9c22 0 36 12 34 27-1 6-8 7-12 5-12-6-32-6-44 0-4 2-11 1-12-5C14 3 28-9 50-9z" fill="#8a4fd6" shade="#5a2c9e" shift={[-2, -4]}>
        <path d="M20 26C24 8 40 0 60-10M80 26C76 10 66 2 54-4" fill="none" stroke="#2dc7be" strokeWidth="6" /><path d="M14 14Q30 10 44-10M86 16Q82 4 70-8" fill="none" stroke="#5a2c9e" strokeWidth="2.2" />
        <g fill="#ffe27a"><path d={burst(29, 5, 3.4, 1.5, 5)} /><path d={burst(73, 9, 3.4, 1.5, 5)} /></g>
      </Toon>
      <path d="M50 8Q42-6 50-15 58-6 50 8z" fill="#5ff5ea" stroke={INK} strokeWidth="2.2" strokeLinejoin="round" />
      <circle cx="50" cy="12" r="10" fill="#ff9ac4" opacity=".4" /><circle cx="50" cy="12" r="6.5" fill="#ffd04a" stroke={INK} strokeWidth="2.2" /><path d="M50 7.5l4 4.5-4 4.5-4-4.5z" fill="#ff3d7f" stroke={INK} strokeWidth="1.3" strokeLinejoin="round" /><path d="M48.5 11l1.5-1.7" stroke="#fff" strokeWidth="1.3" strokeLinecap="round" />
      {/* Kugel */}
      <circle cx="50" cy="75" r="26" fill="#8ffcf0" opacity=".35" />
      <Toon d="M33 90h34l5 8c-10 4-34 4-44 0z" fill="#ffd04a" shade="#c98a1a" shift={[-1, -3]} />
      <Toon d="M50 54a20 20 0 0 1 0 40 20 20 0 0 1 0-40z" fill="#a6fff6" shade="#2fb8c4" shift={[-3, -3]}><circle cx="48" cy="73" r="13" fill="#e9fffc" /><path d="M30 84q10-8 18-3t22-5v20H30z" fill="#5fe3dc" opacity=".6" /></Toon>
      <g transform="translate(50 75) rotate(-8)"><rect x="-8" y="-11" width="16" height="22" rx="2.6" fill="#fff6dd" stroke={INK} strokeWidth="2" /><rect x="-5.4" y="-8.4" width="10.8" height="16.8" rx="1.4" fill="#ff7a4d" />{bombIcon}<path d={burst(6.8, -5.6, 3.4, 1.5, 6)} fill="#ffe45c" /></g>
      <path d="M35 70q2-8 9-11" fill="none" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" /><circle cx="33.8" cy="75.5" r="1.6" fill="#fff" />
      {/* beschwörende Pfoten */}
      <Limb d="M6 98Q6 86 16 81" fill="#6b3fb5" w={10} /><Limb d="M94 98Q94 86 84 81" fill="#6b3fb5" w={10} />
      <Toon d="M12 82c-2-6 1-11 5-10 1-5 7-5 8-1 5-1 7 4 4 8 0 6-4 10-9 10-4 0-7-3-8-7z" fill="#cf7a38" shade="#a3541c" /><Toon d="M88 82c2-6-1-11-5-10-1-5-7-5-8-1-5-1-7 4-4 8 0 6 4 10 9 10 4 0 7-3 8-7z" fill="#cf7a38" shade="#a3541c" />
      <path d="M17 73l1 4M25 72l-.5 4M83 73l-1 4M75 72l.5 4" stroke={INK} strokeWidth="1.6" strokeLinecap="round" />
      <Sparkle x={30} y={58} r={3.5} /><Sparkle x={72} y={57} r={4} /><Sparkle x={2} y={12} r={5} fill="#ffe27a" /><Sparkle x={98} y={8} r={6} /><Sparkle x={103} y={64} r={4} fill="#ffe27a" />
    </>,

    // Sternwarte auf dem Dach
    <>
      <circle cx="56" cy="44" r="50" fill="#063c4a" opacity=".45" />
      <g fill="#fff"><circle cx="20" cy="6" r="1.3" /><circle cx="62" cy="4" r="1.3" /><circle cx="101" cy="52" r="1.3" /><circle cx="78" cy="56" r="1.2" /></g>
      <circle cx="98" cy="4" r="16" fill="#8ffcf0" opacity=".3" /><circle cx="68" cy="8" r="13" fill="#8ffcf0" opacity=".28" /><circle cx="103" cy="38" r="13" fill="#8ffcf0" opacity=".28" />
      <Limb d="M18 82Q4 82 4 68" fill="#fff" w={6} />
      {/* Körper */}
      <Toon d="M14 100c-2-22 8-34 24-34s26 12 24 34z" fill="#fff" shade="#c3cfe0"><path d="M10 70c12-2 18 8 15 20-4 6-10 8-17 8z" fill="#6d5a52" /></Toon>
      {/* Halstuch */}
      <Toon d="M18 70c12 6 28 6 40 0l2 7c-6 4-12 5-17 5l-5 9-6-9c-6 0-12-2-16-5z" fill="#ff5a4d" shade="#b8261f" shift={[-1, -2]} />
      {/* Kopf */}
      <Toon d="M38 18c17 0 26 11 26 27S54 74 38 74 12 61 12 45s9-27 26-27z" fill="#fff" shade="#c3cfe0"><path d="M8 40c10-4 21 0 21 9s-8 13-19 11z" fill="#6d5a52" /><g fill="#6d5a52"><circle cx="50" cy="66" r="1.6" /><circle cx="55" cy="61" r="1.3" /></g></Toon>
      <path d="M20 46l9 3-9 3.5" fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <Blush x={22} y={59} rx={4.5} /><Blush x={54} y={58} rx={4} />
      <path d="M31 63q7 4 14-1c1 7-2 10-7 10s-7-3-7-9z" fill="#7a1f2b" stroke={INK} strokeWidth="2" strokeLinejoin="round" /><path d="M34 69q4-3 8 0-1.5 2.5-4 2.5T34 69z" fill="#ff8fa3" />
      <Nose x={38} y={57} s={1.1} />
      {/* Fliegerhaube */}
      <Toon d="M38 9c19 0 30 12 30 30 0 8 0 16-3 24-2 5-9 5-10-1-1-10 0-18-5-24-8-5-17-5-25 0-5 7-3 15-4 24-1 6-8 6-10 1C8 55 8 47 8 39 8 21 19 9 38 9z" fill="#a9672f" shade="#77421a" shift={[-3, -3]}><path d="M38 8v28" stroke="#77421a" strokeWidth="2.2" /></Toon>
      <path d="M14 60q-1-12 2-20M61 60q2-12-3-21" fill="none" stroke="#ffd9a0" strokeWidth="2" strokeDasharray="3 3.4" strokeLinecap="round" />
      {/* Fliegerbrille auf der Stirn */}
      <path d="M9 32Q38 18 67 32" fill="none" stroke={INK} strokeWidth="8.5" /><path d="M8 32Q38 18 68 32" fill="none" stroke="#4a2c18" strokeWidth="4" />
      {[28, 48].map((x) => (
        <g key={x}><circle cx={x} cy="25" r="8" fill="#9ff3ff" stroke={INK} strokeWidth="6.4" /><circle cx={x} cy="25" r="8" fill="none" stroke="#ffd04a" strokeWidth="2.6" /><path d={`M${x - 4} 26l5-5M${x} 28l3-3`} stroke="#fff" strokeWidth="2" strokeLinecap="round" /></g>
      ))}
      {/* Fernrohr */}
      <g transform="translate(50 49) rotate(-37)">
        <ellipse rx="6" ry="8.5" fill="#38220f" stroke={INK} strokeWidth="2.2" />
        <Toon d="M-2-5.5h9v11h-9z" fill="#5a3a22" shade="#38220f" shift={[0, -3]} />
        <Toon d="M7-5h15V5H7z" fill="#ffd96b" shade="#c98a1a" shift={[0, -4]} />
        <Toon d="M21-7h17V7H21z" fill="#ffd04a" shade="#b97a12" shift={[0, -5]} />
        <Toon d="M36-8.5l14-2.5v22L36 8.5z" fill="#ffd96b" shade="#c98a1a" shift={[0, -6]} />
        <path d="M10-2.5h9M24-4h11M39-5.5l8-1.2" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
        <ellipse cx="50" cy="0" rx="4" ry="11.5" fill="#9ff3ff" stroke={INK} strokeWidth="2.4" /><path d="M49-5q-1 3 0 6" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
      </g>
      <Limb d="M56 82Q74 74 72 44" fill="#fff" w={8} />
      <Toon d="M65 41c-2-6 2-10 7-10s9 3 9 8-3 9-8 9-7-3-8-7z" fill="#fff" shade="#c3cfe0" w={2.3} /><path d="M69 33.5l1.5 4M74.5 33l0 4" stroke={INK} strokeWidth="1.6" strokeLinecap="round" />
      {/* Dach */}
      <Toon d="M-22 112V98L36 84q3-1 6 0l80 18v10z" fill="#e0583f" shade="#a83322" shift={[0, 5]} w={2.6}><g fill="none" stroke="#a83322" strokeWidth="2.2"><path d="M10 92q3 6 7 1 3 6 8 0 3 6 8 0 4 6 9 0 4 6 9 1 3 6 8 2 3 5 8 1 3 5 8 2" /></g></Toon>
      <Limb d="M22 78Q20 84 21 90" fill="#fff" w={8} /><path d="M19.5 90v3.5M23.5 90v3.5" stroke={INK} strokeWidth="1.6" strokeLinecap="round" />
      {/* schwebende Karten */}
      <MiniCard x={99} y={3} turn={16} s={1.15} color="#ff4b3e" /><MiniCard x={69} y={7} turn={-14} s={0.85} color="#ffc21f" /><MiniCard x={104} y={38} turn={10} s={0.85} color="#8a55e0" />
      <Sparkle x={84} y={-3} r={4} fill="#fff3b0" /><Sparkle x={88} y={56} r={5} fill="#fff3b0" /><Sparkle x={2} y={16} r={5} fill="#fff3b0" /><Sparkle x={90} y={78} r={3.5} />
    </>,

    // Professor Schnüffel durchleuchtet den Stapel
    <>
      {rays(12, '#d8fffb', 0.16, 50, 30)}
      {/* Laborkittel */}
      <Toon d="M10 112c0-32 14-50 40-50s40 18 40 50z" fill="#fff" shade="#b9cdd6"><path d="M38 60l12 24 12-24z" fill="#e8b878" /><path d="M50 84v20" stroke="#b9cdd6" strokeWidth="2.2" /></Toon>
      <path d="M37 63l13 21 13-21M37 63l-7 10 8 1-1 6 13 4M63 63l7 10-8 1 1 6-13 4" fill="none" stroke={INK} strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" />
      {/* Strahlen, hinter dem Kopf hervor */}
      <path d="M24 34L3 98h52L44 34zM56 34L45 98h52L76 34z" fill="#7ffbee" opacity=".4" />
      <path d="M25 42L5 94M46 66l7 28M54 66l-7 28M75 42l20 52" fill="none" stroke="#e9fffc" strokeWidth="2.6" strokeLinecap="round" strokeDasharray=".1 5" />
      {/* Ohren und Kopf */}
      <Toon d="M25 20C11 16 1 26 2 42c1 10 11 12 16 5 5-7 8-15 10-23z" fill="#8a5a34" shade="#613a1c" /><Toon d="M75 20c14-4 24 6 23 22-1 10-11 12-16 5-5-7-8-15-10-23z" fill="#8a5a34" shade="#613a1c" />
      <Toon d="M50 4c20 0 31 12 31 29S69 64 50 64 19 50 19 33 30 4 50 4z" fill="#f3c98a" shade="#cf9a54"><ellipse cx="50" cy="52" rx="21" ry="15" fill="#fff6e2" /></Toon>
      {/* Forschertolle */}
      <Toon d="M38 9C30 6 28-2 31-7c4 1 7 4 8 7 0-6 4-11 9-13 2 4 2 8 1 11 4-5 10-7 15-5-1 5-4 8-7 10 4-1 8 0 10 3-7 5-20 7-29-6z" fill="#8a5a34" shade="#613a1c" shift={[-1, -2]} />
      <path d="M37 51q13 7 26 0c0 9-5 13-13 13s-13-4-13-13z" fill="#7a1f2b" stroke={INK} strokeWidth="2.2" strokeLinejoin="round" /><path d="M46 53.5l4 .6v4l-3.6-.5zM50.5 54.1l4-.6-.4 4.1-3.6.5z" fill="#fff" stroke={INK} strokeWidth="1.3" strokeLinejoin="round" />
      <path d="M43 61q7-4 14 0-3 2.5-7 2.5T43 61z" fill="#ff8fa3" />
      <Nose x={50} y={47} s={1.05} />
      {/* Röntgenbrille */}
      <path d="M17 28q33-8 66 0" fill="none" stroke={INK} strokeWidth="9" /><path d="M16 28q34-8 68 0" fill="none" stroke="#454d63" strokeWidth="4.6" />
      <circle cx="33" cy="30" r="20" fill="#5ff5ea" opacity=".35" /><circle cx="67" cy="30" r="20" fill="#5ff5ea" opacity=".35" />
      <path d="M44 28h12" stroke={INK} strokeWidth="9" /><path d="M44 28h12" stroke="#8b93a6" strokeWidth="4.6" />
      {[33, 67].map((x) => (
        <g key={x}>
          <Toon d={`M${x} 14.5a15.5 15.5 0 0 1 0 31 15.5 15.5 0 0 1 0-31z`} fill="#c3ccd8" shade="#6d7690" shift={[-2, -2]} />
          <circle cx={x} cy="30" r="11" fill="#1fe0e6" stroke={INK} strokeWidth="2.2" /><circle cx={x} cy="31" r="7" fill="#a6fff6" /><circle cx={x} cy="31.5" r="3" fill={INK} />
          <path d={`M${x - 7} 28q1-5 6-6`} fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
          <g fill="#454d63"><circle cx={x - 13.2} cy="30" r="1.1" /><circle cx={x + 13.2} cy="30" r="1.1" /><circle cx={x} cy="16.9" r="1.1" /></g>
        </g>
      ))}
      <path d="M85 26q8-3 8-14" fill="none" stroke={INK} strokeWidth="4.6" strokeLinecap="round" /><path d="M85 26q8-3 8-14" fill="none" stroke="#8b93a6" strokeWidth="1.7" strokeLinecap="round" /><circle cx="93" cy="9" r="4.4" fill="#ff4b3e" stroke={INK} strokeWidth="2" /><path d="M100 3l3-3M102 10l4 1M91 0v-4" stroke="#ffe27a" strokeWidth="2.2" strokeLinecap="round" />
      {/* durchsichtige Karten mit Innenleben */}
      {[{ x: 17, y: 82, turn: -9, tint: '#ff7a6d' }, { x: 50, y: 83, turn: 0, tint: '#7ffbee' }, { x: 83, y: 82, turn: 9, tint: '#ffd84d' }].map(({ x, y, turn, tint }, i) => (
        <g key={x} transform={`translate(${x} ${y}) rotate(${turn})`}>
          <rect x="-11.5" y="-15" width="23" height="30" rx="3.6" fill="#063c4a" opacity=".62" /><rect x="-11.5" y="-15" width="23" height="30" rx="3.6" fill={tint} fillOpacity=".34" stroke={INK} strokeWidth="4.6" /><rect x="-11.5" y="-15" width="23" height="30" rx="3.6" fill="none" stroke="#dffffb" strokeWidth="1.9" />
          <g fill="#f4fffd" transform="scale(1.25)">
            {i === 0 && <><circle cy="1.5" r="4.8" /><path d="M2.6-2.6q.6-4 4-3.6" fill="none" stroke="#f4fffd" strokeWidth="1.7" strokeLinecap="round" /><path d={burst(7, -6.5, 2.8, 1.2, 6)} fill="#ffe45c" /></>}
            {i === 1 && <path d="M-3.5-1.5c-.6-3-4.5-2-3.8.4-2.5.6-2 3.6 0 3.6.6 2.5 3.8 2 3.8-.5h7c0 2.5 3.2 3 3.8.5 2 0 2.5-3 0-3.6.7-2.4-3.2-3.4-3.8-.4z" transform="rotate(-40)" />}
            {i === 2 && <><ellipse cy="3" rx="4" ry="3.3" /><circle cx="-4.5" cy="-1.8" r="1.8" /><circle cy="-4" r="1.9" /><circle cx="4.5" cy="-1.8" r="1.8" /></>}
          </g>
          <path d="M-8-8q0-3 3-3" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
        </g>
      ))}
      <Sparkle x={3} y={6} r={5} /><Sparkle x={34} y={67} r={3} /><Sparkle x={67} y={66} r={3.5} /><Sparkle x={101} y={58} r={4} />
    </>,

    // Schwebender Yogi mit drittem Auge
    <>
      {rays(16, '#fff3b0', 0.17, 50, 18)}
      <circle cx="50" cy="48" r="45" fill="#8ffcf0" opacity=".2" /><circle cx="50" cy="48" r="36" fill="#8ffcf0" opacity=".22" />
      <ellipse cx="50" cy="97" rx="26" ry="2.8" fill="#063c4a" opacity=".5" />
      {/* Umlaufbahn der Karten */}
      <ellipse cx="50" cy="45" rx="53" ry="34" fill="none" stroke="#fff3b0" strokeWidth="2.6" strokeLinecap="round" strokeDasharray="7 6" transform="rotate(-8 50 45)" />
      <Limb d="M70 80Q90 82 90 66 90 56 80 58" fill="#7787a8" w={8} />
      {/* Rumpf */}
      <Toon d="M50 50c16 0 23 12 23 24s-8 16-23 16-23-4-23-16 7-24 23-24z" fill="#7787a8" shade="#55637f"><ellipse cx="50" cy="76" rx="14" ry="19" fill="#fff" /></Toon>
      {/* Schneidersitz */}
      <Toon d="M30 72c-14 0-23 6-22 12 1 7 14 8 26 7l22-3c4-1 4-8-1-8z" fill="#7787a8" shade="#55637f" shift={[-1, -3]} /><Toon d="M70 72c14 0 23 6 22 12-1 7-14 8-26 7l-22-3c-4-1-4-8 1-8z" fill="#7787a8" shade="#55637f" shift={[-1, -3]} />
      <Toon d="M37 86c0-5 6-6 11-5s8 3 7 7-6 5-11 4-7-2-7-6z" fill="#fff" shade="#c3cfe0" w={2.2} /><Toon d="M66 83c-1-4-6-5-10-3s-6 4-4 7 5 4 9 2 6-3 5-6z" fill="#fff" shade="#c3cfe0" w={2.2} />
      {/* Arme, Pfoten ruhen auf den Knien */}
      <Limb d="M31 62Q19 66 16 76" fill="#7787a8" w={8} /><Limb d="M69 62Q81 66 84 76" fill="#7787a8" w={8} />
      <Toon d="M9 78c0-5 4-7 8-7s7 2 7 7-3 6-7 6-8-1-8-6z" fill="#fff" shade="#c3cfe0" w={2.2} /><Toon d="M91 78c0-5-4-7-8-7s-7 2-7 7 3 6 7 6 8-1 8-6z" fill="#fff" shade="#c3cfe0" w={2.2} />
      <path d="M14.5 74v3.5M18.5 74v3.5M81.5 74v3.5M85.5 74v3.5" stroke={INK} strokeWidth="1.6" strokeLinecap="round" />
      {/* Gebetskette */}
      {Array.from({ length: 9 }, (_, i) => {
        const a = Math.PI * (0.08 + (i * 0.84) / 8);
        return <circle key={i} cx={50 + 19 * Math.cos(a)} cy={58 + 13 * Math.sin(a)} r={i === 4 ? 3.8 : 2.8} fill={i === 4 ? '#ffd84d' : '#e0583f'} stroke={INK} strokeWidth="1.7" />;
      })}
      {/* Kopf */}
      <Toon d="M23 28C16 10 18-2 24-4c9 2 18 11 22 20z" fill="#7787a8" shade="#55637f"><path d="M27 21C23 11 23 4 25 2c6 3 11 8 14 14z" fill="#ffb3b8" /></Toon><Toon d="M77 28C84 10 82-2 76-4c-9 2-18 11-22 20z" fill="#7787a8" shade="#55637f"><path d="M73 21c4-10 4-17 2-19-6 3-11 8-14 14z" fill="#ffb3b8" /></Toon>
      <Toon d="M50 8c19 0 30 11 32 25 2 6 5 8 3 12-1 3-4 4-4 6C76 60 64 65 50 65S24 60 19 51c0-2-3-3-4-6-2-4 1-6 3-12C20 19 31 8 50 8z" fill="#7787a8" shade="#55637f">
        <path d="M50 30c3-6 8-10 15-9 9 1 15 9 21 22 2 16-16 26-36 26S12 59 14 43c6-13 12-21 21-22 7-1 12 3 15 9z" fill="#fff" />
      </Toon>
      <path d="M28 38q6.5 6 13 0M59 38q6.5 6 13 0" fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round" /><path d="M28.5 41.5l-2 2M34.5 43v2.8M71.5 41.5l2 2M65.5 43v2.8" stroke={INK} strokeWidth="1.7" strokeLinecap="round" />
      <path d="M30 28q5-3 9-1M70 28q-5-3-9-1" fill="none" stroke="#55637f" strokeWidth="3" strokeLinecap="round" />
      <Blush x={27} y={50} rx={4.5} /><Blush x={73} y={50} rx={4.5} />
      <Nose x={50} y={47} s={1} /><path d="M50 51v2.5M41 53.5q4.5 4.5 9 0 4.5 4.5 9 0" fill="none" stroke={INK} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      {/* drittes Auge */}
      <circle cx="50" cy="19" r="15" fill="#fff3a0" opacity=".4" /><path d={burst(50, 19, 14, 7.5, 10)} fill="#ffe45c" opacity=".95" />
      <path d="M39.5 19Q50 8.5 60.5 19 50 29.5 39.5 19z" fill="#eafffd" stroke={INK} strokeWidth="2.2" strokeLinejoin="round" /><circle cx="50" cy="19" r="4.6" fill="#1fc9d6" stroke={INK} strokeWidth="1.5" /><circle cx="50" cy="19" r="1.9" fill={INK} /><circle cx="48.5" cy="17.3" r="1.3" fill="#fff" />
      {/* Schwebeluft und kreisende Karten */}
      <path d="M36 95q-3 2-7 2M64 95q3 2 7 2M44 95.5q-1 2-3 3M56 95.5q1 2 3 3" fill="none" stroke="#e9fffc" strokeWidth="2" strokeLinecap="round" opacity=".8" />
      <circle cx="-1" cy="62" r="13" fill="#8ffcf0" opacity=".35" /><circle cx="101" cy="42" r="13" fill="#8ffcf0" opacity=".35" />
      <MiniCard x={-1} y={62} turn={-14} s={1.05} color="#ff4b3e" /><MiniCard x={101} y={42} turn={14} s={1.05} color="#ffc21f" /><MiniCard x={8} y={22} turn={-8} s={0.8} color="#8a55e0" />
      <Sparkle x={94} y={14} r={5} /><Sparkle x={4} y={92} r={4} fill="#fff3b0" /><Sparkle x={97} y={90} r={5} fill="#fff3b0" />
    </>,
  ],
};
