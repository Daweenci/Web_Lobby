import type { ReactNode } from 'react';
import { useT } from '@/i18n';
import { emoteText, type Emote } from './emotes';

// Emotes wie die Sticker bei Mario Party: eine freigestellte Figur im Stil der
// Profilbilder und daneben ein schräger, dicker Schriftzug.

type StickerInfo = {
  fill: string;
  edge: string;
  size: number;
  at: [number, number]; // Mitte des Schriftzugs
  figure: ReactNode; // im Raster 0 bis 128 der Profilbilder
  place: string; // wo die Figur im Sticker sitzt
};

const DROP = (x: number, y: number) => (
  <path d={`M${x} ${y}c7 12 11 18 11 24a11 11 0 0 1-22 0c0-6 4-12 11-24z`} fill="#7dd3ff" stroke="#1d5a8a" strokeWidth="3" />
);

const STICKERS: Record<Emote, StickerInfo> = {
  hi: {
    fill: '#3f9bff', edge: '#0c2e66', size: 34, at: [116, 109], place: 'translate(10 10) scale(.8)',
    figure: (
      <>
        <path d="M26 60L24 18l26 18zM102 60l2-42-26 18z" fill="#23232d" />
        <path d="M31 44l-1-16 12 9zM97 44l1-16-12 9z" fill="#f28fa0" />
        <path d="M22 70c0-24 18-38 42-38s42 14 42 38-18 40-42 40-42-16-42-40z" fill="#23232d" />
        <path d="M36 68q10-10 20 0M72 68q10-10 20 0" stroke="#ffd84d" strokeWidth="6" fill="none" strokeLinecap="round" />
        <ellipse cx="36" cy="82" rx="7" ry="4" fill="#f28fa0" />
        <ellipse cx="92" cy="82" rx="7" ry="4" fill="#f28fa0" />
        <path d="M50 84h28q-2 16-14 16t-14-16z" fill="#7a1f2b" />
        <path d="M58 94q6-4 12 0" fill="#f28fa0" />
        <path d="M96 104l16-50" stroke="#23232d" strokeWidth="16" strokeLinecap="round" />
        <circle cx="116" cy="42" r="15" fill="#23232d" />
        <circle cx="116" cy="46" r="6" fill="#f28fa0" />
        <circle cx="108" cy="34" r="3" fill="#f28fa0" />
        <circle cx="116" cy="31" r="3" fill="#f28fa0" />
        <circle cx="124" cy="34" r="3" fill="#f28fa0" />
        <path d="M136 30q6 10 2 22M142 22q10 16 4 34" stroke="#fff" strokeWidth="4" fill="none" strokeLinecap="round" />
      </>
    ),
  },
  oops: {
    fill: '#ffc933', edge: '#6b4a00', size: 32, at: [106, 109], place: 'translate(14 6) scale(.82)',
    figure: (
      <>
        <path d="M26 112V62c0-24 16-42 38-42s38 18 38 42v50l-13-10-12 12-13-11-13 11-12-12z" fill="#f2f4ff" />
        <path d="M64 20c22 0 38 18 38 42v50l-13-10-7 7c6-30 4-70-18-89z" fill="#ccd4f7" />
        <path d="M40 54l12 6-12 6M88 54l-12 6 12 6" stroke="#171a2c" strokeWidth="4.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M48 86q4-6 8 0t8 0 8 0 8 0" stroke="#171a2c" strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        {DROP(112, 22)}
        <path d="M14 30l8 6M10 44h9" stroke="#ffc933" strokeWidth="4" strokeLinecap="round" />
      </>
    ),
  },
  sorry: {
    fill: '#c38bff', edge: '#3a1a6b', size: 30, at: [108, 109], place: 'translate(12 6) scale(.8)',
    figure: (
      <>
        <path d="M26 66c0-26 16-42 38-42s38 16 38 42-16 44-38 44-38-18-38-44z" fill="#1d1e27" />
        <path d="M27 58c22-7 52-7 74 0 2 8 1 15-1 22-22 6-50 6-72 0-2-7-3-14-1-22z" fill="#f0c39a" />
        <path d="M26 56c24-8 52-8 76 0l-1-9c-22-8-52-8-74 0z" fill="#e8444f" />
        <path d="M98 50c14-2 20 4 28 0-4 8-10 10-16 10" fill="#e8444f" />
        <path d="M38 66l14-4M90 66l-14-4" stroke="#1d1e27" strokeWidth="4" strokeLinecap="round" />
        <path d="M40 72q9 6 18 0M70 72q9 6 18 0" stroke="#1d1e27" strokeWidth="4.5" fill="none" strokeLinecap="round" />
        <path d="M14 128c4-16 20-24 50-24s46 8 50 24z" fill="#14151b" />
        <path d="M64 78c-10 8-14 22-12 40h24c2-18-2-32-12-40z" fill="#f0c39a" stroke="#8a5a32" strokeWidth="3" />
        <path d="M64 80v38" stroke="#8a5a32" strokeWidth="2.5" />
        {DROP(110, 76)}
      </>
    ),
  },
  wow: {
    fill: '#4cd07d', edge: '#0e4a26', size: 32, at: [108, 109], place: 'translate(16 4) scale(.82)',
    figure: (
      <>
        <path d="M64 16c28 0 44 18 44 40 0 28-26 58-44 58S20 84 20 56c0-22 16-40 44-40z" fill="#8fe36b" />
        <path d="M64 16c28 0 44 18 44 40 0 28-26 58-44 58 16-16 26-34 26-58 0-20-10-34-26-40z" fill="#62bd4d" />
        <ellipse cx="44" cy="54" rx="13" ry="16" fill="#0d1720" />
        <ellipse cx="84" cy="54" rx="13" ry="16" fill="#0d1720" />
        <circle cx="48" cy="48" r="5" fill="#d9ffe9" />
        <circle cx="88" cy="48" r="5" fill="#d9ffe9" />
        <ellipse cx="64" cy="90" rx="13" ry="16" fill="#0d1720" />
        <ellipse cx="64" cy="98" rx="8" ry="6" fill="#e8484d" />
        <path d="M16 22l8 8M112 22l-8 8M64 0v10" stroke="#ffc933" strokeWidth="5" strokeLinecap="round" />
      </>
    ),
  },
  'well-played': {
    fill: '#ffc933', edge: '#7a3a00', size: 23, at: [84, 110], place: 'translate(26 4) scale(.8)',
    figure: (
      <>
        <path d="M64 6c12 2 24 10 28 22-10-5-19-5-28-2z" fill="#e2503f" />
        <path d="M28 60c0-24 14-40 36-40s36 16 36 40v28c0 14-18 26-36 30-18-4-36-16-36-30z" fill="#b9c6d3" />
        <path d="M64 20c22 0 36 16 36 40v28c0 14-18 26-36 30z" fill="#8c9db0" />
        <path d="M30 54h68l-6 16H70l-6 6-6-6H36z" fill="#16212e" />
        <path d="M42 64q7-7 14 0M72 64q7-7 14 0" stroke="#ffc65c" strokeWidth="4" fill="none" strokeLinecap="round" />
        <path d="M64 20v34M64 76v42" stroke="#eef3f7" strokeWidth="5" />
        <path d="M118 30l3 7 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z" fill="#ffc933" />
        <path d="M8 40l2.5 5 5 .7-3.6 3.5.9 5-4.8-2.5-4.8 2.5.9-5L0 45.7l5-.7z" fill="#ffc933" />
        <path d="M110 6l2 4 4 .5-3 3 .7 4-3.7-2-3.7 2 .7-4-3-3 4-.5z" fill="#ffc933" />
      </>
    ),
  },
  revenge: {
    fill: '#ff5a4a', edge: '#4a0a06', size: 26, at: [96, 109], place: 'translate(16 4) scale(.82)',
    figure: (
      <>
        <path d="M36 40C22 34 18 22 22 10c6 10 14 14 26 18zM92 40c14-6 18-18 14-30-6 10-14 14-26 18z" fill="#f0dfb8" />
        <path d="M24 58c0-20 16-34 40-34s40 14 40 34c0 14-4 28-12 40-8 10-18 16-28 16s-20-6-28-16C28 86 24 72 24 58z" fill="#d5352f" />
        <path d="M64 24c24 0 40 14 40 34 0 14-4 28-12 40-8 10-18 16-28 16z" fill="#ad2226" />
        <path d="M30 50l26 12M98 50L72 62" stroke="#15181c" strokeWidth="8" strokeLinecap="round" />
        <path d="M36 66l20 2c-2 9-16 10-20-2zM92 66l-20 2c2 9 16 10 20-2z" fill="#ffd45e" />
        <circle cx="48" cy="69" r="3" fill="#15181c" />
        <circle cx="80" cy="69" r="3" fill="#15181c" />
        <path d="M38 88q26 10 52 0-4 18-26 18T38 88z" fill="#15181c" />
        <path d="M42 98l4-16 7 11zM86 98l-4-16-7 11z" fill="#f7ecd2" />
      </>
    ),
  },
};

export function Sticker({ emote, className }: { emote: Emote; className?: string }) {
  const t = useT();
  const s = STICKERS[emote];
  const [x, y] = s.at;
  const text = emoteText(emote, t);
  return (
    <svg viewBox="0 0 160 130" overflow="visible" className={className} role="img" aria-label={text}>
      <g className="game-sticker-figure"><g transform={s.place}>{s.figure}</g></g>
      {/* Die Animation braucht eine eigene Gruppe, sonst ersetzt sie die Drehung */}
      <g className="game-sticker-text">
        <g transform={`rotate(-8 ${x} ${y})`} fontSize={s.size} fontWeight="900" textAnchor="middle">
          <text x={x} y={y} fill="none" stroke="#fff" strokeWidth="12" strokeLinejoin="round">{text}</text>
          <text x={x} y={y} fill={s.fill} stroke={s.edge} strokeWidth="4" strokeLinejoin="round" paintOrder="stroke">{text}</text>
        </g>
      </g>
    </svg>
  );
}
