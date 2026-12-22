import type { ReactNode } from 'react';
import { Blush, burst, cloud, DefusedBomb, Heart, INK, Limb, Nose, rays, Sole, Sparkle, Toon } from './artPrimitives';
import type { BarkCardKind } from './types';

// Zusätzliche Motive für Bumm, Entschärfen, Nö und Angriff. Gleicher Strich und
// gleiches Raster wie in BarkCardArt, unten endet alles am Namensband (y = 100).

// ---------- Kleine Helfer ----------

// Glubschauge, dx/dy verschiebt die Pupille
const eye = (x: number, y: number, rx: number, ry: number, pupil: number, dx = 0, dy = 0, white = '#fff') => (
  <>
    <ellipse cx={x} cy={y} rx={rx} ry={ry} fill={white} stroke={INK} strokeWidth="2.2" />
    <circle cx={x + dx} cy={y + dy} r={pupil} fill={INK} />
    <circle cx={x + dx - pupil * 0.35} cy={y + dy - pupil * 0.38} r={pupil * 0.38} fill="#fff" />
  </>
);

// Zwei Lefzen, Nase sitzt oben in der Mitte
const muzzle = (x: number, y: number, s = 1, fill = '#fff', shade = '#e3d3c4') => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <Toon d="M0 0c-9-3-19 3-18 9 1 7 12 8 18 3 6 5 17 4 18-3 1-6-9-12-18-9z" fill={fill} shade={shade} shift={[-1, -2]} w={2.2 / s} />
    <g fill={INK}><circle cx="-11" cy="9" r="1" /><circle cx="-8" cy="6.5" r="1" /><circle cx="11" cy="9" r="1" /><circle cx="8" cy="6.5" r="1" /></g>
  </g>
);

const spark = (x: number, y: number, r: number) => (
  <>
    <path d={burst(x, y, r, r * 0.46, 8)} fill="#ff7a1a" stroke={INK} strokeWidth="1.8" strokeLinejoin="round" />
    <path d={burst(x, y, r * 0.64, r * 0.31, 8)} fill="#fff3a0" />
  </>
);

// Lunte oder Kabel: dünne Linie mit Kontur
const cord = (d: string, color = '#e9c48c', w = 3) => (
  <g fill="none" strokeLinecap="round" strokeLinejoin="round">
    <path d={d} stroke={INK} strokeWidth={w + 3.5} /><path d={d} stroke={color} strokeWidth={w} />
  </g>
);

// Zornesader
const vein = (x: number, y: number, s = 1) => (
  <g transform={`translate(${x} ${y}) scale(${s})`} fill="none" strokeLinecap="round" strokeLinejoin="round">
    {([[INK, 6], ['#ff3b3b', 3]] as const).map(([c, w]) => (
      <path key={c} d="M-7-2q5 0 5-5M2-7q0 5 5 5M7 3q-5 0-5 5M-2 8q0-5-5-5" stroke={c} strokeWidth={w} />
    ))}
  </g>
);

// Wütender Chihuahua (Raster um 0/0), zwei davon ergeben den Doppelbiss
const rageChihuahua = (fill: string, shade: string, light: string) => (
  <>
    <Toon d="M-15 26c-4 12-4 24 0 32h30c4-8 4-20 0-32z" fill={fill} shade={shade}><path d="M-8 24h16l2 40h-20z" fill={light} /></Toon>
    <Toon d="M-12-12C-20-32-34-42-40-36c-4 12 4 28 20 36z" fill={fill} shade={shade}><path d="M-16-10c-6-14-14-22-20-22-1 9 6 20 16 26z" fill="#ff9fa8" /></Toon>
    <Toon d="M12-12C18-32 30-42 36-36c4 12-2 28-16 36z" fill={fill} shade={shade}><path d="M16-10c5-14 11-22 16-22 1 9-4 20-12 26z" fill="#ff9fa8" /></Toon>
    <Toon d="M-15 16c0 16 5 24 15 24s15-8 15-24z" fill={light} shade={shade} />
    <Toon d="M0-23c17 0 25 10 25 22 0 10-6 17-12 19h-26c-6-2-12-9-12-19 0-12 8-22 25-22z" fill={fill} shade={shade} />
    <path d="M-15 13h30c2 14-4 23-15 23s-17-9-15-23z" fill="#6b1420" stroke={INK} strokeWidth="2.4" strokeLinejoin="round" />
    <path d="M-9 31c1-7 5-8 9-6 4-2 8-1 9 6-3 3-5 4-9 4s-7-1-9-4z" fill="#ff7f93" />
    <path d="M-11 33l3-9 4 11zM11 33l-3-9-4 11z" fill="#fff" stroke={INK} strokeWidth="1.7" strokeLinejoin="round" />
    <Toon d="M0 5c-9-3-18 2-17 9 1 5 7 6 11 4h12c4 2 10 1 11-4 1-7-8-12-17-9z" fill={light} shade={shade} shift={[-1, -2]} w={2.2} />
    <path d="M-14 17l4 14 5-13zM14 17l-4 14-5-13z" fill="#fff" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
    <path d="M-4 18l2 5 2-5 2 5 2-5" fill="#fff" stroke={INK} strokeWidth="1.5" strokeLinejoin="round" />
    <Nose x={0} y={7} s={0.8} />
    {eye(-11, -5, 9.5, 10, 2.6, 2.5, 1.5)}
    {eye(11, -6, 10, 10.5, 2.6, -2.5, 1.5)}
    <path d="M-19-7l4 2M-18-1l4-1M20-8l-4 2M19-2l-4 0" stroke="#ff4b3e" strokeWidth="1.4" strokeLinecap="round" />
    <path d="M-23-18l17 8M23-19L6-11" stroke={INK} strokeWidth="6" strokeLinecap="round" />
  </>
);

// Boxhandschuh von vorn (Knöchel zum Betrachter): der Daumen sitzt HINTER der
// Schlagfläche auf der Innenseite, sodass kein Daumenansatz vorn aufliegt.
const boxGlove = (flip: boolean) => (
  <>
    <Toon d="M-12 14l-2 15q14 5 28 0l-2-15z" fill="#2f4694" shade="#1b2a60" shift={[flip ? 3 : -3, -1]} /><path d="M-12.6 24.5q12.6 4.4 25.2 0" fill="none" stroke="#ffd04a" strokeWidth="3" />
    <Toon d="M16-4C27-4 29 7 22 14 16 19 8 18 6 12z" fill="#d91b32" shade="#8f0d22" shift={[flip ? 2 : -2, -2]} />
    <Toon d="M-20 2C-23-14-13-22 2-22 17-22 23-13 21 0 20 10 16 17 11 19Q0 22-11 19C-16 16-19 10-20 2z" fill="#ff2f42" shade="#b3122b" shift={[flip ? 4 : -4, -4]} />
    <path d="M-13-5Q-12-14-3-16" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" /><circle cx="4" cy="-16.5" r="1.9" fill="#fff" />
  </>
);

// Kleines offenes Lächeln direkt unter der Nase (Raster um die Mitte der Lefzen)
const smile = (x: number, y: number, s = 1) => (
  <g transform={`translate(${x} ${y}) scale(${s})`} strokeLinecap="round" strokeLinejoin="round">
    <path d="M-6.5 1.5Q0 4 6.5 1.5C6.5 8 4 11.5 0 11.5S-6.5 8-6.5 1.5z" fill="#7a1f2b" stroke={INK} strokeWidth="2.2" />
    <path d="M-3.9 8.4Q0 4.4 3.9 8.4 2.4 10.4 0 10.4T-3.9 8.4z" fill="#ff8fa3" />
    <path d="M-10.5-.5Q-6 4.5 0 0 6 4.5 10.5-.5" fill="none" stroke={INK} strokeWidth="2.4" />
  </g>
);

// Kleine Musiknote mit Kontur, pair verbindet zwei Noten mit einem Balken (Raster um 0/0)
const note = (x: number, y: number, s = 1, pair = false, turn = 0) => (
  <g transform={`translate(${x} ${y}) rotate(${turn}) scale(${s})`} strokeLinecap="round" strokeLinejoin="round">
    {([[INK, 6.6], ['#ffd84d', 2.6]] as const).map(([c, w]) => (
      <g key={c} stroke={c} strokeWidth={w}>
        <path d={pair ? 'M-5 6V-7L8-9V4M-5-4.5L8-6.5' : 'M0 6V-9Q2-4 7-2'} fill="none" />
        <ellipse cx={pair ? -7.5 : -2.5} cy="6.5" rx="2.6" ry="1.8" fill={c} />
        {pair && <ellipse cx="5.5" cy="4.5" rx="2.6" ry="1.8" fill={c} />}
      </g>
    ))}
  </g>
);

// ---------- Die Motive ----------

