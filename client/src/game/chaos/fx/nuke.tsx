import { BOARD, CELL } from '@/game/geometry';
import { type Fx } from '../store';
import { OnTop } from './top';
import { CENTER, css, gameSeconds, useNow } from './util';

// Nuke

// Die Felder auf der Mittellinie fliegen mit in die Luft, also reicht die Zone ein
// halbes Feld darüber hinaus, damit sie ganz drin liegen
const OVER = CELL / 2 + 8;

const HALVES = [
  { x: 0, y: 0, width: BOARD, height: CENTER + OVER },
  { x: CENTER - OVER, y: 0, width: CENTER + OVER, height: BOARD },
  { x: 0, y: CENTER - OVER, width: BOARD, height: CENTER + OVER },
  { x: 0, y: 0, width: CENTER + OVER, height: BOARD },
];

const NUKE_DROP = 1800; // ms, so lange fällt die Bombe

export function Nuke({ nuke }: { nuke: NonNullable<Fx['nuke']> }) {
  const now = useNow(40);
  const half = HALVES[nuke.half];
  const mid = { x: half.x + half.width / 2, y: half.y + half.height / 2 };
  const left = Math.max(0, nuke.until - now);
  const s = gameSeconds(left, nuke.total, 10_000);
  const fall = 1 - left / nuke.total; // für den Schatten, wächst die ganze Zeit
  // Die Bombe selbst kommt erst in der letzten Sekunde, schnell und klein
  const drop = Math.min(1, Math.max(0, 1 - left / NUKE_DROP));
  return (
    <g>
      <defs>
        <clipPath id="chaos-nuke-half"><rect {...half} rx="30" /></clipPath>
        <pattern id="chaos-hazard" width="60" height="60" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="60" height="60" fill="#ffd43b" /><rect width="30" height="60" fill="#1d1600" />
        </pattern>
        <linearGradient id="chaos-nuke-green" x1="0" x2="1">
          <stop offset="0" stopColor="#33491a" /><stop offset=".3" stopColor="#8fae4a" /><stop offset=".5" stopColor="#7d9a3c" /><stop offset="1" stopColor="#2c3f15" />
        </linearGradient>
      </defs>
      {!nuke.boom && (
        <>
          <g clipPath="url(#chaos-nuke-half)">
            <rect {...half} className="chaos-nuke-zone" />
            <rect {...half} fill="none" stroke="url(#chaos-hazard)" strokeWidth="36" className="chaos-nuke-tape" />
          </g>
          {/* Schatten der Bombe wird größer, je näher sie kommt. Beim Aufschlag ist er so breit wie die Bombe */}
          <ellipse cx={mid.x} cy={mid.y + 40} rx={20 + fall * 55} ry={7 + fall * 17} fill="#000" opacity={0.12 + fall * 0.38} />
          {drop > 0 && (
            <g transform={`translate(${mid.x} ${mid.y - 42 - (1 - drop ** 2) * 900}) scale(${0.42 + drop * 0.18})`}>
              <g className="chaos-nuke-wobble"><NukeBomb /></g>
            </g>
          )}
          {/* Der Countdown liegt über der fallenden Bombe und dem Stapel */}
          <OnTop><text key={s} className="chaos-nuke-count" x={mid.x} y={mid.y - 150} textAnchor="middle">{s}</text></OnTop>
        </>
      )}
      {nuke.boom && (
        <g>
          <rect width={BOARD} height={BOARD} fill="#fff4d6" className="chaos-nuke-flash" />
          <g transform={`translate(${mid.x} ${mid.y})`}>
            <Explosion />
            <text className="chaos-boom-text" y="40" textAnchor="middle">KABOOM!</text>
          </g>
        </g>
      )}
    </g>
  );
}

// Explosion um 0,0: Feuerball, Flammenwolken nach außen, Funken, dann Rauch, der aufsteigt.
// Die Zufallswerte sind fest, damit jede Nuke gleich aussieht.
const BLAST = Array.from({ length: 14 }, (_, i) => {
  const a = (i / 14) * Math.PI * 2 + ((i * 37) % 10) / 20;
  const d = 130 + ((i * 71) % 110);
  return { dx: Math.cos(a) * d, dy: Math.sin(a) * d * 0.8, r: 60 + ((i * 29) % 45), delay: (i % 4) * 40 };
});

const SPARKS = Array.from({ length: 18 }, (_, i) => {
  const a = (i / 18) * Math.PI * 2 + 0.17;
  const d = 260 + ((i * 53) % 140);
  return { dx: Math.cos(a) * d, dy: Math.sin(a) * d, turn: (a * 180) / Math.PI };
});

