import type { ReactNode } from 'react';
import { ART_PACK_A } from './artPackA';
import { ART_PACK_B } from './artPackB';
import { Blush, burst, cloud, DefusedBomb, Heart, INK, Limb, MiniCard, Nose, rays, Sole, Sparkle, Toon } from './artPrimitives';
import type { BarkCardKind } from './types';

// Karten-Illustrationen im Stil der Sticker und Card-Ludo-Karten: dicke dunkle
// Kontur, zwei Farbtöne (Schatten unten rechts), große Augen. Raster 0 bis 100.

// ---------- Die Motive ----------
// Pro Kartenart eine Liste; weitere Varianten werden einfach angehängt.

const ART: Record<BarkCardKind, ReactNode[]> = {
  // Welpe knuddelt und benagt eine brennende Bombe
  boom: [
    <>
      {rays(12, '#ffe27a', 0.3)}
      <path d={burst(50, 52, 49, 37, 13)} fill="#ff9d2e" />
      <path d={burst(50, 52, 41, 31, 13)} fill="#ffd84d" />
      <Limb d="M24 78Q12 74 9 64" fill="#fff1dc" w={6} />
      <Toon d="M26 20C13 9 3 18 5 33c1 9 11 12 16 6 3-5 5-9 9-12z" fill="#a8632f" shade="#7d431c" />
      <circle cx="51" cy="66" r="28" fill="#23252e" stroke={INK} strokeWidth="2.6" />
      <path d="M75 52a28 28 0 0 1-46 32c20 8 42-6 46-32z" fill="#0e0f15" />
      <ellipse cx="38" cy="58" rx="6.5" ry="4" fill="#fff" opacity=".85" transform="rotate(-38 38 58)" />
      <path d="M69 80q-6 7-14 8" fill="none" stroke="#6d7690" strokeWidth="2.6" strokeLinecap="round" />
      <rect x="-7" y="-5" width="14" height="10" rx="2.5" fill="#8b93a6" stroke={INK} strokeWidth="2.2" transform="translate(73 46) rotate(48)" />
      <path d="M77 42Q80 32 88 32" fill="none" stroke={INK} strokeWidth="6.5" strokeLinecap="round" />
      <path d="M77 42Q80 32 88 32" fill="none" stroke="#e9c48c" strokeWidth="3" strokeLinecap="round" />
      <path d={burst(89, 27, 11, 5, 8)} fill="#ff7a1a" stroke={INK} strokeWidth="1.8" strokeLinejoin="round" />
      <path d={burst(89, 27, 7, 3.4, 8)} fill="#fff3a0" />
      <Toon d="M47 5C64 5 72 17 71 29 70 42 60 48 47 48S24 42 23 29C22 17 30 5 47 5z" fill="#fff1dc" shade="#e8c49c">
        <path d="M50 0C70-2 78 16 74 32 66 38 54 34 52 24 50 16 52 8 50 0z" fill="#c07a3e" />
      </Toon>
      <Toon d="M59 9C61-1 76-3 79 6c2 8-4 13-10 15-2-5-5-9-10-12z" fill="#a8632f" shade="#7d431c" />
      <path d="M39 45h16l-1 11c0 2-6 2-6.5 0L47 52l-.5 4c-.5 2-6.5 2-6.5 0z" fill="#fff" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
      <path d="M47 34c-9-3-19 3-18 9 1 7 12 8 18 3 6 5 17 4 18-3 1-6-9-12-18-9z" fill="#fff" stroke={INK} strokeWidth="2.2" strokeLinejoin="round" />
      <g fill={INK}><circle cx="36" cy="43" r="1" /><circle cx="39" cy="40.5" r="1" /><circle cx="58" cy="43" r="1" /><circle cx="55" cy="40.5" r="1" /></g>
      <ellipse cx="38" cy="23" rx="8.5" ry="10" fill="#fff" stroke={INK} strokeWidth="2.2" />
      <ellipse cx="57" cy="22" rx="10" ry="12" fill="#fff" stroke={INK} strokeWidth="2.2" />
      <circle cx="40" cy="26" r="3.2" fill={INK} /><circle cx="54" cy="25" r="5.6" fill={INK} />
      <circle cx="39" cy="24.8" r="1.2" fill="#fff" /><circle cx="52" cy="22.8" r="2.1" fill="#fff" />
      <Nose x={47} y={37} s={0.95} />
      <Blush x={27.5} y={36} rx={4} /><Blush x={67} y={36} rx={4} />
      <Limb d="M23 53Q14 70 31 72" fill="#fff1dc" w={9} />
      <Limb d="M80 57Q87 72 72 73" fill="#fff1dc" w={9} />
      <path d="M30 69v4M34 70v4M69 70v4M73 69v4" stroke={INK} strokeWidth="1.6" strokeLinecap="round" />
      <Sole x={31} y={88} s={0.85} turn={-14} fill="#fff1dc" shade="#e8c49c" />
      <Sole x={71} y={88} s={0.85} turn={14} fill="#fff1dc" shade="#e8c49c" />
      <path d="M84 12l-2-6M98 16l3-4M98 38l4 3" stroke="#fff3a0" strokeWidth="2.5" strokeLinecap="round" />
    </>,
  ],

  // Selig auf dem Rücken, eine Hand krault den Bauch, die Lunte ist aus
  defuse: [
    <>
      {rays(10, '#fff')}
      <ellipse cx="48" cy="90" rx="44" ry="9" fill="#0b5a35" opacity=".5" />
      <Limb d="M48 86Q34 98 24 91" fill="#f2a64a" w={6} />
      <Toon d="M48 38C68 38 77 54 76 70 75 86 64 94 48 94S21 86 20 70C19 54 28 38 48 38z" fill="#f2a64a" shade="#cf7a28">
        <ellipse cx="47" cy="68" rx="19" ry="22" fill="#fff0d2" />
      </Toon>
      <Toon d="M31 20C18 14 3 22 4 34c1 8 12 9 18 5 5-3 8-8 9-13z" fill="#b8641f" shade="#8e4813" />
      <Toon d="M65 20c13-6 28 2 27 14-1 8-12 9-18 5-5-3-8-8-9-13z" fill="#b8641f" shade="#8e4813" />
      <Toon d="M48 6c16 0 25 10 25 22S63 50 48 50 23 40 23 28 32 6 48 6z" fill="#f2a64a" shade="#cf7a28">
        <path d="M48 0c5 8 6 16 10 24s-1 26-10 26-14-18-10-26S43 8 48 0z" fill="#fff0d2" />
      </Toon>
      <path d="M29 27q5-8 10 0M57 27q5-8 10 0" fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <Blush x={30} y={34} rx={5} /><Blush x={66} y={34} rx={5} />
      <path d="M39 35q9 5 18 0c0 8-4 12-9 12s-9-4-9-12z" fill="#7a1f2b" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
      <path d="M44 42c0-3 8-3 8.5 0l.5 5c0 6-8.5 6-9 1z" fill="#ff8fa3" stroke={INK} strokeWidth="1.8" />
      <Nose x={48} y={32} s={0.9} />
      <Limb d="M25 58Q18 56 21 48" fill="#f2a64a" w={8} />

      <Sole x={25} y={85} s={0.95} turn={-22} fill="#fff0d2" shade="#e0bd86" />
      <Sole x={66} y={87} s={0.95} turn={16} fill="#fff0d2" shade="#e0bd86" />
      {/* entschärfte Bombe, einheitlich über alle Bauch-kraulen-Karten */}
      <DefusedBomb x={89} y={88} s={0.95} />
      {/* Hand mit Ärmel, reicht vom Kartenrand herein */}
      <g transform="translate(90 50) rotate(-24)">
        <path d="M-10-10h44v22h-44z" fill="#3f86f0" stroke={INK} strokeWidth="2.4" strokeLinejoin="round" />
        <Toon d="M-10-8c-6-1-10-1-14 1l-11 1c-5 0-5 6-1 7-4 1-4 7 1 7-3 2-2 7 3 6l7-1c6 1 11-1 15-4z" fill="#ffd9b8" shade="#e8a97c" shift={[-1, -3]} />
        <path d="M-36 1h9M-34 8h8" stroke={INK} strokeWidth="2" strokeLinecap="round" />
        <Toon d="M-15-8c-5-4-12-5-13-1s5 5 9 7z" fill="#ffd9b8" shade="#e8a97c" shift={[0, -1]} />
        <rect x="-13" y="-12" width="8" height="26" rx="3" fill="#a9d0ff" stroke={INK} strokeWidth="2.4" />
      </g>
      <path d="M44 55q-6 4-6 10M50 78q-6 0-9-5" fill="none" stroke="#e08a3c" strokeWidth="2.6" strokeLinecap="round" />
      <Heart x={11} y={12} s={1} turn={-14} /><Heart x={86} y={8} s={0.85} turn={14} /><Heart x={8} y={57} s={0.7} turn={-8} />
    </>,
  ],

  // Bulldogge mit Sonnenbrille streckt die Pfote entgegen
  nope: [
    <>
      {rays(16, '#ffd3dc', 0.14)}
      <path d={burst(52, 48, 50, 36, 14)} fill="#7d1230" />
      <path d={burst(52, 48, 43, 31, 14)} fill="#ffc933" />
      <Toon d="M30 112C28 78 38 66 60 66s38 12 38 46z" fill="#93a6bd" shade="#6c7f98">
        <path d="M46 114c0-26 5-38 18-38s18 12 18 38z" fill="#eef3f8" />
      </Toon>
      <g transform="translate(4 0)">
      <Toon d="M60 10c19 0 30 10 31 26 1 12-3 21-9 27-6 5-14 6-22 6s-16-1-22-6c-6-6-10-15-9-27C30 20 41 10 60 10z" fill="#93a6bd" shade="#6c7f98">
        <path d="M60 6c5 6 5 14 8 26l-8 4-8-4c3-12 3-20 8-26z" fill="#eef3f8" />
      </Toon>
      {/* geknickte Rosenohren */}
      <Toon d="M46 10C38 3 27 6 25 14c-2 7 2 13 7 14 2-7 7-12 14-18z" fill="#6c7f98" shade="#53647c" />
      <Toon d="M74 10c8-7 19-4 21 4 2 7-2 13-7 14-2-7-7-12-14-18z" fill="#6c7f98" shade="#53647c" />
      <path d="M53 21q7-4 14 0M55 16q5-3 10 0" fill="none" stroke={INK} strokeWidth="1.8" strokeLinecap="round" />
      {/* Unterkiefer mit Hauern, darüber die Lefzen */}

      <Toon d="M60 45c-7-5-24-3-25 9-1 12 14 14 21 8 2-2 6-2 8 0 7 6 22 4 21-8-1-12-18-14-25-9z" fill="#fff" shade="#cdd8e4" />
      <path d="M43 71l0-6q17-8 34 0v6q-17 6-34 0z" fill="#b9c7d6" stroke={INK} strokeWidth="2.2" strokeLinejoin="round" />
      <path d="M47 65l2-8 5 6zM73 65l-2-8-5 6z" fill="#fff" stroke={INK} strokeWidth="1.8" strokeLinejoin="round" />
      <g fill={INK}><circle cx="42" cy="54" r="1.1" /><circle cx="46" cy="52" r="1.1" /><circle cx="78" cy="54" r="1.1" /><circle cx="74" cy="52" r="1.1" /></g>
      <Nose x={60} y={47} s={1.25} />
      <path d="M28 27l64-1-2 7c-2 10-7 13-14 12-7 0-11-4-13-11h-6c-2 7-6 11-13 11-7 1-12-2-14-12z" fill="#15151f" stroke={INK} strokeWidth="2.4" strokeLinejoin="round" />
      <path d="M36 32l8 0-5 8c-2-2-3-5-3-8zM70 32h9l-6 8c-2-2-3-5-3-8z" fill="#8fd8ff" />
      <path d="M48 32h3l-6 10h-3zM83 32h3l-6 10h-3z" fill="#8fd8ff" opacity=".6" />
      <path d="M38 78q22 9 44 0" fill="none" stroke={INK} strokeWidth="9" strokeLinecap="round" />
      <path d="M38 78q22 9 44 0" fill="none" stroke="#e8374f" strokeWidth="5" strokeLinecap="round" />
      <circle cx="60" cy="87" r="5" fill="#ffd84d" stroke={INK} strokeWidth="2" />
      </g>
      {/* riesige Stopp-Pfote ganz vorn */}
      <g transform="translate(-4 5)">
      <Limb d="M44 100L30 78" fill="#93a6bd" w={18} />
      <Toon d="M10 62C2 60 1 49 8 47c-1-9 9-13 14-7 4-7 15-5 15 4 8-2 13 6 9 13 5 4 4 10 1 15-4 10-12 15-21 15S9 82 9 72c0-4 0-7 1-10z" fill="#fff" shade="#cdd8e4" w={2.8} />
      <path d="M17 73c0-8 5-11 11-11s11 3 11 11c0 7-6 6-11 6s-11 1-11-6z" fill="#ff8fa3" />
      <g fill="#ff8fa3"><ellipse cx="11" cy="54" rx="3.4" ry="4" /><ellipse cx="19" cy="47" rx="3.6" ry="4.4" /><ellipse cx="31" cy="46.5" rx="3.6" ry="4.4" /><ellipse cx="40" cy="54" rx="3.4" ry="4" /></g>
      </g>
      <path d="M2 40l-4-5M12 34l-2-6M-3 88l-5 3" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
    </>,
  ],

  // Schnappt mit Riesenmaul zu, zwei Blitze für zwei Züge
  attack: [
    <>
      {rays(14, '#fff2a6', 0.22)}
      <Toon d="M14-3L-7 34H5L-4 64l25-37H9l13-30z" fill="#fff36b" shade="#ffc21f" shift={[-2, -2]} />
      <Toon d="M86-3l21 37H95l9 30-25-37h12L78-3z" fill="#fff36b" shade="#ffc21f" shift={[-2, -2]} />
      <Limb d="M34 84L16 86M66 84L84 86" fill="#4a5680" w={13} />
      <g transform="translate(6 3) scale(.88)">
      <Toon d="M30 28C16 30 6 20 9 8c1-5 6-7 10-4 6 5 12 8 21 10z" fill="#3d486b" shade="#2b3350" />
      <Toon d="M70 28c14 2 24-8 21-20-1-5-6-7-10-4-6 5-12 8-21 10z" fill="#3d486b" shade="#2b3350" />
      {/* Unterkiefer */}
      <Toon d="M22 58c0 24 10 38 28 38s28-14 28-38z" fill="#ffb35c" shade="#dd8433" />
      <Toon d="M50 8c20 0 31 13 32 30 1 14-6 24-14 24H32c-8 0-15-10-14-24C19 21 30 8 50 8z" fill="#5a6896" shade="#3d486b" />
      <path d="M24 46h52c4 24-8 42-26 42S20 70 24 46z" fill="#6b1420" stroke={INK} strokeWidth="2.6" strokeLinejoin="round" />
      <path d="M33 78c2-10 10-14 17-10 7-4 15 0 17 10-4 6-10 9-17 9s-13-3-17-9z" fill="#ff7f93" />
      <path d="M50 70v12" stroke="#d8526b" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M31 74l5-14 6 20M69 74l-5-14-6 20" fill="#fff" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
      <Toon d="M50 33C38 28 19 34 20 46c1 9 9 10 15 9h30c6 1 14 0 15-9 1-12-18-18-30-13z" fill="#ffc67d" shade="#e8974a" />
      <path d="M26 53l5 21 8-20zM74 53l-5 21-8-20z" fill="#fff" stroke={INK} strokeWidth="2.2" strokeLinejoin="round" />
      <path d="M41 54l3 7 4-7zM59 54l-3 7-4-7z" fill="#fff" stroke={INK} strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M29 57l2 9M71 57l-1 9" stroke="#bcd3ea" strokeWidth="1.6" strokeLinecap="round" />
      <Nose x={50} y={37} s={1.3} />
      <ellipse cx="37" cy="23" rx="10" ry="11" fill="#fff" stroke={INK} strokeWidth="2.2" />
      <ellipse cx="62" cy="22" rx="11.5" ry="12.5" fill="#fff" stroke={INK} strokeWidth="2.2" />
      <circle cx="42" cy="26" r="3.2" fill={INK} /><circle cx="56" cy="26" r="4" fill={INK} />
      <circle cx="41" cy="25" r="1.1" fill="#fff" /><circle cx="55" cy="24.5" r="1.4" fill="#fff" />
      <path d="M25 9l20 6M76 6l-20 8" stroke={INK} strokeWidth="9" strokeLinecap="round" />
      <path d="M26 9.3l18 5.5M75 6.4l-18 7.2" stroke="#ffb35c" strokeWidth="4.4" strokeLinecap="round" />
      </g>
      {/* Krallenpfoten im Sprung */}
      <path d="M-1 80l-3-13 10 7zM5 74l5-13 7 12zM15 74l12-6-3 12zM101 80l3-13-10 7zM95 74l-5-13-7 12zM85 74l-12-6 3 12z" fill="#fff" stroke={INK} strokeWidth="1.8" strokeLinejoin="round" />
      <Sole x={12} y={85} s={1.25} turn={-8} fill="#ffc67d" shade="#dd8433" />
      <Sole x={88} y={85} s={1.25} turn={8} fill="#ffc67d" shade="#dd8433" />
    </>,
  ],

  // Eingerollt auf dem Mond, mit Zipfelmütze und Rotzblase
  skip: [
    <>
      <circle cx="50" cy="50" r="46" fill="#17305f" opacity=".45" />
      <Sparkle x={12} y={18} r={5} fill="#fff3b0" /><Sparkle x={90} y={52} r={4} fill="#fff3b0" /><Sparkle x={40} y={9} r={3.5} fill="#fff3b0" />
      <g fill="#fff"><circle cx="24" cy="8" r="1.3" /><circle cx="6" cy="34" r="1.3" /><circle cx="94" cy="40" r="1.2" /><circle cx="60" cy="16" r="1.2" /></g>
      <Toon d="M4 42C4 76 24 97 50 97s46-21 46-55C89 62 72 71 50 71S11 62 4 42z" fill="#ffe27a" shade="#eeb02f" shift={[-2, -4]}>
        <circle cx="24" cy="75" r="3" fill="#eeb02f" opacity=".6" /><circle cx="78" cy="74" r="4" fill="#eeb02f" opacity=".6" /><circle cx="68" cy="88" r="2.5" fill="#eeb02f" opacity=".6" />
      </Toon>
      <path d="M40 82q4 3 8 0M56 82q4 3 8 0" fill="none" stroke="#8a5a00" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M49 88q3 3 6 0" fill="none" stroke="#8a5a00" strokeWidth="2.2" strokeLinecap="round" />
      <Blush x={37} y={87} rx={3.5} fill="#ff9d5c" /><Blush x={67} y={87} rx={3.5} fill="#ff9d5c" />
      {/* Körper als Kringel */}
      <Toon d="M56 30c20 0 33 12 32 26-1 13-15 19-34 19S22 72 24 58C26 42 38 30 56 30z" fill="#fff1dc" shade="#e3bd95" shift={[-3, -4]}>
        <path d="M60 26c16 0 24 8 24 18-8 6-22 4-26-4-2-5-1-10 2-14z" fill="#c98549" />
      </Toon>
      <path d="M70 56q9 2 9 12" fill="none" stroke={INK} strokeWidth="2.2" strokeLinecap="round" />
      <Limb d="M86 60Q80 77 56 73" fill="#c98549" w={8} />
      <Toon d="M34 36c14 0 23 9 23 20S47 74 34 74 11 67 11 56s9-20 23-20z" fill="#fff1dc" shade="#e3bd95">
        <path d="M8 60C6 44 18 34 28 34c4 8 2 18-4 23-5 4-11 6-16 3z" fill="#c98549" />
      </Toon>
      <Toon d="M51 44c8-2 14 5 12 14-1 8-6 12-10 9-4-4-5-15-2-23z" fill="#a8632f" shade="#7d431c" />
      <path d="M17 55q5 5 10 0M38 55q5 5 10 0" fill="none" stroke={INK} strokeWidth="2.8" strokeLinecap="round" />
      <Blush x={17} y={63} rx={4} /><Blush x={48} y={63} rx={4} />
      <path d="M27 65q3 3 5.5 0 3 3 5.5 0" fill="none" stroke={INK} strokeWidth="2.2" strokeLinecap="round" />
      <Nose x={32.5} y={60} s={0.8} />
      <circle cx="22" cy="68" r="7" fill="#bfeaff" opacity=".85" stroke="#fff" strokeWidth="1.8" /><path d="M18 67q0-3 3-4" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
      {/* Zipfelmütze */}
      <Toon d="M14 44C16 24 30 14 46 18c9 2 16 9 18 18-6-4-11-5-15-3 2 3 3 6 3 9-12-7-26-6-38 2z" fill="#ff7fb0" shade="#d14f86">
        <path d="M24 20l12 22M38 12l10 28M54 14l-4 26" stroke="#fff" strokeWidth="4.5" opacity=".85" />
      </Toon>
      <Limb d="M15 44Q33 33 52 42" fill="#fff" w={5} />
      <circle cx="65" cy="38" r="5" fill="#fff" stroke={INK} strokeWidth="2.2" />
      {[[69, 25, 0.75], [78, 13, 1.05], [94, 8, 1.45]].map(([x, y, s]) => (
        <g key={x} transform={`translate(${x} ${y}) rotate(10) scale(${s})`} fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d="M-4-5h8l-8 10h8" stroke={INK} strokeWidth="7" /><path d="M-4-5h8l-8 10h8" stroke="#ffd84d" strokeWidth="3.4" />
        </g>
      ))}
    </>,
  ],

  // Riesige Glitzeraugen, zitternde Lippe, bettelnde Pfötchen
  favor: [
    <>
      {rays(12, '#ffe0f4', 0.2)}
      <circle cx="50" cy="48" r="44" fill="#ffd9f0" opacity=".35" />
      <Toon d="M26 14C10 12 1 28 3 48c1 14 8 22 15 19 7-4 9-20 14-36z" fill="#8f4e26" shade="#6b3515" />
      <Toon d="M74 14c16-2 25 14 23 34-1 14-8 22-15 19-7-4-9-20-14-36z" fill="#8f4e26" shade="#6b3515" />
      <Toon d="M50 5c23 0 37 16 37 38S72 82 50 82 13 65 13 43 27 5 50 5z" fill="#dc9a58" shade="#b87335">
        <path d="M50 0c5 10 3 24 8 36 6 14 14 22 12 36-4 10-36 10-40 0-2-14 6-22 12-36C47 24 45 10 50 0z" fill="#fff1dc" />
      </Toon>
      <path d="M20 24q6-9 17-10M80 24q-6-9-17-10" fill="none" stroke="#6b3515" strokeWidth="4" strokeLinecap="round" />
      {[31, 69].map((x) => (
        <g key={x}>
          <ellipse cx={x} cy="42" rx="15.5" ry="17" fill="#fff" stroke={INK} strokeWidth="2.6" />
          <ellipse cx={x} cy="43" rx="13" ry="14.5" fill="#3a1a12" />
          <path d={`M${x - 11.5} 49a13 14.5 0 0 0 23 0q-11.5-7-23 0z`} fill="#a8582a" />
          <path d={`M${x - 14} 49q4 4 8 1t8 1 12-2q-3 10-14 10t-14-10z`} fill="#a9e6ff" opacity=".9" />
          <circle cx={x - 4.5} cy="35" r="5.4" fill="#fff" /><circle cx={x + 6} cy="42" r="2.8" fill="#fff" /><circle cx={x - 6} cy="46" r="1.8" fill="#fff" />
          <Sparkle x={x + 5} y={33.5} r={3.6} />
        </g>
      ))}
      <path d="M14 55c4 6 5 9 5 11a5 5 0 0 1-10 0c0-2 2-5 5-11z" fill="#7dd3ff" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
      <Blush x={27} y={66} rx={6} fill="#ff8fb0" /><Blush x={73} y={66} rx={6} fill="#ff8fb0" />
      <Nose x={50} y={59} s={1.05} />
      <path d="M50 64v5M41 74C41 69 44 68 46 70s3 1 4-1c1 2 2 3 4 1s5-1 5 4" fill="none" stroke={INK} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M45 74q5-3 10 0-1 4-5 4t-5-4z" fill="#ff8fa3" stroke={INK} strokeWidth="1.6" />
      <path d="M38 76l-2 2M62 76l2 2" stroke={INK} strokeWidth="1.8" strokeLinecap="round" />
      <g transform="translate(0 4)">
      <Limb d="M27 98Q28 90 38 86" fill="#dc9a58" w={11} /><Limb d="M73 98Q72 90 62 86" fill="#dc9a58" w={11} />
      <Toon d="M31 88c-1-8 5-11 10-10 6 0 9 5 8 10-1 6-5 8-9 8s-8-2-9-8z" fill="#fff1dc" shade="#e3bd95" />
      <Toon d="M69 88c1-8-5-11-10-10-6 0-9 5-8 10 1 6 5 8 9 8s8-2 9-8z" fill="#fff1dc" shade="#e3bd95" />
      <path d="M37 79v5M43 79v5M57 79v5M63 79v5" stroke={INK} strokeWidth="1.8" strokeLinecap="round" />
      </g>
      <Sparkle x={90} y={9} r={5} /><Sparkle x={9} y={7} r={4} /><Sparkle x={92} y={84} r={4} />
    </>,
  ],

  // Buddelt wie besessen, Karten und Knochen fliegen
  shuffle: [
    <>
      {rays(10, '#e6d9ff', 0.16)}
      {/* Dreckfontäne nach hinten */}
      <g fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" opacity=".6"><path d="M-4 76Q-10 54 0 38M44 46Q40 38 44 30M94 78Q104 70 104 60" /></g>
      <Limb d="M76 34Q86 24 80 12" fill="#fff1dc" w={6} />
      <path d="M90 26q3-7 0-14M68 22q-3-6 0-12" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
      {/* Hinterteil in der Luft */}
      <Limb d="M82 62Q90 74 86 90" fill="#e3bd95" w={9} />
      <Toon d="M40 58C46 38 62 28 76 30c14 2 19 16 15 28-3 11-10 16-20 18-12 4-28 4-33-2z" fill="#fff1dc" shade="#e3bd95">
        <path d="M66 24c16 0 30 10 26 28-12 8-26 2-29-10-2-8-1-13 3-18z" fill="#c07a3e" />
      </Toon>
      <Limb d="M71 62Q80 74 74 90" fill="#fff1dc" w={9} />
      <path d="M68 50q10 0 13 12" fill="none" stroke={INK} strokeWidth="2.2" strokeLinecap="round" />
      {/* Erdhaufen */}
      <Toon d="M-20 110V88C-10 78 4 78 14 82c10-6 22-2 28 2 10-4 18-2 24 2 12-6 28-4 36 0 8 0 12 2 18 6v18z" fill="#6b3f22" shade="#a06a3e" shift={[0, 4]}>
        <g fill="#a06a3e"><ellipse cx="66" cy="94" rx="3" ry="1.6" /><ellipse cx="92" cy="95" rx="2.4" ry="1.4" /><ellipse cx="0" cy="96" rx="2.6" ry="1.4" /></g>
      </Toon>
      <Limb d="M44 72Q56 78 56 88" fill="#fff1dc" w={8} />
      {/* Kopf */}
      <g transform="rotate(-8 34 66)">
        <Toon d="M46 48c4-10 16-16 22-10 4 5-2 12-9 15-4 2-8 3-11 3z" fill="#a8632f" shade="#7d431c" />
        <Toon d="M34 44c13 0 21 9 21 20S46 84 34 84 13 75 13 64s8-20 21-20z" fill="#fff1dc" shade="#e3bd95">
          <path d="M36 40c14 0 24 10 22 24-6 6-16 4-20-4-3-6-4-13-2-20z" fill="#c07a3e" />
        </Toon>
        <Toon d="M22 50C14 44 6 34-2 40c-5 5 1 13 8 16 4 2 8 3 11 3z" fill="#a8632f" shade="#7d431c" />
        <ellipse cx="25" cy="59" rx="7" ry="8.5" fill="#fff" stroke={INK} strokeWidth="2.2" />
        <ellipse cx="42" cy="59" rx="7" ry="8.5" fill="#fff" stroke={INK} strokeWidth="2.2" />
        <circle cx="26" cy="62" r="3.8" fill={INK} /><circle cx="41" cy="62" r="3.8" fill={INK} />
        <circle cx="24.8" cy="60.5" r="1.4" fill="#fff" /><circle cx="39.8" cy="60.5" r="1.4" fill="#fff" />
        <path d="M24 73q9 5 19 0c0 8-5 12-9.5 12S24 81 24 73z" fill="#7a1f2b" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
        <path d="M29 80c0-4 9-4 9 0v6c0 5-9 5-9 0z" fill="#ff8fa3" stroke={INK} strokeWidth="1.8" />
        <Nose x={33.5} y={70} s={1} />
        <path d="M17 71q-3 4 1 6M50 72q3 2 1 5" fill="none" stroke="#8a5630" strokeWidth="3.4" strokeLinecap="round" />
      </g>
      <Limb d="M16 78Q8 84 10 92" fill="#fff1dc" w={8} />
      <path d="M1 82q-2 6 0 11M20 86q3 4 2 8M46 84q-3 5-1 9M66 82q3 5 1 9" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" opacity=".85" />
      {/* alles, was durch die Luft fliegt */}
      <MiniCard x={10} y={18} turn={-24} s={1.15} color="#ff4b3e" />
      <MiniCard x={34} y={13} turn={14} s={1.15} color="#2dc7be" />
      <MiniCard x={102} y={44} turn={28} s={0.95} color="#f28b30" />
      <g transform="translate(57 14) rotate(-32)">
        <path d="M-8-3c-1-4-7-3-6 1-4 1-3 6 0 6 1 4 6 3 6-1H8c0 4 5 5 6 1 3 0 4-5 0-6 1-4-5-5-6-1z" fill="#fff" stroke={INK} strokeWidth="2.2" strokeLinejoin="round" />
      </g>
      <g fill="#a06a3e" stroke={INK} strokeWidth="1.8" strokeLinejoin="round">
        <path d="M22 32l6-2 5 4-3 6-7-1zM-6 34l5-2 4 4-3 5-6-2zM44 26l5-1 2 5-5 2zM20 3l4-1 2 4-4 2zM94 22l5-1 2 5-5 2zM-7 4l4-1 2 4-4 2z" />
      </g>
    </>,
  ],

  // Sherlock Schnüffel mit Riesenauge hinter der Lupe
  future: [
    <>
      {rays(10, '#d8fffb', 0.16)}
      <g transform="translate(3 7) scale(.94)">
      <Toon d="M20 112c0-24 10-32 28-32s30 8 30 32z" fill="#7a4a2a" shade="#5a3218" />
      <path d="M36 82l12 10 12-10v18H36z" fill="#fff" stroke={INK} strokeWidth="2.2" strokeLinejoin="round" />
      {/* Schlappohren */}
      <Toon d="M22 30C8 34 2 52 4 66c1 9 10 11 15 5 6-8 8-20 10-34z" fill="#8f4e26" shade="#6b3515" />
      <Toon d="M70 30c14 4 20 22 18 36-1 9-10 11-15 5-6-8-8-20-10-34z" fill="#8f4e26" shade="#6b3515" />
      <Toon d="M46 22c17 0 26 11 26 27 0 20-10 34-26 34S20 69 20 49c0-16 9-27 26-27z" fill="#dc9a58" shade="#b87335">
        <path d="M46 20c4 10 3 18 6 26 5 8 14 12 12 24-4 16-32 16-36 0-2-12 7-16 12-24 3-8 2-16 6-26z" fill="#fff1dc" />
      </Toon>
      {/* zusammengekniffenes Auge */}
      <path d="M26 47q6-5 12 0" fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round" />
      <path d="M27 51q5 2 10 0" fill="none" stroke={INK} strokeWidth="1.8" strokeLinecap="round" />
      <path d="M24 39l13 2" stroke="#6b3515" strokeWidth="4" strokeLinecap="round" />
      <path d="M46 65v4M36 70q5 6 10 0 5 6 10 0" fill="none" stroke={INK} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <Nose x={45} y={60} s={1.35} />
      <g fill={INK}><circle cx="32" cy="66" r="1" /><circle cx="34" cy="62.5" r="1" /><circle cx="59" cy="68" r="1" /></g>
      {/* Deerstalker */}
      <Toon d="M46 0c18 0 27 11 27 27H19C19 11 28 0 46 0z" fill="#b98146" shade="#8a5a2b">
        <g fill="none" stroke="#6f431c" strokeWidth="2.2" opacity=".7"><path d="M32-2q-6 14-5 32M46-2v32M60-2q6 14 5 32M16 10h60M16 19h60" /></g>
      </Toon>
      <Toon d="M19 26c-9 1-16 5-17 9 8 3 18 2 26-1 12-3 24-3 36 0 8 3 18 4 26 1-1-4-8-8-17-9-16-4-38-4-54 0z" fill="#c9955a" shade="#8a5a2b" shift={[0, -3]} />
      <path d="M46-1C40-9 32-7 33-3c1 3 7 4 13 2 6 2 12 1 13-2 1-4-7-6-13 2z" fill="#e8374f" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
      {/* Lupe */}
      <path d="M79 64l12 19" stroke={INK} strokeWidth="11" strokeLinecap="round" />
      <path d="M79 64l12 19" stroke="#8f4e26" strokeWidth="6.5" strokeLinecap="round" />
      <circle cx="68" cy="47" r="20" fill="#eafffd" stroke={INK} strokeWidth="9" />
      <circle cx="68" cy="47" r="20" fill="none" stroke="#ffd04a" strokeWidth="4.6" />
      <circle cx="66" cy="48" r="11.5" fill="#2f9e6e" stroke={INK} strokeWidth="2" /><circle cx="66" cy="48" r="6.5" fill={INK} />
      <circle cx="62" cy="43.5" r="3.6" fill="#fff" /><circle cx="70" cy="53" r="1.8" fill="#fff" />
      <path d="M54 37q12-10 27-2" fill="none" stroke="#dc9a58" strokeWidth="5" strokeLinecap="round" />
      <path d="M81 52q-2 7-7 10" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
      <Toon d="M80 82c-1-7 5-10 10-9 7 0 11 5 10 11s-5 9-10 9-10-4-10-11z" fill="#dc9a58" shade="#b87335" />
      <path d="M82 79l6 1M82 84l6 0" stroke={INK} strokeWidth="1.8" strokeLinecap="round" />
      {/* erschnüffelte Karte */}
      <circle cx="8" cy="80" r="15" fill="#8ffcf0" opacity=".35" />
      <MiniCard x={6} y={83} turn={-14} s={1.15} color="#ff4b3e" />
      {['M10 68C6 56 18 54 20 62S27 69 32 62', 'M20 86C28 90 31 83 26 80S24 71 32 68'].map((d) => (
        <g key={d} fill="none" strokeLinecap="round">
          <path d={d} stroke="#0a5a60" strokeWidth="6.4" /><path d={d} stroke="#7ffbee" strokeWidth="3.6" />
        </g>
      ))}
      <Sparkle x={-4} y={64} r={4} /><Sparkle x={18} y={98} r={4} /><Sparkle x={97} y={14} r={5} />
      </g>
    </>,
  ],

  // Mops als Ofenkartoffel in Alufolie, mit schmelzender Butter
  pug: [
    <>
      {rays(12, '#fff0cf', 0.2)}
      <circle cx="50" cy="52" r="45" fill="#fff0cf" opacity=".3" />
      <Limb d="M84 60C98 58 100 42 90 40c-8-1-10 9-3 10 5 0 6-5 3-7" fill="#e8b878" w={4.6} />
      {/* Folie hinten */}
      <Toon d="M2 58l8 0 4-10 8 6 8-8h40l8 8 8-6 4 10h8l-8 36H10z" fill="#c3ccd8" shade="#8f9bac" />
      <Toon d="M46 13c18-3 36 8 40 27 4 20-2 42-20 48-14 5-36 4-46-6C8 70 8 48 16 32c6-11 17-17 30-19z" fill="#f3c98a" shade="#cf9a54" shift={[-4, -4]}>
        <g fill="#b97f3d"><ellipse cx="22" cy="42" rx="2.4" ry="1.5" /><ellipse cx="19" cy="54" rx="1.8" ry="1.2" /><ellipse cx="78" cy="34" rx="2.4" ry="1.5" /><ellipse cx="82" cy="54" rx="2" ry="1.3" /><ellipse cx="70" cy="22" rx="1.8" ry="1.2" /><ellipse cx="29" cy="30" rx="1.6" ry="1.1" /></g>
      </Toon>
      <Toon d="M24 26C14 20 7 28 9 39c1 6 7 7 10 3 4-5 7-9 10-13z" fill="#4a3230" shade="#35211f" />
      <Toon d="M72 21c11-4 19 4 16 15-2 6-7 6-10 2-4-5-7-9-10-13z" fill="#4a3230" shade="#35211f" />
      {/* Schnauze */}
      <Toon d="M48 45c14 0 24 7 23 18S60 78 48 78 26 74 25 63s9-18 23-18z" fill="#5a3f3b" shade="#432c29" />
      <path d="M36 34q4-3 7 0M54 33q4-3 7 0" fill="none" stroke="#b97f3d" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="31" cy="47" r="11.5" fill="#fff" stroke={INK} strokeWidth="2.4" />
      <circle cx="66" cy="46" r="11.5" fill="#fff" stroke={INK} strokeWidth="2.4" />
      <circle cx="25.5" cy="49" r="5.5" fill={INK} /><circle cx="72" cy="43.5" r="5.5" fill={INK} />
      <circle cx="23.8" cy="47" r="1.9" fill="#fff" /><circle cx="70.3" cy="41.5" r="1.9" fill="#fff" />
      <path d="M41 50q7-5 14 0M42 45q6-4 12 0" fill="none" stroke={INK} strokeWidth="2.2" strokeLinecap="round" />
      <Nose x={48} y={57} s={1.05} />
      <path d="M48 62v3M37 69q6 1 11-4 5 5 11 4" fill="none" stroke={INK} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M50 68q6 1 8 0l1 6c0 5-8 5-9 0z" fill="#ff8fa3" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
      <Blush x={22} y={64} rx={4.5} /><Blush x={76} y={63} rx={4.5} />
      {/* Butter */}
      <path d="M33 22c-3 3-5 9-2 10s3-4 6-4 2 8 6 8 2-9 6-9 3 5 6 4 1-8 5-10c-4-6-22-7-27 1z" fill="#ffe45c" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
      <Toon d="M37 10l16-3 7 5-1 9-16 3-7-5z" fill="#fff07a" shade="#f2c12e" shift={[0, -7]} />
      <path d="M40 11.5l9-1.7" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
      {/* Folie vorn, Pfötchen darüber */}
      <Toon d="M-2 74l9 4 7-7 9 8 9-6 8 7 9-6 9 6 9-7 8 6 8-8 9 7 7-5-8 31H8z" fill="#e6ebf2" shade="#a3aebf" shift={[-2, -5]}>
        <path d="M14 80l6 20M32 82l-4 18M50 82l3 18M67 82l-5 18M84 80l-4 20" stroke="#a3aebf" strokeWidth="2" /><path d="M20 84l5 12M56 86l2 10M88 82l-1 12" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
      </Toon>
      <Toon d="M24 82c-1-7 4-9 8-9s8 3 7 9-4 7-7 7-7-2-8-7z" fill="#f3c98a" shade="#cf9a54" /><Toon d="M59 82c-1-7 4-9 8-9s8 3 7 9-4 7-7 7-7-2-8-7z" fill="#f3c98a" shade="#cf9a54" />
      <path d="M30 84v4M34 84v4M65 84v4M69 84v4" stroke={INK} strokeWidth="1.7" strokeLinecap="round" />
      <path d="M16 18q-4-5 0-9t0-9M28 12q-3-4 0-7" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" opacity=".75" />
    </>,
  ],

  // Baguette mit Corgi-Kopf und Baskenmütze
  corgi: [
    <>
      {rays(12, '#fff0cf', 0.2)}
      <circle cx="50" cy="52" r="45" fill="#fff0cf" opacity=".28" />
      <Limb d="M50 78v13M66 84v9" fill="#c9803a" w={8} />
      {/* Brotleib */}
      <Toon d="M28 44C38 30 52 34 68 44c16 9 31 20 35 30 3 9-4 15-15 15-18 0-40-6-54-14C22 68 20 54 28 44z" fill="#eda94e" shade="#b9692a" shift={[-3, -5]}>
        <g fill="#ffe2a8" stroke="#b9692a" strokeWidth="1.8" strokeLinejoin="round">
          <path d="M60 41c8 5 6 18-3 24-3-8-2-17 3-24zM74 48c8 5 6 17-3 23-3-8-2-16 3-23zM88 57c7 5 5 14-3 19-2-7-1-13 3-19z" />
        </g>
        <path d="M64 80q14 5 26 4" stroke="#ffd48a" strokeWidth="2.6" fill="none" strokeLinecap="round" opacity=".8" />
      </Toon>
      <Toon d="M96 64c4-6 12-4 11 2 5 2 4 9-2 9-5 0-9-5-9-11z" fill="#fff1dc" shade="#e3bd95" shift={[-1, -1]} />
      <Limb d="M38 80v11M80 87v5" fill="#fff1dc" w={8} />
      <g transform="translate(-3 1) scale(.92)">
      <Toon d="M14 34C4 20 2 6 8 2c8 0 18 12 22 22z" fill="#e2913d" shade="#b9692a"><path d="M15 28C9 18 8 10 10 8c5 2 11 10 14 16z" fill="#ffb3b8" /></Toon>
      <Toon d="M58 32C67 19 69 6 63 2c-8 0-17 11-21 21z" fill="#e2913d" shade="#b9692a"><path d="M57 27c5-9 6-17 4-19-5 2-10 9-13 15z" fill="#ffb3b8" /></Toon>
      <Toon d="M36 18c18 0 28 12 29 27 1 18-12 30-29 30S6 63 7 45C8 30 18 18 36 18z" fill="#eda94e" shade="#c9803a">
        <path d="M36 14c4 8 4 18 7 24 5 6 20 8 20 22 0 16-54 16-54 0 0-14 15-16 20-22 3-6 3-16 7-24z" fill="#fff8ea" />
      </Toon>
      <ellipse cx="23" cy="43" rx="5" ry="6.2" fill={INK} /><ellipse cx="49" cy="43" rx="5" ry="6.2" fill={INK} />
      <circle cx="21.5" cy="40.5" r="2" fill="#fff" /><circle cx="47.5" cy="40.5" r="2" fill="#fff" /><circle cx="24.5" cy="46" r="1" fill="#fff" /><circle cx="50.5" cy="46" r="1" fill="#fff" />
      <Blush x={16} y={54} /><Blush x={56} y={54} />
      <path d="M25 57q11 6 22 0c0 9-5 13-11 13s-11-4-11-13z" fill="#7a1f2b" stroke={INK} strokeWidth="2.2" strokeLinejoin="round" />
      <path d="M31 64c0-4 10-4 10 0v8c0 6-10 6-10 0z" fill="#ff8fa3" stroke={INK} strokeWidth="1.8" /><path d="M36 64v7" stroke="#d8526b" strokeWidth="1.6" strokeLinecap="round" />
      <Nose x={36} y={53} s={1.15} />
      {/* Baskenmütze */}
      <Toon d="M17 23C12 14 22 5 38 5s25 7 21 15c-3 6-14 5-22 5s-17 4-20-2z" fill="#f0394f" shade="#b01e36" shift={[-2, -3]} />
      <path d="M38 6q-1-4 2-6" fill="none" stroke={INK} strokeWidth="4.5" strokeLinecap="round" />
      <path d="M25 13q5-4 11-4" fill="none" stroke="#ff9aa6" strokeWidth="2.6" strokeLinecap="round" />
      </g>
      {/* Krümel und Brotduft */}
      <g fill="#ffd48a"><circle cx="14" cy="84" r="2" /><circle cx="21" cy="90" r="1.5" /><circle cx="8" cy="91" r="1.4" /><circle cx="97" cy="92" r="1.6" /></g>
      <path d="M80 34q-4-5 0-9t0-9M94 44q-4-5 0-9t0-9" fill="none" stroke="#fff" strokeWidth="2.8" strokeLinecap="round" opacity=".75" />
      <Sparkle x={6} y={74} r={4} />
    </>,
  ],

  // Diva mit Seitenblick und rotem Schal im Scheinwerferlicht
  shiba: [
    <>
      <path d="M-10-14H8L100 100H12z" fill="#fff0cf" opacity=".22" /><path d="M110-14H92L0 100h88z" fill="#fff0cf" opacity=".22" />
      <circle cx="50" cy="50" r="44" fill="#fff0cf" opacity=".3" />
      <g transform="translate(-1 3)">
      {/* wehendes Schalende */}
      <Toon d="M66 78c12-10 20-2 28-10 4-4 8-4 14-6-2 8 0 14 4 20-10 2-14 10-24 10-8 0-16 0-22-6z" fill="#e8374f" shade="#a81b34"><path d="M98 62l6 26" stroke="#ffd04a" strokeWidth="3" /></Toon>
      <Toon d="M12 104c0-16 14-26 36-26s38 10 38 26z" fill="#f0a045" shade="#c9742a"><path d="M34 80h28l-6 26H40z" fill="#fff6e6" /></Toon>
      <Toon d="M17 34C12 18 14 6 20 4c8 2 18 10 22 18z" fill="#f0a045" shade="#c9742a"><path d="M21 28c-3-9-2-15 0-17 5 2 10 7 13 11z" fill="#6b3515" /></Toon>
      <Toon d="M81 34c5-14 3-24-3-26-8 2-17 8-21 16z" fill="#f0a045" shade="#c9742a"><path d="M77 29c3-8 2-13 0-15-5 2-9 6-12 10z" fill="#6b3515" /></Toon>
      <Toon d="M49 14c19 0 31 11 35 28 3 10 6 14 4 20-4 14-20 22-39 22S14 76 10 62c-2-6 1-10 4-20 4-17 16-28 35-28z" fill="#f0a045" shade="#c9742a">
        <path d="M49 46c6 0 8-2 16-2 12 0 26 6 26 18 0 18-20 26-42 26S7 80 7 62c0-12 14-18 26-18 8 0 10 2 16 2z" fill="#fff6e6" />
        <ellipse cx="34" cy="27" rx="5" ry="3" fill="#fff6e6" transform="rotate(-16 34 27)" /><ellipse cx="63" cy="22" rx="5" ry="3" fill="#fff6e6" transform="rotate(-24 63 22)" />
      </Toon>
      {/* Seitenblick unter schweren Lidern */}
      {[32, 65].map((x) => (
        <g key={x}>
          <path d={`M${x - 11} 41q11-5 22 0q-1 12-11 12t-11-12z`} fill="#fff" stroke={INK} strokeWidth="2.2" strokeLinejoin="round" />
          <circle cx={x + 5} cy="45" r="4.6" fill={INK} /><circle cx={x + 6.5} cy="43.5" r="1.4" fill="#fff" />
          <path d={`M${x - 12} 41q12-7 24 0`} fill="none" stroke={INK} strokeWidth="4.6" strokeLinecap="round" />
          <path d={x < 50 ? 'M20 41l-4-3M23 38l-3-4' : 'M77 41l4-3M74 38l3-4'} stroke={INK} strokeWidth="2" strokeLinecap="round" />
        </g>
      ))}
      <path d="M22 33q8-2 16 1" fill="none" stroke={INK} strokeWidth="4.4" strokeLinecap="round" />
      <path d="M56 29q8-12 19-6" fill="none" stroke={INK} strokeWidth="4.4" strokeLinecap="round" />
      <Blush x={20} y={59} rx={5.5} /><Blush x={77} y={59} rx={5.5} />
      <Nose x={49} y={56} s={1.15} />
      <path d="M49 62v3M38 67q6 3 11-2 9 8 20-4" fill="none" stroke={INK} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M67 58q4 1 4 5" fill="none" stroke={INK} strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="37" cy="71" r="1.5" fill={INK} />
      {/* Schal */}
      <Toon d="M10 78c10 8 24 10 40 9s28-4 36-12c4 6 4 12 0 17-10 8-24 11-38 11S16 101 10 94c-3-5-3-11 0-16z" fill="#e8374f" shade="#a81b34" shift={[-1, -5]} />
      <path d="M20 88q10 6 20 6M58 94q12-1 20-7" fill="none" stroke="#a81b34" strokeWidth="2.6" strokeLinecap="round" />
      </g>
      <Sparkle x={4} y={26} r={8} /><Sparkle x={93} y={36} r={7} /><Sparkle x={51} y={2} r={5} fill="#fff3b0" /><Sparkle x={3} y={60} r={4} fill="#fff3b0" />
    </>,
  ],

  // Dackel im Hotdog-Brötchen
  dachshund: [
    <>
      {rays(12, '#ffe6c4', 0.18)}
      <circle cx="50" cy="52" r="45" fill="#ffe6c4" opacity=".26" />
      <ellipse cx="54" cy="95" rx="44" ry="5" fill="#1f0f07" opacity=".5" />
      <Limb d="M98 58Q108 52 106 40" fill="#b5472c" w={5} />
      <Limb d="M34 84v8M46 86v7M78 86v7M90 84v8" fill="#8f3520" w={7.5} />
      {/* hinteres Brötchen */}
      <Toon d="M22 56c2-12 14-17 38-17s40 5 44 17c2 8-4 14-14 14H34c-8 0-13-6-12-14z" fill="#e8a44c" shade="#b9702a" shift={[0, -5]} />
      {/* Wurstkörper */}
      <Toon d="M24 52h70c12 0 14 20 0 22H30z" fill="#cf5a38" shade="#9a3820" shift={[0, -5]} />
      <path d="M34 60q4.5-9 9 0t9 0 9 0 9 0 9 0 9 0" fill="none" stroke={INK} strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M34 60q4.5-9 9 0t9 0 9 0 9 0 9 0 9 0" fill="none" stroke="#ffd92e" strokeWidth="4.4" strokeLinecap="round" strokeLinejoin="round" />
      {/* vorderes Brötchen */}
      <Toon d="M20 74c0-7 6-9 14-8 20 3 40 3 60 0 8-1 13 3 12 9-2 10-14 14-46 14S21 85 20 74z" fill="#ffc870" shade="#cf8a35" shift={[-1, -6]}>
        <g fill="#fff1c9"><ellipse cx="38" cy="75" rx="2.2" ry="1.2" transform="rotate(-20 38 75)" /><ellipse cx="54" cy="78" rx="2.2" ry="1.2" /><ellipse cx="70" cy="75" rx="2.2" ry="1.2" transform="rotate(24 70 75)" /><ellipse cx="86" cy="77" rx="2.2" ry="1.2" transform="rotate(-14 86 77)" /><ellipse cx="46" cy="83" rx="2" ry="1.1" /><ellipse cx="78" cy="83" rx="2" ry="1.1" /></g>
      </Toon>
      {/* Hals und Kopf */}
      <Toon d="M28 40c10 0 18 6 18 18 0 10-6 18-14 18s-14-8-14-18z" fill="#cf5a38" shade="#9a3820" />
      <Toon d="M36 8c14 0 22 9 22 20S48 48 36 48c-6 0-9 2-14 3-9 3-20 1-22-6-1-6 5-9 11-11 5-2 6-5 8-10C22 14 26 8 36 8z" fill="#cf5a38" shade="#9a3820">
        <path d="M-4 46c8-4 18-2 26-6 6-2 10 2 6 8-8 10-30 10-32-2z" fill="#f0a566" />
      </Toon>
      <Toon d="M46 16c10-3 18 6 18 20 0 11-4 20-11 20-8 0-11-9-11-20 0-8 0-17 4-20z" fill="#8f3520" shade="#6a2412" />
      <ellipse cx="29" cy="24" rx="6.5" ry="7.5" fill="#fff" stroke={INK} strokeWidth="2.2" />
      <circle cx="27.5" cy="25" r="4" fill={INK} /><circle cx="26" cy="23.3" r="1.5" fill="#fff" />
      <path d="M25 14.5q4-3 8-1" fill="none" stroke="#f0a566" strokeWidth="3.6" strokeLinecap="round" />
      <Nose x={3} y={36} s={1.2} />
      <path d="M8 45q12 3 22-5" fill="none" stroke={INK} strokeWidth="2.4" strokeLinecap="round" /><path d="M29 37q3 1 3 4" fill="none" stroke={INK} strokeWidth="2.2" strokeLinecap="round" />
      <path d="M14 45.5q5 0 9-2l1 6c0 5-8 6-9 1z" fill="#ff8fa3" stroke={INK} strokeWidth="1.8" strokeLinejoin="round" />
      <Blush x={36} y={35} rx={4} />
      {/* Halsband */}
      <path d="M20 60q12 8 25 2" fill="none" stroke={INK} strokeWidth="8" strokeLinecap="round" /><path d="M20 60q12 8 25 2" fill="none" stroke="#3fae6b" strokeWidth="4" strokeLinecap="round" />
      <circle cx="30" cy="67" r="4" fill="#ffd84d" stroke={INK} strokeWidth="2" />
      <path d="M72 32q-4-5 0-9t0-9M86 34q-4-5 0-9t0-8" fill="none" stroke="#fff" strokeWidth="2.8" strokeLinecap="round" opacity=".75" />
      <Sparkle x={8} y={14} r={5} />
    </>,
  ],

  // Afro, Sternbrille und Discokugel
  poodle: [
    <>
      {['#ff5d9e', '#ffd84d', '#5af0ff', '#8dff8a', '#ff5d9e', '#ffd84d', '#5af0ff', '#8dff8a'].map((c, i) => (
        <path key={i} d="M48 40l-10-120h20z" fill={c} opacity=".3" transform={`rotate(${i * 45 + 22} 48 40)`} />
      ))}
      <Limb d="M70 94Q92 84 90 40" fill="#ffe3f1" w={9} />
      <path d={cloud(91, 50, 8, 6, 7)} fill="#fff" stroke={INK} strokeWidth="2.2" />
      <Sole x={91} y={30} s={1.05} turn={12} fill="#ffe3f1" shade="#eeb0d2" />
      <path d="M79 20l-4-4M106 22l4-4M108 34l5 1" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
      <Toon d={cloud(46, 94, 26, 14, 11)} fill="#fff" shade="#eeb0d2" />
      <Toon d={cloud(46, 25, 30, 22, 13)} fill="#fff" shade="#eeb0d2" shift={[-4, -5]}>
        <g fill="none" stroke="#eeb0d2" strokeWidth="2.4" strokeLinecap="round"><path d="M30 14q4-4 8 0M50 8q4-4 8 0M22 26q4-4 8 0M42 20q4-4 8 0M62 22q4-4 8 0" /></g>
      </Toon>
      <Toon d={cloud(13, 54, 9, 14, 9)} fill="#fff" shade="#eeb0d2" /><Toon d={cloud(77, 55, 9, 14, 9)} fill="#fff" shade="#eeb0d2" />
      <Toon d="M46 32c15 0 23 8 23 20 0 10-6 14-10 18-3 6-7 9-13 9s-10-3-13-9c-4-4-10-8-10-18 0-12 8-20 23-20z" fill="#ffe3f1" shade="#eeb0d2" />
      <path d="M36 67q10 6 20 0c0 7-5 10-10 10s-10-3-10-10z" fill="#7a1f2b" stroke={INK} strokeWidth="2" strokeLinejoin="round" /><path d="M41 73q5-4 10 0-2 4-5 4t-5-4z" fill="#ff8fa3" />
      <Nose x={46} y={63} s={1.05} />
      <Blush x={30} y={64} rx={4.5} /><Blush x={62} y={64} rx={4.5} />
      <path d="M38 49q8-4 16 0" fill="none" stroke={INK} strokeWidth="4" />
      {[29, 63].map((x) => (
        <g key={x}>
          <path d={burst(x, 49, 18, 9, 5)} fill="#ffc21f" stroke={INK} strokeWidth="2.6" strokeLinejoin="round" />
          <path d={burst(x, 49, 11.5, 6, 5)} fill="#5a1a6b" stroke="#a86a00" strokeWidth="1.2" strokeLinejoin="round" />
          <path d={`M${x - 4} 47l4-4M${x - 2} 51l6-6`} stroke="#fff" strokeWidth="2" strokeLinecap="round" />
        </g>
      ))}
      {/* Halsband mit Discokugel */}
      <path d="M26 82q20 9 40 0" fill="none" stroke={INK} strokeWidth="9" strokeLinecap="round" /><path d="M26 82q20 9 40 0" fill="none" stroke="#35d0e8" strokeWidth="5" strokeLinecap="round" />
      <Toon d="M46 81a9 9 0 0 1 0 18 9 9 0 0 1 0-18z" fill="#e8f4ff" shade="#8fa6c9" shift={[-2, -2]}>
        <path d="M37 87h18M36 92h20M46 80v20M41 81q-3 9 0 18M51 81q3 9 0 18" fill="none" stroke="#5c7299" strokeWidth="1.2" /><path d="M42 87.5h3.5v4H42z" fill="#ff8ad0" /><path d="M47 87.5h3v4h-3z" fill="#fff" />
      </Toon>
      <Sparkle x={58} y={86} r={5} /><Sparkle x={7} y={12} r={7} /><Sparkle x={3} y={84} r={5} fill="#ffe27a" /><Sparkle x={104} y={66} r={5} fill="#ffe27a" /><Sparkle x={80} y={78} r={3.5} />
    </>,
  ],
};