export const ART_PACK_A: Partial<Record<BarkCardKind, ReactNode[]>> = {
  boom: [
    // Golden Retriever apportiert stolz eine brennende Stange Dynamit
    <>
      {rays(12, '#ffe27a', 0.3)}
      <path d={burst(50, 46, 53, 40, 14)} fill="#ff9d2e" />
      <path d={burst(50, 46, 44, 33, 14)} fill="#ffe066" />
      <path d={cloud(4, 92, 12, 7, 8)} fill="#ffe9c9" stroke={INK} strokeWidth="2.2" /><path d={cloud(96, 92, 12, 7, 8)} fill="#ffe9c9" stroke={INK} strokeWidth="2.2" />
      <Toon d="M34 62C24 72 24 92 32 104H68C76 92 76 72 66 62z" fill="#f7b84b" shade="#d08524">
        <path d="M36 74l5 5 4-3 5 5 5-5 4 3 5-5v30H36z" fill="#fff0c8" />
      </Toon>
      <Limb d="M66 76Q76 82 74 92" fill="#f7b84b" w={11} />
      <path d="M71 92v4M76 92v4" stroke={INK} strokeWidth="1.7" strokeLinecap="round" />
      <Toon d="M32 14C22 0 4-4-4 6c-5 9 5 19 16 21 7 1 12 2 15 1z" fill="#d9882c" shade="#a85f17" />
      <Toon d="M68 14C78 0 96-4 104 6c5 9-5 19-16 21-7 1-12 2-15 1z" fill="#d9882c" shade="#a85f17" />
      <path d="M32 66c0 15 7 23 18 23s18-8 18-23z" fill="#7a1f2b" stroke={INK} strokeWidth="2.4" strokeLinejoin="round" />
      <path d="M38 80c1-6 7-8 12-5 5-3 11-1 12 5-2 5-7 8-12 8s-10-3-12-8z" fill="#ff8fa3" />
      <Toon d="M50 3c20 0 31 13 31 29 0 17-12 28-31 28S19 49 19 32C19 16 30 3 50 3z" fill="#f7b84b" shade="#d08524">
        <path d="M50 30c10 0 24 4 24 18S62 66 50 66 26 62 26 48s14-18 24-18z" fill="#fff0c8" />
      </Toon>
      <path d="M41 6C39-2 44-8 51-9c-2 4 0 6 6 4 0 5-2 9-5 11-4-1-8-1-11 0z" fill="#f7b84b" stroke={INK} strokeWidth="2.2" strokeLinejoin="round" />
      {/* Dynamitbündel quer im Maul */}
      <g transform="rotate(-5 50 60)">
        {cord('M92 55Q98 56 98 46M92 62Q102 62 98 46M92 69Q106 66 98 46', '#e9c48c', 2.2)}
        {[51, 58.4, 65.8].map((y, i) => (
          <g key={y}>
            <rect x={6 + (i % 2) * 2} y={y} width="86" height="8.4" rx="2.6" fill="#ef3b2d" stroke={INK} strokeWidth="2.2" />
            <path d={`M${11 + (i % 2) * 2} ${y + 2.6}h76`} stroke="#ff9a86" strokeWidth="1.8" strokeLinecap="round" />
          </g>
        ))}
        <rect x="74" y="49" width="7" height="27" rx="2" fill="#3a3d4a" stroke={INK} strokeWidth="2.2" />
        <rect x="9" y="53" width="21" height="19" rx="1.6" fill="#fff6dd" stroke={INK} strokeWidth="2" />
        <path d="M11.5 57.5h5M14 57.5v10M17.7 67.5v-10l4 10v-10M23 57.5h5M25.5 57.5v10" fill="none" stroke="#d8261c" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      <path d="M41 53h18l-1.4 9c0 2-7 2-7.4 0L50 58l-.4 4c-.4 2-7 2-7.4 0z" fill="#fff" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
      {muzzle(50, 41, 1.15, '#fff0c8', '#e6c489')}
      {eye(38, 25, 9, 11, 6.4, 1, 1)}
      {eye(62, 25, 9, 11, 6.4, -1, 1)}
      <circle cx="41" cy="29.5" r="1.4" fill="#fff" /><circle cx="63.5" cy="29.5" r="1.4" fill="#fff" />
      <path d="M29 11q6-4 11-1M60 10q6-3 11 1" fill="none" stroke="#a85f17" strokeWidth="3.4" strokeLinecap="round" />
      <Nose x={50} y={43} s={1.1} />
      <Blush x={26} y={41} rx={4.5} /><Blush x={74} y={41} rx={4.5} />
      {spark(97, 40, 13)}
      <path d="M86 28l-4-5M98 22v-6M110 30l4-4M112 48l4 3" stroke="#fff3a0" strokeWidth="2.6" strokeLinecap="round" />
      <Limb d="M36 78Q26 80 24 86" fill="#f7b84b" w={11} />
      <Sole x={23} y={86} s={1.05} turn={-10} fill="#fff0c8" shade="#e0b468" />
    </>,

    // Chihuahua, auf eine Feuerwerksrakete geschnallt
    <>
      {rays(12, '#ffe27a', 0.26, 20, 92)}
      <Sparkle x={8} y={-4} r={5} fill="#fff3b0" /><Sparkle x={70} y={2} r={6} fill="#fff3b0" /><Sparkle x={106} y={66} r={6} fill="#fff3b0" /><Sparkle x={84} y={84} r={4.5} fill="#fff3b0" /><Sparkle x={60} y={92} r={3.5} fill="#fff3b0" />
      <Toon d={cloud(6, 92, 15, 10, 9)} fill="#fff1dc" shade="#f0b27a" /><Toon d={cloud(32, 97, 14, 8, 8)} fill="#fff1dc" shade="#f0b27a" />
      <g transform="translate(17 -2) scale(.84) rotate(-42 50 55)">
        <path d="M100 48h14M106 58h10M98 90h16M88 98h12" stroke="#fff" strokeWidth="2.8" strokeLinecap="round" opacity=".75" />
        {/* Abgasstrahl */}
        <Toon d="M14 56C4 44-8 46-12 54c-8-4-18-2-26 4 6 1 9 3 9 6-8 0-15 3-19 8 8 0 13 2 15 6 6 4 14 4 20 1 6 8 18 8 27 1z" fill="#ff8a1f" shade="#e2451a" shift={[0, -3]} />
        <path d="M14 60C0 54-12 60-26 69-12 78 0 84 14 78z" fill="#ffd84d" /><path d="M14 64C4 61-6 64-13 69-6 74 4 77 14 74z" fill="#fffbe0" />
        <Toon d="M32 58L10 40l-2 18z" fill="#e8374f" shade="#a81b34" />
        {/* Hund sitzt rittlings */}
        <Limb d="M30 54Q18 52 14 40" fill="#e9b06c" w={5} />
        <Toon d="M27 64C24 48 30 36 42 36s18 12 15 28z" fill="#e9b06c" shade="#bf7d3c"><path d="M42 40c8 2 12 12 10 26H36c0-12 0-20 6-26z" fill="#fff1dc" /></Toon>
        <path d="M13 58h68v22H13z" fill="#fff6e6" stroke={INK} strokeWidth="2.6" strokeLinejoin="round" />
        <path d="M20 59h8v20h-8zM34 59h6v20h-6z" fill="#e8374f" /><path d="M14.5 73h65v5.6h-65z" fill={INK} opacity=".16" />
        <Toon d="M80 56c14 1 24 7 28 13-4 6-14 12-28 13z" fill="#e8374f" shade="#a81b34" shift={[-1, -5]} />
        <path d="M88 62q6 1 10 4" fill="none" stroke="#ff9aa6" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M54 74l2.5-10 2.5 10M55 71h3M66.4 65.5q-4.4-3-4.4 3.5t4.4 3.5M68.8 74v-10l2.2 5 2.2-5v10M79 64h-3.2v10h3.2M75.8 69h2.6" fill="none" stroke="#c41f3a" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
        <Toon d="M34 78L12 98l0-20z" fill="#e8374f" shade="#a81b34" />
        <Limb d="M42 60Q48 66 45 75" fill="#e9b06c" w={8} /><path d="M43 76v3M47 76v3" stroke={INK} strokeWidth="1.5" strokeLinecap="round" />
        {cord('M29 51q13 7 27 0', '#6d7690', 4)}
        <rect x="38" y="50" width="9" height="8" rx="1.8" fill="#ffd84d" stroke={INK} strokeWidth="2" />
        <Limb d="M52 47Q62 48 64 55" fill="#e9b06c" w={7} />
        {/* Kopf, die Ohren flattern im Fahrtwind */}
        <g transform="translate(45 21) rotate(28)">
          <Toon d="M-10-14C-20-30-36-36-44-28c-2 12 10 26 24 30z" fill="#e9b06c" shade="#bf7d3c"><path d="M-14-11C-22-23-32-28-39-25c0 8 9 18 19 21z" fill="#ff9fa8" /></Toon>
          <Toon d="M6-16C2-34 10-48 22-46c8 10 6 28-4 38z" fill="#e9b06c" shade="#bf7d3c"><path d="M9-16C7-30 13-41 20-40c4 9 2 20-5 28z" fill="#ff9fa8" /></Toon>
          <Toon d="M0-21c17 0 25 10 25 21 0 9-6 13-12 17-3 4-8 6-13 6s-10-2-13-6c-6-4-12-8-12-17 0-11 8-21 25-21z" fill="#e9b06c" shade="#bf7d3c"><path d="M0-24c3 8 3 16 6 22s12 10 8 24h-28c-4-14 5-18 8-24s3-14 6-22z" fill="#fff1dc" /></Toon>
          <path d="M-10 11q10-5 20 0c1 8-4 11-10 11s-11-3-10-11z" fill="#7a1f2b" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
          <path d="M-8 11h16l-1 3h-14z" fill="#fff" /><path d="M-5 19q5-5 10 0-2 2-5 2t-5-2z" fill="#ff8fa3" />
          {eye(-11.5, -3, 10.5, 11.5, 3, 1.5, 0)}
          {eye(11.5, -3, 11, 12, 3.2, -1, 0)}
          <Nose x={0} y={8} s={0.7} />
        </g>
      </g>
    </>,

    // Struppiger Terrier springt mit Streichholz aus einer glühenden Bombe
    <>
      {rays(12, '#ffe27a', 0.3)}
      <path d={burst(50, 44, 54, 38, 12)} fill="#ff9d2e" /><path d={burst(50, 44, 44, 31, 12)} fill="#ffe066" />
      {cord('M22 62Q4 62 5 48')}
      <Toon d="M50 45c20 0 34 12 34 27S70 97 50 97 16 87 16 72s14-27 34-27z" fill="#3b3e4c" shade="#1b1c26" shift={[-4, -5]}>
        <ellipse cx="50" cy="104" rx="40" ry="23" fill="#e5402a" /><ellipse cx="50" cy="106" rx="30" ry="17" fill="#ff9d2e" />
        <path d="M14 76l12-3 6 7 9-5 6 8 10-7 7 6 8-8 14 3M41 75l-2-9M64 82l3 10M72 74l-1-8M32 80l-3 9M50 83l-2 9" fill="none" stroke="#8f1414" strokeWidth="5.4" strokeLinejoin="round" strokeLinecap="round" />
        <path d="M14 76l12-3 6 7 9-5 6 8 10-7 7 6 8-8 14 3M41 75l-2-9M64 82l3 10M72 74l-1-8M32 80l-3 9M50 83l-2 9" fill="none" stroke="#ffd84d" strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round" />
      </Toon>
      <ellipse cx="24" cy="66" rx="5" ry="3" fill="#fff" opacity=".85" transform="rotate(-48 24 66)" />
      <ellipse cx="50" cy="51" rx="27" ry="8" fill="#5c6478" stroke={INK} strokeWidth="2.6" /><ellipse cx="50" cy="49" rx="21" ry="5" fill="#1b0c10" />
      {/* Ohren, Kopf und Bart */}
      <Toon d="M27 20C20 8 10 6 6 12c-3 7 3 13 8 13 0 3 4 6 10 6z" fill="#7f8794" shade="#555d6b" />
      <Toon d="M73 20c7-12 17-14 21-8 3 7-3 13-8 13 0 3-4 6-10 6z" fill="#7f8794" shade="#555d6b" />
      <Toon d="M50 0c16 0 24 7 26 17l5 1-3 6 5 5-5 4 3 7-7 0-1 7-7-1-4 6H38l-4-6-7 1-1-7-7 0 3-7-5-4 5-5-3-6 5-1C26 7 34 0 50 0z" fill="#d5dae2" shade="#98a1b0" />
      <Toon d="M50 33c-9-4-19-1-20 6l-5 5 6 2-1 6 7-1 3 5 5-3 5 5 5-5 5 3 3-5 7 1-1-6 6-2-5-5c-1-7-11-10-20-6z" fill="#fff" shade="#cdd3dd" shift={[-1, -2]} />
      <path d="M39 40q11 6 22 0c0 9-5 12-11 12s-11-3-11-12z" fill="#7a1f2b" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
      <path d="M50 47c4-2 8 0 8 2l3 7c0 5-8 5-9 1z" fill="#ff8fa3" stroke={INK} strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M44 42h6v4h-6z" fill="#fff" stroke={INK} strokeWidth="1.5" strokeLinejoin="round" />
      {eye(39, 24, 9.5, 10.5, 3, 3, -1)}
      {eye(61, 23, 10.5, 11.5, 5.6, -2, 1)}
      <Nose x={50} y={36} s={1.05} />
      <path d="M26 17l2-7 5 3 3-6 4 5 6-2-1 7q-8-5-19 0zM54 14l0-7 6 3 4-6 3 6 6-2 1 8q-10-6-20-2z" fill="#6d7583" stroke={INK} strokeWidth="1.8" strokeLinejoin="round" />
      {/* viel zu kleiner Helm */}
      <g transform="translate(9 -2) rotate(-10 48 0) scale(.86)">
        <Toon d="M34 5C34-8 40-14 49-14S64-8 64 5z" fill="#7da144" shade="#4f6b26" /><path d="M29 5h40" stroke={INK} strokeWidth="7" strokeLinecap="round" /><path d="M29.5 5h39" stroke="#5f7f31" strokeWidth="3" strokeLinecap="round" />
        <path d={burst(49, -4, 5, 2.2, 5)} fill="#ffe13d" />
      </g>
      {/* Pfoten am Rand, eine hält das Streichholz */}
      <Toon d="M21 53c-1-7 4-10 9-10s9 4 8 10-4 7-8 7-8-2-9-7z" fill="#cfd4dc" shade="#939cab" /><path d="M27 54v4M32 54v4" stroke={INK} strokeWidth="1.7" strokeLinecap="round" />
      <Limb d="M72 54Q86 56 90 40" fill="#cfd4dc" w={8} />
      <path d="M88 42l6-26" stroke={INK} strokeWidth="6" strokeLinecap="round" /><path d="M88 42l6-26" stroke="#f0c987" strokeWidth="2.8" strokeLinecap="round" />
      <Toon d="M96-8c1 8 9 11 7 20-1 6-6 8-10 7-6-1-8-7-6-12 2-4 3-3 4-6 2-3 4-4 5-9z" fill="#ff8a1f" shade="#e2451a" shift={[-2, 0]} /><path d="M95 5c1 4 4 5 3 8-1 3-6 3-6-1 0-3 2-4 3-7z" fill="#fff3a0" />
      <Toon d="M83 41c-1-6 4-8 8-7s7 4 6 9-4 6-7 6-6-3-7-8z" fill="#cfd4dc" shade="#939cab" /><path d="M86 41l6 1M87 45l5 1" stroke={INK} strokeWidth="1.6" strokeLinecap="round" />
      {spark(5, 42, 11)}
      <path d="M-7 32l-4-4M5 27v-5M-9 46h-4" stroke="#fff3a0" strokeWidth="2.6" strokeLinecap="round" />
    </>,
  ],

  // Fünf verschiedene Gags, in jedem steckt dieselbe schlichte Bombe mitten im Geschehen
  defuse: [
    // Therapiestunde: Dackel hört zu, die Bombe liegt auf der Couch
    <>
      {rays(12, '#fff', 0.12, 40, 50)}
      <path d="M-20 87h140v20H-20z" fill="#0b5a35" opacity=".55" />
      {/* gerahmtes Diplom an der Wand */}
      <g transform="translate(26 -1) rotate(-3)">
        <path d="M-15-9h30v18h-30z" fill="#fff6dd" stroke={INK} strokeWidth="6.5" strokeLinejoin="round" /><path d="M-15-9h30v18h-30z" fill="none" stroke="#e0a04a" strokeWidth="2.6" strokeLinejoin="round" />
        <path d="M-9-3H9M-9 2H1" stroke="#a89878" strokeWidth="2" strokeLinecap="round" /><circle cx="8" cy="3.5" r="2.8" fill="#f0263f" />
      </g>
      {/* geknöpfte Couch */}
      <path d="M-5 88l-3 10M52 88l3 10" stroke={INK} strokeWidth="8.5" strokeLinecap="round" /><path d="M-5 88l-3 10M52 88l3 10" stroke="#e0a04a" strokeWidth="4" strokeLinecap="round" />
      <Toon d="M-22 82V26C-12 14 4 14 12 22 24 14 40 18 45 29 57 34 62 46 60 82z" fill="#e8374f" shade="#a81b34" shift={[-3, -2]} w={2.8}>
        <path d="M-14 12L14 42M14 14L-16 44M14 14l30 34M42 18L10 48M42 18l24 30M64 32L42 54" stroke="#b3203c" strokeWidth="2.2" strokeLinecap="round" />
      </Toon>
      <g fill="#ffd04a" stroke={INK} strokeWidth="1.5"><circle cx="-1" cy="28" r="2.3" /><circle cx="28" cy="31" r="2.3" /><circle cx="52" cy="42" r="2.3" /></g>
      <Toon d="M-22 70H58c6 0 7 4 7 8s-2 12-8 12H-22z" fill="#ff5468" shade="#b3203c" shift={[-1, -5]} w={2.8} />
      <path d="M-14 74.5H50" stroke="#ffa3ae" strokeWidth="2.4" strokeLinecap="round" />
      {/* Kissen, darauf ruht der Patient */}
      <g transform="translate(4 58) rotate(-24) scale(.9)"><Toon d="M-17-9q-3-5 3-4 14 3 28 0 6-1 3 4-3 9 0 18 3 5-3 4-14-3-28 0-6 1-3-4 3-9 0-18z" fill="#fff6e4" shade="#e0c49a" shift={[-1, -3]} /></g>
      <g transform="rotate(-14 29 55)"><DefusedBomb x={29} y={55} s={1.55} flip /></g>
      {/* Taschentücher */}
      <Toon d="M49 63c-4-3-3-7 0-7 0-5 5-6 6-2 4-2 6 2 3 5l-1 5z" fill="#fff" shade="#cfe0ea" shift={[-1, -1]} w={2} />
      <Toon d="M45 62h16v10H45z" fill="#6cc5f5" shade="#3b8fca" shift={[-2, -2]} w={2.2} />
      {/* Therapeut */}
      <Toon d="M62 106C61 80 69 60 84 60s25 18 24 46z" fill="#ffc94a" shade="#d8931c" />
      <path d="M74 60h20L84 82z" fill="#fff" stroke={INK} strokeWidth="2.2" strokeLinejoin="round" />
      <Toon d="M84 7c14 0 22 10 22 23 0 9-3 15-7 21-3 7-8 11-15 11s-12-4-15-11c-4-6-7-12-7-21 0-13 8-23 22-23z" fill="#b5602f" shade="#853f18"><path d="M84 36c9 0 13 6 13 14s-4 16-13 16-13-8-13-16 4-14 13-14z" fill="#eeb273" /></Toon>
      <Toon d="M68 12C57 13 53 28 53 42c0 11 10 13 13 4 2-8 1-17 5-25z" fill="#7d3c18" shade="#58270c" />
      <Toon d="M100 12c11 1 15 16 15 30 0 11-10 13-13 4-2-8-1-17-5-25z" fill="#7d3c18" shade="#58270c" />
      {[74.5, 93.5].map((x) => (
        <g key={x}>
          <circle cx={x} cy="30" r="8.6" fill="#fff" stroke={INK} strokeWidth="5.4" /><circle cx={x} cy="30" r="8.6" fill="none" stroke="#ffd84d" strokeWidth="2" />
          <circle cx={x - 2.6} cy="32" r="3.8" fill={INK} /><circle cx={x - 4} cy="30.6" r="1.4" fill="#fff" />
          <path d={`M${x - 8} 28.2a8.6 8.6 0 0 1 16 0z`} fill="#b5602f" stroke={INK} strokeWidth="1.8" strokeLinejoin="round" />
        </g>
      ))}
      <path d="M67 18q6-4 12-1M89 14q6-4 12 1" fill="none" stroke="#eeb273" strokeWidth="3.6" strokeLinecap="round" />
      <Nose x={84} y={44} s={1.25} />
      <path d="M78 55q6-3 12 0" fill="none" stroke={INK} strokeWidth="2.6" strokeLinecap="round" />
      {/* Klemmbrett und Stift */}
      <g transform="translate(70 81) rotate(-10)">
        <Toon d="M-12-14h24v31h-24z" fill="#c98540" shade="#96591f" shift={[-2, -2]} />
        <path d="M-8.5-9.5h17v24h-17z" fill="#fff" stroke={INK} strokeWidth="1.7" />
        <path d="M-5-3H5M-5 2H4M-5 7H1" stroke="#7b8aa5" strokeWidth="2" strokeLinecap="round" />
        <rect x="-5" y="-17" width="10" height="6.5" rx="2" fill="#aab6c8" stroke={INK} strokeWidth="2" />
      </g>
      <path d="M96 67L78 84" stroke={INK} strokeWidth="6" strokeLinecap="round" /><path d="M96 67L80 82" stroke="#3f86f0" strokeWidth="2.8" strokeLinecap="round" />
      <Limb d="M103 94Q100 88 94 82" fill="#ffc94a" w={11} />
      <Toon d="M81 78c-1-7 4-10 9-9s9 5 8 10-5 7-9 7-7-3-8-8z" fill="#b5602f" shade="#853f18" /><path d="M85 75l6 1M85 79.5l6 .500" stroke={INK} strokeWidth="1.7" strokeLinecap="round" />
    </>,

    // Gutenachtgeschichte: Welpe liest vor, die Bombe liegt schon zugedeckt im Bettchen
    <>
      {rays(12, '#fff', 0.12, 40, 50)}
      <path d="M-20 91h140v16H-20z" fill="#0b5a35" opacity=".55" />
      {/* Bettchen: Kissen, Bombe, Decke */}
      <Toon d="M66 64q-3-7 5-6 16 3 32 0 8-1 5 6-3 10 0 22H66q3-12 0-22z" fill="#fff6e4" shade="#e0c49a" shift={[-2, -3]} />
      <g transform="rotate(-26 88 64)"><DefusedBomb x={88} y={64} s={1.55} /></g>
      <Toon d="M62 78Q87 70 112 78L116 108H58z" fill="#5cb6f5" shade="#2f7fc0" shift={[-3, -2]}>
        <path d="M58 74Q87 66 116 74v9Q87 75 58 83z" fill="#fff" stroke={INK} strokeWidth="2.2" />
      </Toon>
      <Heart x={90} y={90} s={0.75} />
      {/* Welpe */}
      <Toon d="M6 106C6 78 14 58 32 58s28 20 28 48z" fill="#f7b84b" shade="#d08524"><ellipse cx="32" cy="80" rx="15" ry="20" fill="#fff3d6" /></Toon>
      <Toon d="M14 6C2 2-8 10-9 26c-1 13 5 20 11 17 6-3 6-13 10-20z" fill="#d9882c" shade="#a85f17" />
      <Toon d="M50 6c12-4 22 4 23 20 1 13-5 20-11 17-6-3-6-13-10-20z" fill="#d9882c" shade="#a85f17" />
      <Toon d="M32-4c18 0 28 13 28 30 0 21-11 35-28 35S4 47 4 26C4 9 14-4 32-4z" fill="#f7b84b" shade="#d08524">
        <path d="M32-8c3 10 3 20 7 26 5 6 17 8 17 22S46 64 32 64 8 54 8 40s12-16 17-22c4-6 4-16 7-26z" fill="#fff3d6" />
      </Toon>
      <path d="M11 11q5-4 10-2M43 9q5-2 10 2" fill="none" stroke="#a85f17" strokeWidth="3.2" strokeLinecap="round" />
      {/* Brille, der Blick geht liebevoll zur Bombe */}
      <path d="M27 25q5-3 10 0" fill="none" stroke={INK} strokeWidth="5.4" /><path d="M27 25q5-3 10 0" fill="none" stroke="#ff5468" strokeWidth="2" />
      {[18, 46].map((x) => (
        <g key={x}>
          <circle cx={x} cy="26" r="9.6" fill="#fff" stroke={INK} strokeWidth="5.6" /><circle cx={x} cy="26" r="9.6" fill="none" stroke="#ff5468" strokeWidth="2.2" />
          <circle cx={x + 2.6} cy="28" r="5.2" fill={INK} /><circle cx={x + 0.8} cy="26" r="1.9" fill="#fff" /><circle cx={x + 4.6} cy="30" r="1" fill="#fff" />
        </g>
      ))}
      <Blush x={9} y={42} rx={4.2} /><Blush x={55} y={42} rx={4.2} />
      {smile(32, 46, 0.95)}
      <Nose x={32} y={41} s={1.05} />
      {/* Buch von außen: der Welpe liest innen, wir sehen den schönen Buchdeckel */}
      <g transform="translate(32 78)">
        {/* weiße Seitenkanten blitzen oben hervor */}
        <path d="M-30-13C-20-18-8-17 0-11 8-17 20-18 30-13l-2 7H-28z" fill="#fffaf0" stroke={INK} strokeWidth="2.2" strokeLinejoin="round" />
        <path d="M-24-12.5q10-2.5 20 1.5M4-11q10-4 20-1.5" fill="none" stroke="#d9c9ae" strokeWidth="1.6" strokeLinecap="round" />
        {/* äußerer Buchdeckel (dunkelblau mit goldenem Rücken & Mond-Emblem) */}
        <Toon d="M0-7C-10-14-24-14-34-10V20C-24 16-10 16 0 22 10 16 24 16 34 20V-10C24-14 10-14 0-7z" fill="#3b56c8" shade="#243794" shift={[-1, -3]} w={2.6}>
          <path d="M0-8V23" stroke="#1b2970" strokeWidth="4.5" />
          <path d="M0-8V23" stroke="#ffd84d" strokeWidth="2" />
          {/* kleiner goldener Mond + Sterne auf dem Einband */}
          <path d="M-15-4a6.5 6.5 0 1 0 5.5 10 7 7 0 0 1-5.5-10z" fill="#ffe27a" />
          <circle cx="-11" cy="-2" r="1.4" fill="#fff6c8" /><circle cx="-24" cy="4" r="1.2" fill="#fff6c8" />
          <path d="M12-2h14M12 4h11M12 10h13" fill="none" stroke="#89a4ff" strokeWidth="2.2" strokeLinecap="round" opacity=".8" />
        </Toon>
      </g>
      {[[0, 1], [64, -1]].map(([x, m]) => (
        <g key={x} transform={`translate(${x} 82) scale(${m} 1)`}>
          <Toon d="M-8 0c0-6 5-8 9-8s9 3 9 8-5 8-9 8-9-3-9-8z" fill="#fff3d6" shade="#e0b468" shift={[m * -2, -2]} /><path d="M4-3h5M4 2h5" stroke={INK} strokeWidth="1.7" strokeLinecap="round" />
        </g>
      ))}
      <Heart x={82} y={18} s={0.7} turn={-12} />{note(100, 6, 1.1, false, 8)}
    </>,

    // Husky im Schneidersitz, die Bombe ruht auf dem Kopf
    <>
      {rays(16, '#ffe98a', 0.22, 50, 44)}
      <circle cx="50" cy="45" r="39" fill="#ffe27a" opacity=".5" /><circle cx="50" cy="45" r="39" fill="none" stroke="#fff3b0" strokeWidth="2.4" />
      {/* rundes Sitzkissen */}
      <Toon d="M50 82C82 82 100 87 100 95S82 112 50 112 0 103 0 95 18 82 50 82z" fill="#b57af0" shade="#7a43bd" shift={[-2, -4]} w={2.6} />
      <g transform="translate(3 4.7) scale(.94)">
      {/* Rumpf */}
      <Toon d="M50 48C63 48 70 58 71 70 72 80 71 88 67 94H33C29 88 28 80 29 70 30 58 37 48 50 48z" fill="#8fa3bf" shade="#647a99"><path d="M50 50c10 0 14 10 14 22s-5 22-14 22-14-10-14-22 4-22 14-22z" fill="#fff" /></Toon>
      {/* verschränkte Beine, die Pfoten schauen unter den Knien hervor */}
      <Toon d="M69 78C79 76 86 81 85 88 84 95 74 97 62 97H42C38 97 38 90 43 89 54 88 60 81 69 78z" fill="#8fa3bf" shade="#647a99" />
      <Toon d="M36 97.5c-6 0-8-3-8-5s3-5 8-5 8 2 8 5-3 5-8 5z" fill="#fff" shade="#c3d3e6" shift={[-1, -1]} />
      <Toon d="M31 78C21 76 14 81 15 88 16 95 26 97 38 97H58C62 97 62 90 57 89 46 88 40 81 31 78z" fill="#8fa3bf" shade="#647a99" />
      <Toon d="M63 98c-6 0-9-3-9-5.5s4-5.5 9-5.5 9 3 9 5.5-3 5.5-9 5.5z" fill="#fff" shade="#c3d3e6" shift={[-1, -1]} /><path d="M66 90.5l4 .5M66 94.5l4-.5" stroke={INK} strokeWidth="1.6" strokeLinecap="round" />
      {/* Arme locker auf den Knien */}
      {[1, -1].map((m) => (
        <g key={m} transform={m < 0 ? 'translate(100 0) scale(-1 1)' : undefined}>
          <Limb d="M35 61Q26 67 25 77" fill="#8fa3bf" w={9} />
          <Toon d="M24 86c-5 0-8-3-8-6.5S19 73 24 73s8 3 8 6.5-3 6.5-8 6.5z" fill="#fff" shade="#c3d3e6" shift={[m * -1, -2]} /><path d="M21.500 81v4M26.500 81v4" stroke={INK} strokeWidth="1.6" strokeLinecap="round" />
        </g>
      ))}
      {/* Kopf */}
      <g transform="translate(6 -1) scale(.88)">
        <Toon d="M30 38C22 28 20 14 25 6c9 2 17 10 20 20z" fill="#8fa3bf" shade="#647a99"><path d="M32 30c-5-6-7-13-5-18 5 3 9 8 11 14z" fill="#ffb9c4" /></Toon>
        <Toon d="M70 38c8-10 10-24 5-32-9 2-17 10-20 20z" fill="#8fa3bf" shade="#647a99"><path d="M68 30c5-6 7-13 5-18-5 3-9 8-11 14z" fill="#ffb9c4" /></Toon>
        <Toon d="M50 21c16 0 25 9 26 21l5 7-6 2C71 61 62 66 50 66S29 61 25 51l-6-2 5-7c1-12 10-21 26-21z" fill="#8fa3bf" shade="#647a99">
          <path d="M50 40c5-5 14-7 20-3 7 5 8 12 5 18-5 8-14 12-25 12s-20-4-25-12c-3-6-2-13 5-18 6-4 15-2 20 3z" fill="#fff" />
          <path d="M18 30Q50 23 82 30v8Q50 31 18 38z" fill="#ff5a3c" stroke={INK} strokeWidth="2.2" /><path d="M20 34Q50 27 80 34" fill="none" stroke="#ffd84d" strokeWidth="2.2" />
        </Toon>
        {[37, 63].map((x) => <path key={x} d={`M${x - 7} 45.5q7 7.5 14 0`} fill="none" stroke={INK} strokeWidth="3.6" strokeLinecap="round" />)}
        <Blush x={31} y={55} rx={4.6} fill="#ff9d9d" /><Blush x={69} y={55} rx={4.6} fill="#ff9d9d" />
        <path d="M43 57.5Q46.5 61 50 58 53.5 61 57 57.5" fill="none" stroke={INK} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        <Nose x={50} y={53} s={0.95} />
      </g>
      <DefusedBomb x={50} y={8.5} s={1.08} />
      </g>
      <Sparkle x={2} y={40} r={6} fill="#fff3b0" /><Sparkle x={98} y={40} r={6} fill="#fff3b0" /><Sparkle x={12} y={8} r={7.5} fill="#fff3b0" /><Sparkle x={92} y={10} r={5} fill="#fff3b0" />
    </>,

    // Schlaflied: flauschiger Welpe setzt der Bombe kuschelige Kopfhörer auf
    <>
      {rays(12, '#fff', 0.13, 50, 50)}
      <Toon d={cloud(55, 88, 40, 30, 13)} fill="#fffaf0" shade="#dccdb4" />
      {/* Kopf mit Schlappohren */}
      <Toon d={cloud(42, 20, 28, 25, 13)} fill="#fffaf0" shade="#dccdb4" />
      <Toon d="M18 4C6 2-4 12-5 26c-1 11 5 17 11 14 7-3 7-14 14-24z" fill="#f0d3a4" shade="#c9a066" />
      <Toon d="M66 4c12-2 22 8 23 22 1 11-5 17-11 14-7-3-7-14-14-24z" fill="#f0d3a4" shade="#c9a066" />
      <path d="M23 21q6.500-9 13 0M48 21q6.500-9 13 0" fill="none" stroke={INK} strokeWidth="3.8" strokeLinecap="round" strokeLinejoin="round" />
      <Blush x={22} y={31} rx={5.4} /><Blush x={62} y={31} rx={5.4} />
      {smile(42, 33, 1.05)}
      <Nose x={42} y={28} s={1.1} />
      {/* Bombe mit Kopfhörern */}
      <DefusedBomb x={56} y={75} s={1.85} />
      <path d="M34 74C34 58 42 50 56 50S78 58 78 74" fill="none" stroke={INK} strokeWidth="11" strokeLinecap="round" /><path d="M34 74C34 58 42 50 56 50S78 58 78 74" fill="none" stroke="#ffd04a" strokeWidth="6" strokeLinecap="round" /><path d="M40 57Q46 50.5 56 50" fill="none" stroke="#fff3b0" strokeWidth="2" strokeLinecap="round" />
      {[33, 79].map((x) => (
        <Toon key={x} d={`M${x} 57c7 0 9.5 6 9.5 15s-2.5 15-9.5 15-9.5-6-9.5-15 2.5-15 9.5-15z`} fill="#6fd0ff" shade="#2f8fd0" shift={[-2, -2]} w={2.8} />
      ))}
      {/* Pfoten drücken die Muscheln sanft an */}
      {[[23, 1], [89, -1]].map(([x, m]) => (
        <g key={x} transform={`translate(${x} 83) scale(${m * 0.9} .9)`}>
          <Toon d="M-10 0c0-6 5-9 10-9s10 3 10 9-5 9-10 9-10-3-10-9z" fill="#fffaf0" shade="#dccdb4" shift={[m * -2, -2]} /><path d="M4-3h5M4 2.5h5" stroke={INK} strokeWidth="1.8" strokeLinecap="round" />
        </g>
      ))}
      {note(97, 6, 1.05, true, 8)}{note(-2, 58, 1, false, -10)}<Heart x={104} y={52} s={0.75} turn={14} /><Heart x={-3} y={0} s={0.7} turn={-14} />
    </>,

    // Wellnesstag: Hund mit Handtuchturban entspannt neben der Bombe mit Gurkenscheiben
    <>
      {rays(12, '#fff', 0.13, 50, 50)}
      <Toon d="M-20 90h140v18H-20z" fill="#d79a5c" shade="#a36a32" shift={[0, -3]} w={2.8} /><path d="M-20 96h140" stroke="#a36a32" strokeWidth="1.8" />
      {/* Hund im weißen Badetuch */}
      <Toon d="M44 91C44 72 54 58 74 58s31 14 31 33z" fill="#d9954e" shade="#a96a2a" />
      <Toon d="M45 91C44 82 46 76 49 72Q74 80 100 72c4 4 5 11 5 19z" fill="#fff" shade="#c5d4e2" shift={[-2, -3]} />
      <Toon d="M52 20C40 20 35 32 37 46c2 11 11 11 14 3 3-9 2-16 7-22z" fill="#a96a2a" shade="#7d4a18" />
      <Toon d="M96 20c12 0 17 12 15 26-2 11-11 11-14 3-3-9-2-16-7-22z" fill="#a96a2a" shade="#7d4a18" />
      <Toon d="M74 8c18 0 27 12 27 28S90 66 74 66 47 52 47 36 56 8 74 8z" fill="#d9954e" shade="#a96a2a"><path d="M74 38c12 0 19 5 19 14S85 68 74 68s-19-7-19-16 7-14 19-14z" fill="#ffe9c9" /></Toon>
      <path d="M55 33q6.500 7 13 0M80 33q6.500 7 13 0" fill="none" stroke={INK} strokeWidth="3.6" strokeLinecap="round" />
      <Blush x={54} y={45} rx={5} /><Blush x={94} y={45} rx={5} />
      <path d="M65 51Q70 56 74 52 78 56 83 51" fill="none" stroke={INK} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <Nose x={74} y={46} s={1.15} />
      {/* Handtuchturban, vorn über Kreuz gewickelt */}
      <Toon d="M46 31C36 8 48-12 75-12S113 8 102 31C98 20 88 14 74 14S50 20 46 31z" fill="#fff" shade="#c5d4e2" shift={[-3, -1]} />
      <path d="M99 21Q99 11 89 5M105 13Q104 4 95-2" fill="none" stroke="#9fb4c8" strokeWidth="2.2" strokeLinecap="round" />
      <Toon d="M46 31C38 14 52-6 82-13 94-12 100-4 95 4 76 6 56 14 46 31z" fill="#fff" shade="#c5d4e2" shift={[-1, -3]}>
        <path d="M38 27C44 8 62-4 98-8" fill="none" stroke="#6fd0ff" strokeWidth="3" />
      </Toon>
      {/* gefaltete Pfoten auf dem Bauch */}
      <Toon d="M56 84c0-5 5-8 10-8s9 3 9 8-4 7-9 7-10-2-10-7z" fill="#ffe9c9" shade="#dcb27a" /><Toon d="M73 84c0-5 5-8 10-8s9 3 9 8-4 7-9 7-10-2-10-7z" fill="#ffe9c9" shade="#dcb27a" />
      <path d="M63 85v4M68 85v4M80 85v4M85 85v4" stroke={INK} strokeWidth="1.6" strokeLinecap="round" />
      {/* Bombe im Wellnessmodus */}
      <g transform="rotate(12 17 71)"><DefusedBomb x={17} y={71} s={1.75} flip /></g>
      <g transform="translate(24 53.5) rotate(18) scale(.92)">
        <Toon d="M-12-6H10q4 0 4 3.5T10 1q4 0 4 3.5T10 8H-12q-2-7 0-14z" fill="#fff" shade="#c5d4e2" shift={[-1, -2]} /><path d="M-11 1H10" stroke={INK} strokeWidth="1.8" strokeLinecap="round" /><path d="M-6-5V0M-6 2.5V7" stroke="#6fd0ff" strokeWidth="2.6" />
      </g>
      {[[8, 75], [25.5, 73]].map(([x, y]) => (
        <g key={x}>
          <circle cx={x} cy={y} r="8.4" fill="#2f9a45" stroke={INK} strokeWidth="1.8" /><circle cx={x} cy={y} r="6.4" fill="#e2f9b8" /><circle cx={x} cy={y} r="3.9" fill="#bfe884" />
          {[0, 72, 144, 216, 288].map((a) => <ellipse key={a} cx={x} cy={y - 3} rx=".9" ry="1.5" fill="#fffde0" transform={`rotate(${a} ${x} ${y})`} />)}
        </g>
      ))}
      <Sparkle x={26} y={10} r={7} fill="#fff3b0" /><Sparkle x={4} y={22} r={5} fill="#fff" /><Sparkle x={38} y={-4} r={4} fill="#fff" /><Sparkle x={106} y={64} r={5} fill="#fff3b0" />
    </>,
  ],

  nope: [
    // Bauarbeiter hinter Mauer und Schranke: hier kommt keiner durch
    <>
      {rays(16, '#ffd3dc', 0.14)}
      <path d={burst(50, 34, 56, 42, 14)} fill="#7d1230" /><path d={burst(50, 34, 48, 36, 14)} fill="#ffc933" />
      <Toon d="M20 74C20 58 32 52 50 52s30 6 30 22z" fill="#4b4f68" shade="#2f3247" />
      <Toon d="M26 18C13 15 6 27 9 42c2 9 11 9 15 2 3-7 4-13 7-19z" fill="#3a3d52" shade="#23253a" /><Toon d="M74 18c13-3 20 9 17 24-2 9-11 9-15 2-3-7-4-13-7-19z" fill="#3a3d52" shade="#23253a" />
      <Toon d="M50 4c20 0 29 12 29 28 0 19-11 31-29 31S21 51 21 32C21 16 30 4 50 4z" fill="#4b4f68" shade="#2f3247">
        <path d="M50 34c14 0 26 4 25 15-2 12-14 16-25 16s-23-4-25-16c-1-11 11-15 25-15z" fill="#e59a55" />
      </Toon>
      {/* müder Blick, halb zu */}
      {[36, 64].map((x) => (
        <g key={x}>
          <path d={`M${x - 10} 28h20q0 11-10 11t-10-11z`} fill="#fff" stroke={INK} strokeWidth="2.2" strokeLinejoin="round" />
          <path d={`M${x - 4} 29h8.4q0 7-4.2 7t-4.2-7z`} fill={INK} /><circle cx={x - 1.4} cy="30.8" r="1.2" fill="#fff" />
          <path d={`M${x - 11} 28h22`} stroke={INK} strokeWidth="5" strokeLinecap="round" />
        </g>
      ))}
      <path d="M29 21q6-2 13 1M57 20q7-5 14-1" fill="none" stroke="#e59a55" strokeWidth="4.4" strokeLinecap="round" />
      {muzzle(50, 41, 1.1, '#f4b877', '#cf8743')}
      <Nose x={50} y={42} s={1.25} />
      <path d="M40 58q12 3 21-4" fill="none" stroke={INK} strokeWidth="2.8" strokeLinecap="round" />
      {/* Bauhelm */}
      <Toon d="M24 12C24-5 34-14 50-14S76-5 76 12z" fill="#ffd21f" shade="#e29a0c" shift={[-4, -2]}><path d="M45-16h10v30H45z" fill="#fff08a" /></Toon>
      <path d="M45-13v20M55-13v20" stroke={INK} strokeWidth="1.8" strokeLinecap="round" />
      <path d="M31 2q2-7 7-9" fill="none" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" />
      <path d="M18 14Q50 5 82 14" fill="none" stroke={INK} strokeWidth="10" strokeLinecap="round" /><path d="M18 14Q50 5 82 14" fill="none" stroke="#ffd21f" strokeWidth="5.2" strokeLinecap="round" />
      {/* Ziegelmauer */}
      <path d="M-20 58h140v48H-20z" fill="#f3cfae" stroke={INK} strokeWidth="2.8" />
      {[0, 1, 2, 3].map((row) => Array.from({ length: 7 }, (_, i) => (
        <rect key={`${row}-${i}`} x={-30 + i * 23 + (row % 2) * 11.5} y={60 + row * 10.4} width="21" height="8.6" rx="1.4" fill={(i * 2 + row) % 3 ? '#cf452c' : '#a93220'} stroke={INK} strokeWidth="1.5" />
      )))}
      <Toon d="M14 66c-2-8 3-13 10-13s12 4 11 12-5 9-10 9-10-2-11-8z" fill="#f4b877" shade="#cf8743" /><path d="M21 67v6M28 67v6" stroke={INK} strokeWidth="1.8" strokeLinecap="round" />
      <Toon d="M65 65c-1-8 4-12 11-12s12 5 10 13-6 8-11 8-9-1-10-9z" fill="#f4b877" shade="#cf8743" /><path d="M72 67v6M79 67v6" stroke={INK} strokeWidth="1.8" strokeLinecap="round" />
      {/* Schranke mit Warnlampen und Einfahrt-verboten-Schild */}
      {[4, 96].map((x) => (
        <g key={x}>
          <path d={`M${x - 4.5} 81v-5a4.5 4.5 0 0 1 9 0v5z`} fill="#ff9d2e" stroke={INK} strokeWidth="2.2" strokeLinejoin="round" /><path d={`M${x - 1.8} 77q0-2 2-2`} fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
        </g>
      ))}
      <Toon d="M-18 80h136v12H-18z" fill="#fff" shade="#cfd8e5" shift={[0, -4]} w={3}>
        {[-14, 6, 26, 60, 80, 100].map((x) => <path key={x} d={`M${x + 8} 78h10l-8 16h-10z`} fill="#f0263f" />)}
      </Toon>
      <Toon d="M50 67.5a16 16 0 0 1 0 32 16 16 0 0 1 0-32z" fill="#f0263f" shade="#b8142c" shift={[-2, -2]} w={2.8} /><circle cx="50" cy="83" r="13" fill="none" stroke="#fff" strokeWidth="2" />
      <rect x="40.5" y="79.5" width="19" height="7" rx="1.6" fill="#fff" />
    </>,

    // Schäferhund als Verkehrspolizist hält die Polizeikelle hoch
    <>
      {rays(16, '#ffd3dc', 0.14)}
      <path d={burst(68, 38, 58, 44, 14)} fill="#7d1230" /><path d={burst(68, 38, 50, 38, 14)} fill="#ffc933" />
      <g transform="translate(69 0)">
        {/* breite Schultern, laufen beidseitig bis an den unteren Rand */}
        <Toon d="M-39 114C-39 91-34 76-21 68-14 64-8 62 0 62S14 64 21 68C34 76 41 91 42 114z" fill="#2c4280" shade="#1a2a58" />
        <path d="M29 87q3 9 2 20" fill="none" stroke={INK} strokeWidth="2.4" strokeLinecap="round" />
        <path d="M20 69l4.5-4L35 75l-4 5.5zM-20 69l-4.5-4L-35 75l4 5.5z" fill="#ffd04a" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
        <path d="M-14 63L0 76l14-13 3 11L6.5 84 0 77l-6.5 7L-17 74z" fill="#fff" stroke={INK} strokeWidth="2.2" strokeLinejoin="round" />
        <path d="M-3 80l-3.5 27h13L3 80z" fill="#1a1d2b" stroke={INK} strokeWidth="2" strokeLinejoin="round" /><path d="M-5 75H5l-2 7h-6z" fill="#1a1d2b" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
        <path d={burst(18, 89, 6, 3, 5)} fill="#ffe13d" stroke={INK} strokeWidth="1.8" strokeLinejoin="round" />
        {/* Stehohren */}
        <Toon d="M-22 26C-33 18-38 4-35-11c11 4 20 12 24 24z" fill="#5a4038" shade="#3d2924"><path d="M-24 19c-6-6-9-14-8-23 7 4 12 9 15 16z" fill="#f0a08c" /></Toon>
        <Toon d="M22 26C33 18 38 4 35-11 24-7 15 1 11 13z" fill="#5a4038" shade="#3d2924"><path d="M24 19c6-6 9-14 8-23-7 4-12 9-15 16z" fill="#f0a08c" /></Toon>
        {/* Kopf mit Backenfell und dunkler Maske */}
        <Toon d="M0 4c17 0 26 10 26 24 0 6 4 9 4 13l-6 2C20 56 12 63 0 63s-20-7-24-20l-6-2c0-4 4-7 4-13C-26 14-17 4 0 4z" fill="#dc9a50" shade="#b06f2b"><path d="M0 24c8 0 17 10 17 20S11 66 0 66s-17-12-17-22 9-20 17-20z" fill="#6e4c40" /></Toon>
        {/* müder Blick, halb zu */}
        {[-13, 13].map((x) => (
          <g key={x}>
            <path d={`M${x - 9.5} 28h19q0 10.5-9.5 10.5t-9.5-10.5z`} fill="#fff" stroke={INK} strokeWidth="2.2" strokeLinejoin="round" />
            <path d={`M${x - 4} 29h8q0 6.8-4 6.8t-4-6.8z`} fill={INK} /><circle cx={x - 1.4} cy="30.8" r="1.2" fill="#fff" />
            <path d={`M${x - 10.5} 28h21`} stroke={INK} strokeWidth="5" strokeLinecap="round" />
          </g>
        ))}
        {muzzle(0, 40, 1.05, '#96715f', '#6e4c40')}
        <Nose x={0} y={41} s={1.25} />
        <path d="M-8 58q8-3.5 16 0" fill="none" stroke={INK} strokeWidth="2.8" strokeLinecap="round" />
        {/* Schirmmütze mit Stern */}
        <Toon d="M0-12C16-12 29-7 28 1c-1 6-5 8-6 12h-44c-1-4-5-6-6-12C-29-7-16-12 0-12z" fill="#2c4280" shade="#1a2a58" />
        <path d="M-22 9.5Q0 4 22 9.5v7Q0 11-22 16.5z" fill="#ffd04a" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
        <path d="M-23 16Q0 9 23 16c3 7-3 10-7 8Q0 18-16 24c-4 2-10-1-7-8z" fill="#1a1d2b" stroke={INK} strokeWidth="2.4" strokeLinejoin="round" /><path d="M-15 18.5Q-8 16 0 15.8" fill="none" stroke="#6d7690" strokeWidth="2.2" strokeLinecap="round" />
        <path d={burst(0, -1.5, 8, 4, 5)} fill="#ffe13d" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
      </g>
      {/* schlanker Unterarm passend zur Pfote, Manschette direkt am Griff */}
      <Toon d="M8 75C10 90 13 103 18 116h22C36 101 32 88 27 74z" fill="#2c4280" shade="#1a2a58" />
      <Toon d="M6 72q10 2.5 21-3l2.5 8Q19 83 7.5 81z" fill="#3a56a0" shade="#22356c" shift={[-1, -2]}><path d="M5 78q12 2 25-5" fill="none" stroke="#ffd04a" strokeWidth="2.3" /></Toon>
      <g transform="translate(17 57) rotate(-6)">
        {/* Rückseite der Pfote direkt in die Manschette laufend */}
        <Toon d="M-8-4c0-4 3.5-6 8-6s9 3 9 8v10c0 4.5-3.5 7-8.5 7S-8 12.5-8 8z" fill="#c98540" shade="#a5662a" shift={[-1, -1]} />
        {/* Polizeikelle: Griff geht sauber durch die Pfote, Kappe schaut knapp über der Manschette heraus */}
        <path d="M0-28v46" stroke={INK} strokeWidth="11.2" strokeLinecap="round" /><path d="M0-28v46" stroke="#4a5062" strokeWidth="6.8" strokeLinecap="round" /><path d="M-1.5-24v41" stroke="#8b93a6" strokeWidth="1.7" strokeLinecap="round" />
        <path d="M-6.8-26H6.8v5.8H-6.8z" fill="#3a3f50" stroke={INK} strokeWidth="2.2" strokeLinejoin="round" />
        <Toon d="M0-66.5a21.5 21.5 0 0 1 0 43 21.5 21.5 0 0 1 0-43z" fill="#fff" shade="#cfd8e5" shift={[-1, -1]} w={2.8} />
        <circle cy="-45" r="15" fill="none" stroke="#e3142e" strokeWidth="6" />
        <circle cy="-45" r="11" fill="#ff9aa6" opacity=".6" />
        <Toon d="M0-53a8 8 0 0 1 0 16 8 8 0 0 1 0-16z" fill="#ff2f42" shade="#b8142c" shift={[-1.5, -1.5]} w={2} />
        <ellipse cx="-2.8" cy="-48" rx="2.8" ry="1.8" fill="#fff" transform="rotate(-36 -2.8 -48)" />
        {/* 3 kompakte, weich gerundete Pfoten-Finger vorn um den Griff */}
        <Toon d="M-10.5-4c0-2.5 2.1-4.2 5-4.2H4.2c2.7 0 4.4 1.5 4.4 3.6 0 1.3-.7 2.4-1.7 3 1.3.6 2.1 1.7 2.1 3.3 0 1.4-.8 2.6-1.9 3.2 1.1.6 1.8 1.6 1.8 3.1 0 2.3-1.8 3.8-4.6 3.8H-5.2c-3.2 0-5.3-1.9-5.3-4.9z" fill="#dc9a50" shade="#b06f2b" shift={[-1.5, -1.8]} />
        <path d="M-9-1.5H6.2M-9 5H6.2" stroke={INK} strokeWidth="2.1" strokeLinecap="round" />
        {/* kompakter runder Daumen rechts anliegend */}
        <Toon d="M5.2-8.2c3-1 6.2 1 6.5 4.2.3 3.6-1.5 7-5 7.7-2.8.6-5-1-5-3.4 0-2 1-3.2 1.5-4.9.3-1.6.7-3.1 2-3.6z" fill="#e8aa5e" shade="#b06f2b" shift={[-1, -1.2]} w={2.2} />
      </g>
    </>,

    // Shiba als Türsteher hinter der Samtkordel: du kommst hier nicht rein
    <>
      {rays(16, '#ffd3dc', 0.14)}
      <path d={burst(54, 40, 58, 44, 14)} fill="#7d1230" /><path d={burst(54, 40, 50, 38, 14)} fill="#ffc933" />
      <g transform="translate(4 0)">
      {/* schwarzer Anzug */}
      <Toon d="M22 112C20 76 34 58 58 58s38 18 36 54z" fill="#3a3d52" shade="#23253a" />
      <path d="M46 58h24L58 88z" fill="#fff" stroke={INK} strokeWidth="2.2" strokeLinejoin="round" />
      <path d="M58 66l-9-5v11zM58 66l9-5v11z" fill="#f0263f" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
      {/* Kopf */}
      <Toon d="M34 18C30 4 32-6 38-10c9 3 15 10 17 18z" fill="#ee9440" shade="#c46a1e"><path d="M39 10c-2-7-1-11 1-14 5 3 8 6 10 11z" fill="#fff1dc" /></Toon>
      <Toon d="M82 18c4-14 2-24-4-28-9 3-15 10-17 18z" fill="#ee9440" shade="#c46a1e"><path d="M77 10c2-7 1-11-1-14-5 3-8 6-10 11z" fill="#fff1dc" /></Toon>
      <Toon d="M58 2c19 0 29 11 30 27 1 5 4 7 3 11-6 14-17 22-33 22S31 54 25 40c-1-4 2-6 3-11C29 13 39 2 58 2z" fill="#ee9440" shade="#c46a1e">
        <path d="M58 32c6-4 34-8 36 4-2 16-18 30-36 30S24 52 22 36c2-12 30-8 36-4z" fill="#fff1dc" />
      </Toon>
      <ellipse cx="49" cy="13" rx="3.6" ry="2.4" fill="#fff1dc" /><ellipse cx="67" cy="13" rx="3.6" ry="2.4" fill="#fff1dc" />
      {muzzle(58, 37, 0.95, '#fff', '#e3d3c4')}
      <Nose x={58} y={38} s={1.15} />
      <path d="M50 54.5h13l3-2" fill="none" stroke={INK} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
      {/* Sonnenbrille */}
      <path d="M29 20h58l-2 8c-2 8-7 10-13 9-6 0-10-4-11-10h-6c-1 6-5 10-11 10-6 1-11-1-13-9z" fill="#15151f" stroke={INK} strokeWidth="2.4" strokeLinejoin="round" />
      <path d="M36 25h9l-6 8c-2-2-3-5-3-8zM65 25h9l-6 8c-2-2-3-5-3-8z" fill="#8fd8ff" />
      </g>
      {/* flache Pfote: Halt */}
      <Limb d="M38 86Q17 82 15 60" fill="#3a3d52" w={15} />
      <path d="M6 55h18" stroke={INK} strokeWidth="9" strokeLinecap="round" /><path d="M6 55h18" stroke="#fff" strokeWidth="4.6" strokeLinecap="round" />
      <Sole x={15} y={38} s={1.45} fill="#fff1dc" shade="#e0bd86" />
      {/* Samtkordel zwischen goldenen Pfosten */}
      <path d="M0 79Q50 93 100 79" fill="none" stroke={INK} strokeWidth="14" strokeLinecap="round" /><path d="M0 79Q50 93 100 79" fill="none" stroke="#d81f3c" strokeWidth="9" strokeLinecap="round" /><path d="M10 79.5Q50 90 90 79.5" fill="none" stroke="#ff7a8a" strokeWidth="2.2" strokeLinecap="round" />
      {[-2, 102].map((x) => (
        <g key={x} transform={`translate(${x} 10)`}>
          <Toon d="M-4.5 68h9v40h-9z" fill="#ffd04a" shade="#d08c12" shift={[-2, 0]} />
          <Toon d="M-7 69h14v7H-7z" fill="#ffd04a" shade="#d08c12" shift={[-2, -1]} />
          <Toon d="M0 54a7.5 7.5 0 0 1 0 15 7.5 7.5 0 0 1 0-15z" fill="#ffe27a" shade="#d08c12" shift={[-2, -2]} />
        </g>
      ))}
      {/* Verbotsschild an der Kordel */}
      <circle cx="50" cy="84.5" r="13.6" fill="#fff" stroke={INK} strokeWidth="2.8" />
      <circle cx="50" cy="84.5" r="9.6" fill="none" stroke="#f0263f" strokeWidth="4.6" /><path d="M43.5 78l13 13" stroke="#f0263f" strokeWidth="4.6" />
    </>,

    // Hochnäsiger Richter mit Puderperücke: abgelehnt!
    <>
      {rays(16, '#ffd3dc', 0.14)}
      <g transform="translate(15 -3) scale(.86)">
      <Toon d="M14 122c0-34 18-52 46-52s46 18 46 52z" fill="#3b3550" shade="#231f33" />
      <Toon d={cloud(59, 46, 28, 25, 13)} fill="#d99a5c" shade="#a96a30" />
      <Toon d="M59 44c11 0 21 4 21 14S71 76 59 76s-21-8-21-18 10-14 21-14z" fill="#fff1dc" shade="#e3bd95" shift={[-2, -2]} w={0} line="none" />
      {/* Perücke mit Lockenrollen */}
      <Toon d="M26 40C18 8 38-10 59-10S100 8 92 40c-4-10-14-15-22-14-4 0-8 3-11 7-3-4-7-7-11-7-8-1-18 4-22 14z" fill="#fff" shade="#c3cbdc" shift={[-3, -3]}>
        <g fill="none" stroke="#aab4c9" strokeWidth="2.4" strokeLinecap="round"><path d="M59-2q-14 0-22 12M59-2q14 0 22 12M56 9q-12 0-20 13M62 9q12 0 20 13M55 20q-8-1-12 3M63 20q8-1 12 3M59-8v34" /></g>
      </Toon>
      {[38, 51, 64, 77].map((y) => [26, 92].map((x) => (
        <g key={`${x}-${y}`}>
          <Toon d={`M${x - 11} ${y}a11 7.5 0 0 1 22 0 11 7.5 0 0 1-22 0z`} fill="#fff" shade="#c3cbdc" shift={[-2, -2]} />
          <path d={`M${x + 5} ${y + 1}q-3 4-7 1t1-5 6 1`} fill="none" stroke="#aab4c9" strokeWidth="2" strokeLinecap="round" />
        </g>
      )))}
      {/* Blick von oben herab */}
      {[47, 71].map((x) => (
        <g key={x}>
          <path d={`M${x - 9} 45h18q0 10-9 10t-9-10z`} fill="#fff" stroke={INK} strokeWidth="2.2" strokeLinejoin="round" />
          <path d={`M${x - 6} 46h7.5q0 7-4 7t-3.5-7z`} fill={INK} /><circle cx={x - 3.5} cy="47.8" r="1.2" fill="#fff" />
          <path d={`M${x - 10} 45h20`} stroke={INK} strokeWidth="4.6" strokeLinecap="round" />
        </g>
      ))}
      <path d="M38 39q8-6 17-1M63 37q9-6 17 1" fill="none" stroke="#7f4a1c" strokeWidth="4" strokeLinecap="round" />
      <circle cx="71" cy="49" r="12" fill="none" stroke={INK} strokeWidth="5" /><circle cx="71" cy="49" r="12" fill="none" stroke="#ffd04a" strokeWidth="2.4" />
      {cord('M79 59Q84 74 76 88', '#ffd04a', 1.4)}
      <Nose x={59} y={58} s={1.2} />
      <path d="M59 63v3M48 71q5-5 11-5t11 5" fill="none" stroke={INK} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <Blush x={43} y={62} rx={4} /><Blush x={76} y={65} rx={4} />
      {/* Jabot */}
      <Toon d="M52 79l7-3 7 3 4 8-3 2 3 9H48l3-9-3-2z" fill="#fff" shade="#c3cbdc" shift={[-1, -2]} /><path d="M56 82l-2 14M62 82l2 14" stroke="#c3cbdc" strokeWidth="2" strokeLinecap="round" />
      </g>
      <Limb d="M74 90Q60 88 49 69" fill="#3b3550" w={13} />
      {/* Richterpult mit rundem Klotz */}
      <path d={burst(16, 82, 38, 19, 15)} fill="#ffc933" stroke={INK} strokeWidth="2" strokeLinejoin="round" /><path d={burst(16, 82, 28, 14, 15)} fill="#fff3a0" />
      <Toon d="M-20 88h140v18H-20z" fill="#7a4020" shade="#4c220b" shift={[0, -2]} w={2.8} /><path d="M-20 91.5h140" stroke="#a9632f" strokeWidth="2.6" />
      <Toon d="M-3 86v6c0 3 9 5 20 5s20-2 20-5v-6z" fill="#8f4e26" shade="#5e2d10" shift={[-2, -1]} /><ellipse cx="17" cy="86" rx="20" ry="4.6" fill="#c98046" stroke={INK} strokeWidth="2.4" />
      {/* Hammer trifft den Klotz */}
      <g transform="translate(14 70) rotate(-12)">
        <path d="M8 0h31" stroke={INK} strokeWidth="8.5" strokeLinecap="round" /><path d="M8 0h31" stroke="#e8a05c" strokeWidth="4" strokeLinecap="round" />
        <Toon d="M-9-13H9v26H-9z" fill="#c9793a" shade="#8a4d1e" shift={[-4, 0]} /><path d="M-10.5-13h21M-10.5 13h21" stroke={INK} strokeWidth="9" strokeLinecap="round" /><path d="M-10.5-13h21M-10.5 13h21" stroke="#e8a05c" strokeWidth="4.4" strokeLinecap="round" />
        <path d="M-9-4H9M-9 4H9" stroke="#ffd04a" strokeWidth="2.4" />
      </g>
      <Toon d="M37 65c-1-7 4-10 9-9s9 5 8 10-5 7-9 7-7-3-8-8z" fill="#d99a5c" shade="#a96a30" /><path d="M43 60l7 2M42 65l8 1" stroke={INK} strokeWidth="1.7" strokeLinecap="round" />
      <path d="M-1 42q4-7 12-9M-7 36q5-9 15-12" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
    </>,
  ],

  attack: [
    // Zwei vibrierende Chihuahuas, wortwörtlich ein Doppelbiss
    <>
      {rays(14, '#fff2a6', 0.22)}
      <path d={burst(50, 50, 58, 40, 16)} fill="#ff5a1f" /><path d={burst(50, 50, 49, 34, 16)} fill="#ffc933" />
      <g fill="none" stroke="#fff6c9" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M-8 32l5 5-5 6 5 6-5 6M108 32l-5 5 5 6-5 6 5 6M44 0l4 6 4-6 4 6" /></g>
      <g transform="translate(74 48) rotate(7)">{rageChihuahua('#6f4636', '#4a2b20', '#e9b98a')}</g>
      <g transform="translate(25 48) rotate(-7) scale(-1 1)">{rageChihuahua('#f2b468', '#c47f35', '#fff1dc')}</g>
      {vein(20, 21, 0.85)}{vein(82, 21, 0.85)}
      <path d="M-6 78q-4 6 0 12M1 80q-3 5 0 9M106 78q4 6 0 12M99 80q3 5 0 9" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
    </>,

    // Landhai: Hund im Haikostüm mit doppeltem Gebiss
    <>
      {rays(14, '#fff2a6', 0.22)}
      <g stroke="#fff" strokeLinecap="round" opacity=".85"><path d="M-14 22h20M-12 34h12M-14 66h14M-14 80h20M96 16h16M102 30h14M100 70h16M94 84h18" strokeWidth="3" /></g>
      <Toon d="M66 74C84 84 92 74 96 58c10 4 14 14 10 26 4 6 4 12 0 16-14 0-32-2-42-10z" fill="#5fa3cf" shade="#3a759f" />
      <Toon d="M14 56C2 58-8 68-10 82c8-2 16-2 26 2z" fill="#5fa3cf" shade="#3a759f" />
      <Toon d="M44 6C44-8 52-17 66-20c-3 8-2 18 4 28z" fill="#5fa3cf" shade="#3a759f" />
      {/* Haikapuze */}
      <Toon d="M50 0c26 0 42 18 42 44S76 95 50 95 8 70 8 44 24 0 50 0z" fill="#5fa3cf" shade="#3a759f" shift={[-4, -4]}><path d="M10 60c10 34 70 34 80 0v44H10z" fill="#e8f3fa" /></Toon>
      <circle cx="17" cy="24" r="5" fill="#fff" stroke={INK} strokeWidth="2" /><circle cx="18" cy="25" r="2.2" fill={INK} /><circle cx="83" cy="24" r="5" fill="#fff" stroke={INK} strokeWidth="2" /><circle cx="82" cy="25" r="2.2" fill={INK} />
      <path d="M50 11c19 0 31 14 31 34S69 88 50 88 19 65 19 45s12-34 31-34z" fill="#a3202f" stroke={INK} strokeWidth="2.6" />
      {/* Hundekopf im Haimaul */}
      <Toon d="M50 17c17 0 26 11 26 26 0 22-10 40-26 40S24 65 24 43c0-15 9-26 26-26z" fill="#ffd27d" shade="#dc9a3c"><path d="M50 12c4 10 4 16 8 24l-8 6-8-6c4-8 4-14 8-24z" fill="#fff6e0" /></Toon>
      <path d="M29 52h42c3 18-6 29-21 29S26 70 29 52z" fill="#6b1420" stroke={INK} strokeWidth="2.4" strokeLinejoin="round" />
      <path d="M37 74c1-8 8-10 13-7 5-3 12-1 13 7-3 4-8 6-13 6s-10-2-13-6z" fill="#ff7f93" /><path d="M50 69v8" stroke="#d8526b" strokeWidth="2" strokeLinecap="round" />
      <path d="M32 72l3-10 5 14zM68 72l-3-10-5 14z" fill="#fff" stroke={INK} strokeWidth="1.8" strokeLinejoin="round" />
      <Toon d="M50 42c-10-4-24 0-23 10 1 6 7 7 12 5h22c5 2 11 1 12-5 1-10-13-14-23-10z" fill="#fff6e0" shade="#e6c489" shift={[-1, -2]} />
      <path d="M31 57l4 12 6-12zM69 57l-4 12-6-12z" fill="#fff" stroke={INK} strokeWidth="2" strokeLinejoin="round" /><path d="M43 57l2.5 5 2.5-5zM52 57l2.5 5 2.5-5z" fill="#fff" stroke={INK} strokeWidth="1.6" strokeLinejoin="round" />
      <Nose x={50} y={45} s={1.2} />
      {eye(38, 33, 9, 9.5, 3, 3, 1)}{eye(62, 32, 10, 10.5, 4.4, -3, 1)}
      <path d="M28 22l16 6M72 20l-16 7" stroke={INK} strokeWidth="6" strokeLinecap="round" />
      {/* Haizähne rundum */}
      <path d="M24 28l9-1-4-9zM33 18l9 3 0-10zM45 11l5 10 5-10zM58 11l0 10 9-3zM71 18l-4 9 9 1z" fill="#fff" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
      <path d="M22 66l9 0-3 10zM30 78l8-4 1 11zM43 86l7-9 7 9zM61 85l1-11 8 4zM72 76l-3-10 9 0z" fill="#fff" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
      <g fill="none" stroke="#3a759f" strokeWidth="2.6" strokeLinecap="round"><path d="M12 46q3 4 1 9M88 46q-3 4-1 9" /></g>
      <Sole x={10} y={86} s={1.15} turn={-10} fill="#ffd27d" shade="#dc9a3c" /><Sole x={90} y={86} s={1.15} turn={10} fill="#ffd27d" shade="#dc9a3c" />
    </>,

    // Boxer mit Eins-zwei-Kombination: die Rechte kracht nach vorn, die Linke lauert an der Wange
    <>
      {rays(14, '#fff2a6', 0.22, 24, 64)}
      <path d={burst(24, 54, 66, 45, 13)} fill="#ff5a1f" stroke={INK} strokeWidth="2.2" strokeLinejoin="round" /><path d={burst(24, 54, 57, 40, 13)} fill="#ffc21f" /><path d={burst(24, 54, 49, 35, 13)} fill="#fff3a0" />
      <path d="M103 14l8-6M106 24l8-2M104 74l8 3M100 84l8 6" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity=".9" />
      {/* Rumpf im einfarbigen Trikot mit goldenem Kragen */}
      <Toon d="M34 108C34 84 42 66 62 60 84 56 104 66 108 84 110 92 110 100 109 108z" fill="#d98a42" shade="#a85f22">
        <path d="M30 110C32 90 38 76 48 62Q66 88 84 62L114 74V110z" fill="#1d2760" stroke={INK} strokeWidth="2.2" />
        <path d="M48 62Q66 88 84 62" fill="none" stroke={INK} strokeWidth="8" /><path d="M48 62Q66 88 84 62" fill="none" stroke="#ffd04a" strokeWidth="4" />
      </Toon>
      <Limb d="M104 108Q104 92 97 76" fill="#d98a42" w={13} />
      <g transform="translate(16 4) rotate(-9 50 28) scale(.94)">
        {/* Stirnband flattert nach hinten */}
        <Toon d="M76-2C86-12 96-6 104-12c0 7-4 10-9 11 5 1 8 4 9 9-10 2-18 0-28-4z" fill="#f0263f" shade="#a81b34" shift={[-1, -3]} />
        <Toon d="M31 8C22-2 9 0 7 9c-2 9 3 18 10 20 3-8 8-13 16-15z" fill="#a85f22" shade="#7d4313" /><Toon d="M69 8C80 0 92 6 92 15c1 9-5 16-12 17-2-8-6-14-13-17z" fill="#a85f22" shade="#7d4313" />
        <Toon d="M50-10c19 0 29 14 29 31 0 23-10 39-29 39S21 44 21 21C21 4 31-10 50-10z" fill="#d98a42" shade="#a85f22">
          <path d="M16-5Q50-15 84-5V5Q50-5 16 5z" fill="#f0263f" stroke={INK} strokeWidth="2.2" /><path d="M16 0Q50-10 84 0" fill="none" stroke="#ffd04a" strokeWidth="3" />
        </Toon>
        {/* Unterbiss, die Lefze ist nur auf einer Seite hochgezogen */}
        <Toon d="M32 45c12 4 24 2 37-6 3 15-5 27-19 27S30 58 32 45z" fill="#e8a662" shade="#b8702e" shift={[-1, -2]} />
        <path d="M35 47Q52 49 70 34c2 10-2 19-10 21s-22 1-25-8z" fill="#6b1420" stroke={INK} strokeWidth="2.2" strokeLinejoin="round" />
        <path d="M38 53l3-9 5 11zM58 55l5-13 4 9z" fill="#fff" stroke={INK} strokeWidth="1.8" strokeLinejoin="round" /><path d="M46 54.5l2-4 2.5 4 2.5-4 3 4" fill="#fff" stroke={INK} strokeWidth="1.5" strokeLinejoin="round" />
        <Toon d="M50 25c-10-4-24 2-25 14-1 10 9 13 17 9 4-2 9-3 13-6 6-3 12 0 16-5 4-6-9-16-21-12z" fill="#5b4038" shade="#3f2a25" shift={[-1, -2]} />
        <path d="M61 41l3 8 4-10z" fill="#fff" stroke={INK} strokeWidth="1.8" strokeLinejoin="round" />
        <path d="M70 26q5 2 5 7" fill="none" stroke="#a85f22" strokeWidth="2.6" strokeLinecap="round" />
        <Nose x={50} y={28} s={1.25} />
        {eye(37, 17, 8.5, 9, 3, -1.5, 2)}{eye(62, 15.5, 9.5, 10, 3.2, -3.5, 2)}
        <path d="M25 6l19 8M73 0L55 9" stroke={INK} strokeWidth="6.6" strokeLinecap="round" />
      </g>
      {/* hintere Faust, kleiner und hochgezogen (Daumen hinter der Schlagfläche innen) */}
      <g transform="translate(96 55) rotate(10) scale(-.78 .78)">{boxGlove(true)}</g>
      {/* Schlaghand riesig im Vordergrund (Daumen hinter der Schlagfläche innen) */}
      <g transform="translate(17 64) rotate(-20) scale(1.45)">{boxGlove(false)}</g>
      <path d="M-7 27l-3-7M5 19l-1-8M17 17l2-7" stroke="#ff7a1a" strokeWidth="3" strokeLinecap="round" />
    </>,
  ],
};