function Explosion() {
  return (
    <g>
      <defs>
        <radialGradient id="chaos-fire">
          <stop offset="0" stopColor="#fffbe8" /><stop offset=".3" stopColor="#ffe066" /><stop offset=".6" stopColor="#ff8a1f" />
          <stop offset=".85" stopColor="#d6361f" stopOpacity=".85" /><stop offset="1" stopColor="#d6361f" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="chaos-smoke">
          <stop offset="0" stopColor="#4a3c38" stopOpacity=".9" /><stop offset=".7" stopColor="#3a302d" stopOpacity=".6" /><stop offset="1" stopColor="#3a302d" stopOpacity="0" />
        </radialGradient>
      </defs>
      {/* Rauch zuerst, damit das Feuer darüber liegt */}
      {BLAST.map((b, i) => (
        <circle
          key={`s${i}`} r={b.r * 1.2} fill="url(#chaos-smoke)" className="chaos-blast-smoke"
          style={css({ '--dx': `${b.dx * 0.8}px`, '--dy': `${b.dy * 0.8 - 90}px`, animationDelay: `${350 + b.delay * 2}ms` })}
        />
      ))}
      <circle r="230" fill="url(#chaos-fire)" className="chaos-nuke-core" />
      {BLAST.map((b, i) => (
        <circle
          key={`f${i}`} r={b.r} fill="url(#chaos-fire)" className="chaos-blast-puff"
          style={css({ '--dx': `${b.dx}px`, '--dy': `${b.dy}px`, animationDelay: `${b.delay}ms` })}
        />
      ))}
      {SPARKS.map((s, i) => (
        <path
          key={`k${i}`} d="M0 0h-34" stroke="#fff2b0" strokeWidth="7" strokeLinecap="round" className="chaos-blast-spark"
          style={css({ '--dx': `${s.dx}px`, '--dy': `${s.dy}px`, '--turn': `${s.turn}deg` })}
        />
      ))}
      <circle r="300" className="chaos-shock" />
    </g>
  );
}

// Dicke, runde Fliegerbombe, Spitze nach unten, Leitwerk oben, mit Strahlenzeichen
function NukeBomb() {
  const blade = (a: number) => {
    const p = (r: number, d: number) => {
      const rad = ((a + d) * Math.PI) / 180;
      return `${(r * Math.cos(rad)).toFixed(1)} ${(r * Math.sin(rad)).toFixed(1)}`;
    };
    return `M${p(10, -30)}L${p(36, -30)}A36 36 0 0 1 ${p(36, 30)}L${p(10, 30)}A10 10 0 0 0 ${p(10, -30)}z`;
  };
  return (
    <g>
      {/* Leitwerk */}
      <path d="M-30-112-88-196-84-118-36-84z" fill="#56782a" stroke="#18230a" strokeWidth="6" strokeLinejoin="round" />
      <path d="M30-112 88-196 84-118 36-84z" fill="#3f5a1e" stroke="#18230a" strokeWidth="6" strokeLinejoin="round" />
      <path d="M-50-196h100" stroke="#18230a" strokeWidth="6" strokeLinecap="round" />
      <path d="M-7-205h14v120h-14z" fill="#2f4316" stroke="#18230a" strokeWidth="5" />
      {/* Körper: Heck schmal, unten dick und rund */}
      <path d="M-40-118C-90-70-96 50-72 104C-50 150 50 150 72 104C96 50 90-70 40-118C26-132-26-132-40-118z" fill="url(#chaos-nuke-green)" stroke="#18230a" strokeWidth="7" />
      <path d="M-36-96C-66-50-70 40-54 88" fill="none" stroke="#d6eb98" strokeWidth="10" strokeLinecap="round" opacity=".45" />
      <path d="M-62-62Q0-48 62-62" fill="none" stroke="#18230a" strokeWidth="4" opacity=".5" />
      <path d="M-82 72Q0 88 82 72" fill="none" stroke="#18230a" strokeWidth="4" opacity=".5" />
      {[-48, 48].map((x) => <circle key={x} cx={x} cy="-55" r="3.5" fill="#18230a" opacity=".55" />)}
      <circle cy="14" r="46" fill="#ffd43b" stroke="#1d1600" strokeWidth="6" />
      {[-90, 30, 150].map((a) => <path key={a} d={blade(a)} transform="translate(0 14)" fill="#1d1600" />)}
      <circle cy="14" r="6.5" fill="#1d1600" />
    </g>
  );
}