const ALL_ART: Record<BarkCardKind, ReactNode[]> = {
  ...ART,
  boom: [...ART.boom, ...(ART_PACK_A.boom ?? [])],
  defuse: [...ART.defuse, ...(ART_PACK_A.defuse ?? [])],
  nope: [...ART.nope, ...(ART_PACK_A.nope ?? [])],
  attack: [...ART.attack, ...(ART_PACK_A.attack ?? [])],
  skip: [...ART.skip, ...(ART_PACK_B.skip ?? [])],
  favor: [...ART.favor, ...(ART_PACK_B.favor ?? [])],
  shuffle: [...ART.shuffle, ...(ART_PACK_B.shuffle ?? [])],
  future: [...ART.future, ...(ART_PACK_B.future ?? [])],
};

export function BarkCardArt({ kind, variant = 0 }: { kind: BarkCardKind; variant?: number }) {
  const variants = ALL_ART[kind];
  const idx = ((variant % variants.length) + variants.length) % variants.length;
  // Seitlich und oben darf das Bild bis zum Rahmen laufen, unten endet es am Namensband
  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="xMidYMax meet"
      className="size-full overflow-visible"
      style={{ clipPath: 'inset(-20% -20% 0)' }}
      aria-hidden
    >
      {variants[idx]}
    </svg>
  );
}
