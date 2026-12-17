import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { SEAT_COLORS } from '@/game/colors';
import { useGame } from '@/game/gameStore';
import { BOARD, CELL, armOf, backAngle, fieldOf, goalFields, ringFields, ringIndex, yardFields, type Point } from '@/game/geometry';
import { Springboard } from '@/game/Springboard';
import type { GameView } from '@/game/types';
import { ChaosArt } from './ChaosCard';
import { fogFields, pointOfField, tornadoLanded, useChaos, type Fx, type Target, type Tornado as TornadoFx } from './store';

// Alles, was die Events auf dem Brett zeigen. Liegt als zweites SVG mit demselben
// Koordinatensystem genau über dem Brett. Grundsatz: nichts deckt ein anderes Feld zu.

const CENTER = BOARD / 2;
const NEUTRAL = '#7c8597';
const colorOf = (seat: number) => SEAT_COLORS[seat]?.main ?? NEUTRAL;
const css = (vars: Record<string, string>) => vars as CSSProperties;

export function BoardFx() {
  const fx = useChaos((s) => s.fx);
  const pick = useChaos((s) => s.pick);
  const heat = useChaos((s) => s.heat);
  const view = useGame((s) => s.view);
  if (!view) return null;
  return (
    <svg viewBox={`0 0 ${BOARD} ${BOARD}`} className="chaos-fx" aria-hidden>
      <defs>
        {/* Nebel und Wind bleiben auf dem Brett */}
        <clipPath id="chaos-board-clip"><rect x="-18" y="-18" width={BOARD + 36} height={BOARD + 36} rx="28" /></clipPath>
        <radialGradient id="chaos-bomb-body" cx=".35" cy=".3" r=".75">
          <stop offset="0" stopColor="#7d8596" /><stop offset=".35" stopColor="#3a3f4b" /><stop offset="1" stopColor="#0d0f14" />
        </radialGradient>
      </defs>
      {fx.chest && heat && <Heat scores={fx.chest.scores} view={view} />}
      {fx.train && <Rails train={fx.train} view={view} />}
      {fx.chest && <Chest chest={fx.chest} view={view} />}
      {fx.potato && <PotatoZone potato={fx.potato} view={view} />}
      {fx.bombs.map((b) => <MiniBomb key={b.id} bomb={b} view={view} />)}
      {fx.drops.map((d) => <Drop key={d.id} drop={d} view={view} />)}
      {fx.train && <Train train={fx.train} view={view} />}
      {fx.golds.map((g) => <Follow key={g.id} seat={g.seat} figure={g.figure}><GoldAura until={g.until} /></Follow>)}
      {fx.crown && <Follow seat={fx.crown.seat} figure={fx.crown.figure} body><Crown key={fx.crown.hop} /></Follow>}
      {fx.potato && <Follow seat={fx.potato.seat} figure={fx.potato.figure} body><Potato key={fx.potato.hop} potato={fx.potato} /></Follow>}
      {fx.swirls.map((s) => <Swirl key={s.id} a={s.a} b={s.b} />)}
      {fx.fog && (view.you < 0 ? <Haze leaving={!!fx.fog.leaving} /> : <Fog leaving={!!fx.fog.leaving} view={view} />)}
      {fx.tornado && <Tornado tornado={fx.tornado} view={view} />}
      {fx.nuke && <Nuke nuke={fx.nuke} />}
      {fx.booms.map((b) => <Boom key={b.id} at={b.at} size={b.size} />)}
      {fx.poofs.map((p) => <Poof key={p.id} at={p.at} color={p.color} />)}
      {pick?.type === 'figure' && pick.options.map((o) => (
        <Follow key={`${o.seat}-${o.figure}`} seat={o.seat} figure={o.figure}>
          <circle r="50" cy="-8" className="chaos-pick" onClick={() => { useChaos.setState({ pick: null }); pick.done(o); }} />
        </Follow>
      ))}
      {pick?.type === 'field' && pick.fields.map((f) => {
        const p = pointOfField(view, f);
        return (
          <circle
            key={f} cx={p.x} cy={p.y} r="44" className="chaos-pick chaos-pick-field"
            onClick={() => { useChaos.setState({ pick: null }); pick.done(f); }}
          />
        );
      })}
    </svg>
  );
}

// Hängt sich an eine Figur: liest jedes Bild die Position, die Piece gerade zeigt.
// body: auch den Hüpfer beim Laufen mitmachen, für Dinge, die an der Figur hängen.
function Follow({ seat, figure, body, children }: { seat: number; figure: number; body?: boolean; children: ReactNode }) {
  const ref = useRef<SVGGElement>(null);
  const hop = useRef<SVGGElement>(null);
  useLayoutEffect(() => {
    let frame = 0;
    const tick = () => {
      const piece = document.querySelector<SVGGElement>(`.chaos-board .game-board [data-piece="${seat}-${figure}"]`);
      const place = piece?.getAttribute('transform');
      if (place) ref.current?.setAttribute('transform', place);
      // Ist die Figur versteckt (Nebel, Zug, Sturm), ist es auch, was an ihr hängt
      if (ref.current && piece) ref.current.style.opacity = getComputedStyle(piece).opacity;
      if (body) {
        const jump = piece?.querySelector(':scope > g')?.getAttribute('transform');
        hop.current?.setAttribute('transform', jump ? jump.replace(/rotate\([^)]*\)/, '') : '');
      }
      frame = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [seat, figure, body]);
  return <g ref={ref}><g ref={hop}>{children}</g></g>;
}

// Ring, der von voll nach leer läuft
function TimerRing({ r, total, until, color, width = 6 }: { r: number; total: number; until: number; color: string; width?: number }) {
  const ref = useRef<SVGCircleElement>(null);
  const length = 2 * Math.PI * r;
  useLayoutEffect(() => {
    const drain = ref.current?.animate([{ strokeDashoffset: 0 }, { strokeDashoffset: length }], { duration: total, easing: 'linear', fill: 'forwards' });
    if (drain) drain.currentTime = Math.max(0, total - (until - Date.now()));
    return () => drain?.cancel();
  }, [total, until, length]);
  return (
    <g transform="rotate(-90)">
      <circle r={r} fill="none" stroke="rgb(0 0 0 / .45)" strokeWidth={width + 4} />
      <circle ref={ref} r={r} fill="none" stroke={color} strokeWidth={width} strokeDasharray={length} strokeLinecap="round" />
    </g>
  );
}

function useNow(every = 80) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), every);
    return () => clearInterval(timer);
  }, [every]);
  return now;
}

// Sekunden wie im Spiel, auch wenn die Testseite schneller läuft
const gameSeconds = (left: number, total: number, real: number) => Math.ceil((left / total) * (real / 1000));

// ---------- Bombe (Mini-Bombe und heiße Kartoffel) ----------

// Runde Bombe mit Zündschnur, die abbrennt. Die Zahl steht auf der Bombe.
function BombBall({ r, left, total, real, panic }: { r: number; left: number; total: number; real: number; panic?: boolean }) {
  const burn = Math.max(0, Math.min(1, left / total));
  const s = gameSeconds(left, total, real);
  // Schnur als Kurve vom Deckel weg, sie brennt von außen her ab
  const p0 = { x: r * 0.5, y: -r * 1.0 };
  const p1 = { x: r * 0.7, y: -r * 1.7 };
  const p2 = { x: r * 1.3, y: -r * 1.65 };
  const at = (t: number) => ({
    x: (1 - t) ** 2 * p0.x + 2 * (1 - t) * t * p1.x + t * t * p2.x,
    y: (1 - t) ** 2 * p0.y + 2 * (1 - t) * t * p1.y + t * t * p2.y,
  });
  // Teilkurve von 0 bis burn (de Casteljau)
  const q1 = { x: p0.x + (p1.x - p0.x) * burn, y: p0.y + (p1.y - p0.y) * burn };
  const end = at(burn);
  return (
    <g className={panic ? 'chaos-bombball chaos-bombball-panic' : 'chaos-bombball'}>
      <ellipse cy={r * 0.92} rx={r * 0.85} ry={r * 0.28} fill="#000" opacity=".35" />
      {burn > 0.02 && <path d={`M${p0.x} ${p0.y}Q${q1.x} ${q1.y} ${end.x} ${end.y}`} fill="none" stroke="#c9a36a" strokeWidth={r * 0.16} strokeLinecap="round" />}
      <rect x={r * 0.18} y={-r * 1.15} width={r * 0.55} height={r * 0.42} rx={r * 0.08} fill="#8a919e" stroke="#05060a" strokeWidth={r * 0.07} transform={`rotate(30 ${r * 0.45} ${-r * 0.94})`} />
      <circle r={r} fill="url(#chaos-bomb-body)" stroke="#05060a" strokeWidth={r * 0.08} />
      {panic && <circle r={r} className="chaos-bomb-glow" />}
      <ellipse cx={-r * 0.42} cy={-r * 0.45} rx={r * 0.24} ry={r * 0.14} fill="#fff" opacity=".45" transform={`rotate(-35 ${-r * 0.42} ${-r * 0.45})`} />
      {burn > 0.02 && (
        <g transform={`translate(${end.x} ${end.y})`}>
          <g className="chaos-spark">
            <path d={`M0 ${-r * 0.55}L${r * 0.13} ${-r * 0.13}L${r * 0.55} 0L${r * 0.13} ${r * 0.13}L0 ${r * 0.55}L${-r * 0.13} ${r * 0.13}L${-r * 0.55} 0L${-r * 0.13} ${-r * 0.13}z`} fill="#ffe27a" />
            <circle r={r * 0.16} fill="#fff" />
          </g>
        </g>
      )}
      <text key={s} y={r * 0.37} textAnchor="middle" className="chaos-bomb-digit" fontSize={r * 1.05}>{s > 0 ? s : ''}</text>
    </g>
  );
}

function MiniBomb({ bomb, view }: { bomb: Fx['bombs'][number]; view: GameView }) {
  const now = useNow();
  const p = pointOfField(view, bomb.field);
  const left = Math.max(0, bomb.until - now);
  return (
    <g>
      <Danger view={view} field={bomb.field} />
      <g transform={`translate(${p.x} ${p.y + 4})`}>
        <g className="chaos-bomb-drop">
          <BombBall r={26} left={left} total={bomb.total} real={3000} panic={left < bomb.total * 0.34} />
        </g>
      </g>
    </g>
  );
}

// Hängt rechts an der Figur, so bleibt das Feld frei
function Potato({ potato }: { potato: NonNullable<Fx['potato']> }) {
  const now = useNow();
  const left = Math.max(0, potato.until - now);
  return (
    <g transform="translate(28 6)">
      <g className="chaos-potato-hop">
        <BombBall r={15} left={left} total={potato.total} real={15_000} panic={left < potato.total * 0.25} />
      </g>
    </g>
  );
}

// Die letzten Sekunden: wo es gleich knallt
function PotatoZone({ potato, view }: { potato: NonNullable<Fx['potato']>; view: GameView }) {
  const now = useNow(200);
  const pos = view.seats[potato.seat].figures[potato.figure].pos;
  if (potato.until - now > potato.total * 0.25 || pos < 0 || pos >= 40) return null;
  return <Danger view={view} field={fieldOf(view, potato.seat, pos)} />;
}

function Danger({ view, field }: { view: GameView; field: number }) {
  return (
    <g>
      {[-2, -1, 0, 1, 2].map((d) => {
        const p = pointOfField(view, (field + d + 40) % 40);
        return <circle key={d} cx={p.x} cy={p.y} r="46" className="chaos-danger" style={{ animationDelay: `${Math.abs(d) * 60}ms` }} />;
      })}
    </g>
  );
}

// ---------- Nuke ----------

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

function Nuke({ nuke }: { nuke: NonNullable<Fx['nuke']> }) {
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
          <text key={s} className="chaos-nuke-count" x={mid.x} y={mid.y - 150} textAnchor="middle">{s}</text>
          {drop > 0 && (
            <g transform={`translate(${mid.x} ${mid.y - 42 - (1 - drop ** 2) * 900}) scale(${0.42 + drop * 0.18})`}>
              <g className="chaos-nuke-wobble"><NukeBomb /></g>
            </g>
          )}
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

// ---------- Nebel ----------

// Nur die Felder der Bahn verschwinden. Sichtbar bleibt, was bis zwei Felder vor
// und hinter den eigenen Figuren liegt. Gegner auf verdeckten Feldern sind weg.
function Fog({ leaving, view }: { leaving: boolean; view: GameView }) {
  const you = view.you;
  // Was man sieht, folgt den eigenen Figuren Schritt für Schritt, nicht erst am Ziel
  const [live, setLive] = useState<Set<number> | null>(null);
  const seen = useMemo(() => live ?? fogFields(view), [live, view]);

  useEffect(() => {
    const ring: number[] = [];
    for (let f = 0; f < 40; f++) ring[ringIndex(view, f)] = f;
    const pieces = () => [...document.querySelectorAll<SVGGElement>('.chaos-board .game-board [data-piece]')]
      .filter((el) => !el.dataset.piece!.startsWith(`${you}-`));
    const traps = () => [...document.querySelectorAll<SVGGElement>('.chaos-board .game-board .game-spring')];
    // Die Spur einer fremden Figur verrät sonst, wohin sie im Nebel läuft
    const ways = () => [...document.querySelectorAll<SVGGElement>('.chaos-board .game-board [data-way] [data-at]')]
      .filter((el) => !el.closest<SVGGElement>('[data-way]')!.dataset.way!.startsWith(`${you}-`));
    // Verdeckt ist alles, was nicht auf einem sichtbaren Feld steht, auch Haus und Ziel der anderen
    const own = () => [...document.querySelectorAll<SVGGElement>('.chaos-board .game-board [data-piece]')]
      .filter((el) => el.dataset.piece!.startsWith(`${you}-`));
    const ringAt = (x: number, y: number) => {
      const near = ringFields.findIndex((p) => Math.hypot(p.x - x, p.y - y) < 55);
      return near < 0 ? -1 : ring[near];
    };
    let now = new Set<number>();
    let key = '';
    const coverAt = (x: number, y: number) => {
      const field = ringAt(x, y);
      return field < 0 || !now.has(field);
    };
    const place = (el: Element) => {
      // die Position steht im ersten Vorfahren mit translate
      for (let node: Element | null = el; node && node.tagName !== 'svg'; node = node.parentElement) {
        const m = /translate\(([-\d.]+)[ ,]+([-\d.]+)\)/.exec(node.getAttribute('transform') ?? '');
        if (m) return { x: Number(m[1]), y: Number(m[2]) };
      }
      return null;
    };
    let frame = 0;
    const tick = () => {
      const next = new Set<number>([fieldOf(view, you, 0)]);
      own().forEach((el) => {
        const p = place(el);
        const field = p ? ringAt(p.x, p.y) : -1;
        if (field >= 0) for (let d = -2; d <= 2; d++) next.add((field + d + 40) % 40);
      });
      const nextKey = [...next].sort((a, b) => a - b).join();
      if (nextKey !== key) {
        key = nextKey;
        now = next;
        setLive(next);
      }
      [...pieces(), ...traps()].forEach((el) => {
        const p = place(el);
        const cover = !leaving && !!p && coverAt(p.x, p.y);
        // nur schreiben, wenn sich etwas ändert, sonst rechnet der Browser jedes Bild neu
        const want = cover ? '0' : '';
        if (el.style.opacity === want) return;
        el.style.transition = 'opacity .3s';
        el.style.opacity = want;
      });
      // über visibility, die Opazität der Spur gehört ihrer eigenen Animation
      ways().forEach((el) => {
        const [x, y] = el.dataset.at!.split(' ').map(Number);
        const want = !leaving && coverAt(x, y) ? 'hidden' : '';
        if (el.style.visibility !== want) el.style.visibility = want;
      });
      frame = requestAnimationFrame(tick);
    };
    tick();
    return () => {
      cancelAnimationFrame(frame);
      [...pieces(), ...traps()].forEach((el) => { el.style.opacity = ''; });
      ways().forEach((el) => { el.style.visibility = ''; });
    };
  }, [view, leaving, you]);

  // Eigene Startecke, Startfeld und Ziel bleiben sichtbar, dazu alle Felder in Sichtweite
  const arm = armOf(view, you);
  const holes = [
    ...[...seen].map((f) => ({ key: `f${f}`, p: pointOfField(view, f), r: 50 })),
    ...goalFields(arm).map((p, i) => ({ key: `g${i}`, p, r: 50 })),
    ...yardFields(arm).map((p, i) => ({ key: `y${i}`, p, r: 54 })),
  ];
  return (
    <g className={leaving ? 'chaos-fog chaos-fog-leaving' : 'chaos-fog'} clipPath="url(#chaos-board-clip)">
      <defs>
        {/* weiche Löcher und Wolken nur über Verläufe, ohne Weichzeichner: der wäre bei
            jeder Bewegung neu zu rechnen und ließ den Nebel ruckeln */}
        <radialGradient id="chaos-fog-hole">
          <stop offset=".78" stopColor="#000" /><stop offset="1" stopColor="#000" stopOpacity="0" />
        </radialGradient>
        <mask id="chaos-fog-mask" maskUnits="userSpaceOnUse" x="-40" y="-40" width={BOARD + 80} height={BOARD + 80}>
          <rect x="-40" y="-40" width={BOARD + 80} height={BOARD + 80} fill="#fff" />
          {holes.map((h) => <circle key={h.key} cx={h.p.x} cy={h.p.y} r={h.r + 10} fill="url(#chaos-fog-hole)" className="chaos-fog-open" />)}
        </mask>
        <radialGradient id="chaos-cloud" cx=".5" cy=".5" r=".5">
          <stop offset="0" stopColor="#e8eef7" stopOpacity=".75" /><stop offset=".6" stopColor="#b9c4d6" stopOpacity=".35" /><stop offset="1" stopColor="#b9c4d6" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="chaos-fog-base" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#3a4560" /><stop offset=".5" stopColor="#262e42" /><stop offset="1" stopColor="#323c55" />
        </linearGradient>
      </defs>
      <g mask="url(#chaos-fog-mask)">
        <rect x="-40" y="-40" width={BOARD + 80} height={BOARD + 80} fill="url(#chaos-fog-base)" opacity=".93" />
        {/* Wolkenbänke, die langsam übers Brett ziehen */}
        {CLOUDS.map((c, i) => (
          <ellipse
            key={i} cx={c.x} cy={c.y} rx={c.rx * 1.15} ry={c.ry * 1.3} fill="url(#chaos-cloud)" className="chaos-fog-cloud"
            style={{ animationDuration: `${c.t}s`, animationDelay: `${-c.t * (i / CLOUDS.length)}s`, animationDirection: i % 2 ? 'alternate-reverse' : 'alternate' }}
          />
        ))}
      </g>
      {/* feiner Rand um die freien Felder */}
      {holes.slice(0, seen.size).map((h, i) => <circle key={i} cx={h.p.x} cy={h.p.y} r="47" className="chaos-fog-edge" />)}
    </g>
  );
}

// Zuschauer haben keine eigenen Figuren, sie sehen alles, nur leicht verschleiert
function Haze({ leaving }: { leaving: boolean }) {
  return (
    <g className={leaving ? 'chaos-fog chaos-fog-leaving' : 'chaos-fog'} clipPath="url(#chaos-board-clip)" pointerEvents="none">
      <defs>
        <radialGradient id="chaos-haze-cloud" cx=".5" cy=".5" r=".5">
          <stop offset="0" stopColor="#e8eef7" stopOpacity=".45" /><stop offset="1" stopColor="#b9c4d6" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect x="-40" y="-40" width={BOARD + 80} height={BOARD + 80} fill="#3a4560" opacity=".22" />
      {CLOUDS.map((c, i) => (
        <ellipse
          key={i} cx={c.x} cy={c.y} rx={c.rx * 1.15} ry={c.ry * 1.3} fill="url(#chaos-haze-cloud)" className="chaos-fog-cloud"
          style={{ animationDuration: `${c.t}s`, animationDelay: `${-c.t * (i / CLOUDS.length)}s`, animationDirection: i % 2 ? 'alternate-reverse' : 'alternate' }}
        />
      ))}
    </g>
  );
}

const CLOUDS = [
  { x: 150, y: 180, rx: 260, ry: 120, t: 14 }, { x: 650, y: 120, rx: 300, ry: 110, t: 18 },
  { x: 950, y: 380, rx: 240, ry: 140, t: 16 }, { x: 300, y: 520, rx: 320, ry: 120, t: 20 },
  { x: 800, y: 700, rx: 280, ry: 130, t: 15 }, { x: 180, y: 900, rx: 260, ry: 120, t: 17 },
  { x: 620, y: 980, rx: 320, ry: 110, t: 19 }, { x: 1000, y: 950, rx: 220, ry: 120, t: 13 },
  { x: 550, y: 420, rx: 200, ry: 90, t: 11 },
];

// ---------- Zug ----------

type TrainFx = NonNullable<Fx['train']>;

// Die Schienen liegen außen neben der Bahn, nicht auf den Feldern
const RAIL = 85; // Abstand der Gleismitte von den Feldmitten, mittig zwischen Bahn und Haus
const CURVE = 70; // Radius der Innenkurven

// Die Strecke besteht nur aus Geraden und Kreisbögen: an den Außenecken ein Bogen um das
// Eckfeld, an den Innenecken ein weiter Bogen nach außen. Danach wird sie nach Länge
// abgemessen, so fahren alle Wagen mit festem Abstand und schieben sich nie übereinander.
const TRACK = (() => {
  const ring = ringFields;
  const n = ring.length;
  const inside = (p: Point) => {
    let yes = false;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const a = ring[i]; const b = ring[j];
      if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) yes = !yes;
    }
    return yes;
  };
  const dir = (a: Point, b: Point) => { const l = Math.hypot(b.x - a.x, b.y - a.y); return { x: (b.x - a.x) / l, y: (b.y - a.y) / l }; };
  const d0 = dir(ring[0], ring[1]);
  const probe = { x: (ring[0].x + ring[1].x) / 2 + d0.y * 5, y: (ring[0].y + ring[1].y) / 2 - d0.x * 5 };
  const side = inside(probe) ? -1 : 1;
  const out = (d: Point) => ({ x: d.y * side, y: -d.x * side }); // Normale nach außen
  const at = (p: Point, ...parts: [Point, number][]) =>
    parts.reduce((q, [v, k]) => ({ x: q.x + v.x * k, y: q.y + v.y * k }), p);
  const arc = (c: Point, r: number, from: Point, to: Point, list: Point[]) => {
    const a0 = Math.atan2(from.y - c.y, from.x - c.x);
    let a1 = Math.atan2(to.y - c.y, to.x - c.x);
    while (a1 - a0 > Math.PI) a1 -= 2 * Math.PI;
    while (a0 - a1 > Math.PI) a1 += 2 * Math.PI;
    for (let k = 0; k <= 16; k++) { const t = a0 + ((a1 - a0) * k) / 16; list.push({ x: c.x + Math.cos(t) * r, y: c.y + Math.sin(t) * r }); }
  };
  // Eckpunkte der Strecke: Geraden ergeben sich zwischen den Bögen von selbst
  const keys: Point[] = [];
  ring.forEach((p, i) => {
    const din = dir(ring[(i - 1 + n) % n], p);
    const dout = dir(p, ring[(i + 1) % n]);
    const nin = out(din); const nout = out(dout);
    const turn = dout.x * nin.x + dout.y * nin.y;
    if (Math.abs(turn) < 0.01) { keys.push(at(p, [nin, RAIL])); return; }
    if (turn < 0) { arc(p, RAIL, at(p, [nin, RAIL]), at(p, [nout, RAIL]), keys); return; } // Außenecke
    const c = at(p, [nin, RAIL + CURVE], [din, -(RAIL + CURVE)]); // Innenecke
    arc(c, CURVE, at(c, [nin, -CURVE]), at(c, [nout, -CURVE]), keys);
  });
  // Punkte, die hinter einem Bogenanfang liegen, fallen weg (Gerade läuft durch)
  const clean = keys.filter((q, i) => {
    const prev = keys[(i - 1 + keys.length) % keys.length];
    const next = keys[(i + 1) % keys.length];
    const a = { x: q.x - prev.x, y: q.y - prev.y }; const b = { x: next.x - q.x, y: next.y - q.y };
    return a.x * b.x + a.y * b.y > -1e-6;
  });
  const pts: Point[] = [];
  clean.forEach((a, i) => {
    const b = clean[(i + 1) % clean.length];
    const steps = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / 4));
    for (let k = 0; k < steps; k++) pts.push({ x: a.x + ((b.x - a.x) * k) / steps, y: a.y + ((b.y - a.y) * k) / steps });
  });
  const len = [0];
  for (let i = 1; i <= pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i % pts.length].x - pts[i - 1].x, pts[i % pts.length].y - pts[i - 1].y));
  // Jedes Bahnfeld bekommt die Stelle der Strecke, die ihm am nächsten liegt
  const atField = ring.map((f) => {
    let best = 0; let bestD = Infinity;
    pts.forEach((q, i) => { const d = Math.hypot(q.x - f.x, q.y - f.y); if (d < bestD) { bestD = d; best = i; } });
    return len[best];
  });
  return { pts, len, total: len[pts.length], at: atField };
})();

// Bahn-Feld (auch mit Nachkomma) → Strecke in Pixeln
const arcOf = (u: number) => {
  const lap = Math.floor(u / 40);
  const r = u - lap * 40;
  const i = Math.floor(r);
  const f = r - i;
  const a = TRACK.at[i];
  let b = TRACK.at[(i + 1) % 40];
  if (b < a) b += TRACK.total;
  return lap * TRACK.total + a + (b - a) * f;
};
const pointAt = (s: number): Point => {
  const n = TRACK.pts.length;
  const m = ((s % TRACK.total) + TRACK.total) % TRACK.total;
  let lo = 0; let hi = n;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (TRACK.len[mid] <= m) lo = mid; else hi = mid; }
  const f = (m - TRACK.len[lo]) / Math.max(1e-6, TRACK.len[lo + 1] - TRACK.len[lo]);
  const a = TRACK.pts[lo]; const b = TRACK.pts[(lo + 1) % n];
  return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
};
// Ein Wagen steht mit beiden Achsen auf der Schiene, die Richtung zeigt von hinten nach vorn
const carAt = (s: number, half: number) => {
  const front = pointAt(s + half * 0.7);
  const back = pointAt(s - half * 0.7);
  const mid = { x: (front.x + back.x) / 2, y: (front.y + back.y) / 2 };
  const angle = (Math.atan2(front.y - back.y, front.x - back.x) * 180) / Math.PI;
  return `translate(${mid.x.toFixed(1)} ${mid.y.toFixed(1)}) rotate(${angle.toFixed(1)}) scale(${TRAIN_SCALE})`;
};
const offsetLine = (d: number) => {
  const n = TRACK.pts.length;
  return `M${TRACK.pts.map((p, i) => {
    const a = TRACK.pts[(i - 2 + n) % n]; const b = TRACK.pts[(i + 2) % n];
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return `${(p.x - ((b.y - a.y) / l) * d).toFixed(1)} ${(p.y + ((b.x - a.x) / l) * d).toFixed(1)}`;
  }).join('L')}z`;
};
const RAIL_PATH = offsetLine(0);
const STEEL = [offsetLine(-11), offsetLine(11)];
// Schwellen quer zur Schiene, alle 18 Pixel eine
const SLEEPERS = (() => {
  const out: string[] = [];
  for (let s = 0; s < TRACK.total; s += 17) {
    const p = pointAt(s); const q = pointAt(s + 2);
    const l = Math.hypot(q.x - p.x, q.y - p.y) || 1;
    const nx = -(q.y - p.y) / l * 19; const ny = (q.x - p.x) / l * 19;
    out.push(`M${(p.x - nx).toFixed(1)} ${(p.y - ny).toFixed(1)}L${(p.x + nx).toFixed(1)} ${(p.y + ny).toFixed(1)}`);
  }
  return out.join('');
})();

function Rails({ train, view }: { train: TrainFx; view: GameView }) {
  return (
    <g className={train.state === 'gone' ? 'chaos-rails chaos-rails-gone' : 'chaos-rails'}>
      <path d={RAIL_PATH} className="chaos-rail-bed" />
      <path d={SLEEPERS} className="chaos-sleepers" />
      {STEEL.map((d, i) => <path key={i} d={d} className="chaos-rail-steel" />)}
      {train.stations.map((field, i) => (
        <Platform key={field} field={field} view={view} train={train} waiting={train.state === 'wait' && train.leg === i} delay={300 + i * 120} />
      ))}
    </g>
  );
}

// Einstiegsfeld: ein Bahnsteig führt vom Feld zur Schiene, das Feld selbst bekommt einen
// leuchtenden Rahmen. Die Mitte des Feldes bleibt frei.
function Platform({ field, view, train, waiting, delay }: { field: number; view: GameView; train: TrainFx; waiting: boolean; delay: number }) {
  const p = pointOfField(view, field);
  const stop = pointAt(arcOf(ringIndex(view, field)));
  const angle = (Math.atan2(stop.y - p.y, stop.x - p.x) * 180) / Math.PI;
  const dist = Math.hypot(stop.x - p.x, stop.y - p.y);
  return (
    <g className="chaos-station" style={{ animationDelay: `${delay}ms` }}>
      <g transform={`translate(${p.x} ${p.y}) rotate(${angle})`}>
        {/* Bahnsteig zwischen Feld und Gleis */}
        <rect x="34" y="-22" width={dist - 46} height="44" rx="5" className="chaos-platform" />
        <path d={`M${dist - 15}-22v44`} className="chaos-platform-edge" />
        {[0, 1].map((k) => <path key={k} d={`M${42 + k * 9}-10l6 10-6 10`} className="chaos-platform-arrow" style={{ animationDelay: `${k * 0.15}s` }} />)}
      </g>
      <circle cx={p.x} cy={p.y} r="45" className={waiting ? 'chaos-station-ring chaos-station-ring-on' : 'chaos-station-ring'} />
      {waiting && <g transform={`translate(${p.x} ${p.y})`}><TimerRing r={56} total={train.ms} until={train.since + train.ms} color="#ffd166" width={6} /></g>}
    </g>
  );
}

// Wagen: Mitte hinter der Lok-Mitte und halbe Länge, alles in Pixeln
const TRAIN_SCALE = 1.05;
const CARS = [{ back: 0, half: 56 }, { back: 118, half: 40 }, { back: 220, half: 40 }].map((c) => ({ back: c.back * TRAIN_SCALE, half: c.half * TRAIN_SCALE }));

function Train({ train, view }: { train: TrainFx; view: GameView }) {
  const parts = useRef<(SVGGElement | null)[]>([]);
  useLayoutEffect(() => {
    let frame = 0;
    const base = ringIndex(view, train.stations[train.leg]);
    const tick = () => {
      const t = Math.min((Date.now() - train.since) / train.ms, 1);
      const eased = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
      // Der erste Wagen hält genau am Bahnsteig, die Lok steht davor
      let u = base + (train.state === 'ride' ? eased * 10 : 0);
      if (train.state === 'gone') u = base + 10 * t * t; // dampft am Ende davon
      const head = arcOf(u) + CARS[1].back;
      CARS.forEach((car, i) => parts.current[i]?.setAttribute('transform', carAt(head - car.back, car.half)));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [train.since, train.ms, train.leg, train.state, train.stations, view]);

  const riders = train.riders.map((r) => colorOf(r.seat));
  const moving = train.state !== 'wait';
  return (
    <g className={`chaos-train chaos-train-${train.state}${moving ? ' chaos-train-moving' : ''}`}>
      {[2, 1].map((i) => (
        <g key={i} ref={(el) => { parts.current[i] = el; }}>
          <g className="chaos-train-rumble" style={{ animationDelay: `${i * 70}ms` }}>
            <Coach color={i === 1 ? '#7d2630' : '#2d5a3c'} riders={i === 1 ? riders.slice(0, 3) : riders.slice(3)} />
          </g>
        </g>
      ))}
      <g ref={(el) => { parts.current[0] = el; }}>
        <g className="chaos-train-rumble"><SteamEngine /></g>
      </g>
    </g>
  );
}

// Klassische Dampflok von oben, Fahrtrichtung nach rechts: vorn Kessel mit Schornstein,
// hinten das Führerhaus, dahinter der Tender mit Kohle
function SteamEngine() {
  return (
    <g>
      <rect x="-56" y="-17" width="112" height="34" rx="8" fill="#000" opacity=".3" transform="translate(4 6)" />
      {/* Tender */}
      <rect x="-56" y="-16" width="34" height="32" rx="5" fill="#2a2d36" stroke="#0c0d10" strokeWidth="2.5" />
      <rect x="-52" y="-12" width="26" height="24" rx="3" fill="#15161a" />
      {[[-46, -6], [-38, 2], [-44, 6], [-32, -5], [-34, 7], [-48, 1]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="4" fill="#3a3d45" />)}
      <rect x="-21" y="-3" width="6" height="6" fill="#1d1f25" />
      {/* Führerhaus mit rotem Dach */}
      <rect x="-16" y="-18" width="26" height="36" rx="4" fill="#9b2c1b" stroke="#3b0f08" strokeWidth="2.5" />
      <path d="M-13-15h20v30h-20z" fill="#c0402b" />
      <path d="M-3-15v30" stroke="#9b2c1b" strokeWidth="2" />
      {/* Kessel mit Messingringen */}
      <rect x="9" y="-13" width="40" height="26" rx="12" fill="#262a33" stroke="#0c0d10" strokeWidth="2.5" />
      <path d="M12-6h34" stroke="#5b6372" strokeWidth="4" strokeLinecap="round" opacity=".8" />
      {[18, 32].map((x) => <rect key={x} x={x} y="-13" width="3.5" height="26" fill="#d9a441" />)}
      <circle cx="25" cy="0" r="6" fill="#d9a441" stroke="#6a4a10" strokeWidth="1.5" />
      {/* Schornstein vorn */}
      <circle cx="41" cy="0" r="8.5" fill="#15161b" stroke="#0c0d10" strokeWidth="2" />
      <circle cx="41" cy="0" r="5" fill="#000" />
      {/* Kuhfänger und Puffer */}
      <path d="M49-14 60 0 49 14z" fill="#c0402b" stroke="#3b0f08" strokeWidth="2" strokeLinejoin="round" />
      <path d="M50-8 56 0 50 8" fill="none" stroke="#3b0f08" strokeWidth="1.5" />
      <circle cx="52" cy="-16" r="3.2" fill="#d9a441" /><circle cx="52" cy="16" r="3.2" fill="#d9a441" />
      <g className="chaos-smoke">
        {[0, 1, 2, 3, 4, 5].map((k) => <circle key={k} cx="41" cy="0" r="9" style={{ animationDelay: `${k * 0.2}s` }} />)}
      </g>
    </g>
  );
}

// Offener Personenwagen von oben, die Mitfahrer sitzen sichtbar drin
function Coach({ color, riders }: { color: string; riders: string[] }) {
  return (
    <g>
      <rect x="-40" y="-16" width="80" height="32" rx="6" fill="#000" opacity=".3" transform="translate(4 6)" />
      <rect x="38" y="-3" width="24" height="6" rx="2" fill="#1d1f25" />
      <rect x="-40" y="-16" width="80" height="32" rx="6" fill={color} stroke="#0c0d10" strokeWidth="2.5" />
      <rect x="-35" y="-11" width="70" height="22" rx="3" fill="#5a3a22" />
      <path d="M-35-11h70M-35 11h70" stroke="#d9a441" strokeWidth="2" />
      {[-12, 12].map((x) => <path key={x} d={`M${x}-11v22`} stroke="#3a2412" strokeWidth="2.5" />)}
      {[0, 1, 2].map((i) => {
        const c = riders[i];
        const x = -24 + i * 24;
        return c ? (
          <g key={i} transform={`translate(${x} 0)`}>
            <circle r="9" fill={c} stroke="#000" strokeWidth="2" />
            <circle cx="-3" cy="-3" r="3" fill="#fff" opacity=".7" />
          </g>
        ) : <rect key={i} x={x - 7} y="-5" width="14" height="10" rx="2" fill="#7a5233" />;
      })}
    </g>
  );
}

// ---------- Fallen aus dem Himmel ----------

function Drop({ drop, view }: { drop: Fx['drops'][number]; view: GameView }) {
  const p = pointOfField(view, drop.field);
  return (
    <g transform={`translate(${p.x} ${p.y})`} style={css({ '--fall': `${drop.ms}ms` })}>
      <ellipse rx="38" ry="15" cy="8" className="chaos-drop-shadow" />
      <g className="chaos-drop-trap">
        <Springboard angle={backAngle(view, drop.field)} color={colorOf(drop.owner)} />
      </g>
    </g>
  );
}

// ---------- Tornado ----------

// Ein Sturm, so hoch wie das ganze Brett. Er zieht einmal von links nach rechts und
// saugt alles ohne Schild ein. Wenn er weg ist, steht alles schon auf den neuen Plätzen.
function Tornado({ tornado, view }: { tornado: TornadoFx; view: GameView }) {
  const group = useRef<SVGGElement>(null);
  const [ghosts, setGhosts] = useState<(Target & { dx: number; ty: number })[]>([]);
  const taken = useRef(new Set<string>());

  useLayoutEffect(() => {
    let frame = 0;
    const tick = () => {
      const t = Math.min((Date.now() - tornado.since) / tornado.ms, 1);
      const x = tornadoX(tornado.phase, t);
      group.current?.setAttribute('transform', `translate(${x.toFixed(1)} 0)`);
      if (tornado.phase === 'spin') {
        const caught = tornado.targets.filter((g) => !taken.current.has(g.key) && x > g.at.x - 60);
        if (caught.length) {
          caught.forEach((g) => taken.current.add(g.key));
          setGhosts((list) => [...list, ...caught.map((g, k) => ({ ...g, dx: g.at.x - x, ty: 170 + (((list.length + k) * 137) % 640) }))]);
          const pieces = caught.filter((g) => !g.trap).map((g) => g.key);
          if (pieces.length) useChaos.setState((s) => ({ hidden: [...s.hidden, ...pieces] }));
        }
      }
      if (t < 1 || tornado.phase === 'warn') frame = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [tornado]);

  return (
    <g>
      <rect width={BOARD} height={BOARD} rx="28" className={`chaos-storm-dark chaos-storm-${tornado.phase}`} />
      <g className={`chaos-wind chaos-wind-${tornado.phase}`} clipPath="url(#chaos-board-clip)">
        {Array.from({ length: 14 }, (_, i) => (
          <path key={i} d={`M-300 ${40 + i * 78}q250 ${i % 2 ? 26 : -26} 500 0t500 0 500 0`} style={{ animationDelay: `${-i * 0.13}s`, animationDuration: `${0.7 + (i % 4) * 0.15}s` }} />
        ))}
      </g>
      {/* Fallen, die der Sturm noch nicht erwischt hat */}
      {tornado.phase === 'spin' && tornado.targets.filter((g) => g.trap && !ghosts.some((h) => h.key === g.key)).map((g) => (
        <g key={g.key} transform={`translate(${g.at.x} ${g.at.y})`}>
          <Springboard angle={backAngle(view, g.trap!.field)} color={colorOf(g.seat)} />
        </g>
      ))}
      <g clipPath="url(#chaos-board-clip)"><g ref={group}>
        <g className={`chaos-twister chaos-twister-${tornado.phase}`}>
          <Funnel />
          {ghosts.map((g, i) => {
            const order = tornado.targets.findIndex((h) => h.key === g.key);
            const leave = tornado.phase === 'place' ? throwDelay(order, tornado) : null;
            return (
              <g key={g.key} className={leave === null ? undefined : 'chaos-ghost-leave'} style={leave === null ? undefined : { animationDelay: `${leave}ms` }}>
                <g className="chaos-ghost" style={css({ '--dx': `${g.dx}px`, '--dy': `${g.at.y}px`, '--ty': `${g.ty}px`, '--spin': `${i % 2 ? 540 : -540}deg` })}>
                  <g className="chaos-ghost-orbit" style={{ animationDelay: `${-i * 0.17}s` }}>
                    {g.trap ? <g transform="scale(.7)"><Springboard angle={0} color={colorOf(g.seat)} /></g> : <Pawn color={colorOf(g.seat)} />}
                  </g>
                </g>
              </g>
            );
          })}
        </g>
      </g></g>
      {/* Was der Sturm wieder ausspuckt, fliegt im Bogen auf sein neues Feld */}
      {tornado.phase === 'place' && tornado.targets.map((g, i) => (
        <Throw key={g.key} target={g} tornado={tornado} order={i} ty={ghosts.find((h) => h.key === g.key)?.ty ?? 500} view={view} />
      ))}
    </g>
  );
}

// Wo der Trichter gerade steht: erst über das Brett, dann bleibt er rechts stehen und
// spuckt aus, zum Schluss zieht er ab
function tornadoX(phase: TornadoFx['phase'], t: number) {
  if (phase === 'warn') return -330 + t * 90;
  if (phase === 'spin') return -240 + 1320 * (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
  if (phase === 'place') return 1080 - 160 * t;
  return 920 + t * 520;
}

const FLIGHT = 0.36; // Anteil der Ausspuck-Zeit, den ein Flug dauert
const throwDelay = (order: number, tornado: TornadoFx) =>
  (0.08 + (0.52 * order) / Math.max(1, tornado.targets.length - 1)) * tornado.ms;

function Throw({ target, tornado, order, ty, view }: { target: Target; tornado: TornadoFx; order: number; ty: number; view: GameView }) {
  const ref = useRef<SVGGElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    const to = target.to;
    if (!el || !to) return;
    const delay = throwDelay(order, tornado);
    const from = { x: tornadoX('place', delay / tornado.ms), y: ty };
    const lift = 180 + Math.abs(to.x - from.x) * 0.25;
    const spin = order % 2 ? 720 : -720;
    const frames = Array.from({ length: 13 }, (_, k) => {
      const s = k / 12;
      const x = from.x + (to.x - from.x) * s;
      const y = from.y + (to.y - from.y) * s - lift * Math.sin(Math.PI * s);
      return { transform: `translate(${x}px, ${y}px) rotate(${spin * (1 - s)}deg) scale(${0.55 + 0.45 * s})`, opacity: 1 };
    });
    frames.push({ ...frames[12], transform: `translate(${to.x}px, ${to.y}px) scale(1.15, 0.85)` }, { ...frames[12], transform: `translate(${to.x}px, ${to.y}px)` });
    const fly = el.animate(frames, { duration: FLIGHT * tornado.ms, delay, easing: 'cubic-bezier(.3,.1,.6,1)', fill: 'forwards' });
    fly.onfinish = () => {
      tornadoLanded(target);
      el.style.visibility = 'hidden';
    };
    return () => fly.cancel(); // was nicht landet, stellt der Ablauf am Ende hin
  }, [target, tornado, order, ty]);
  return (
    <g ref={ref} style={{ opacity: 0 }}>
      {target.trap ? <Springboard angle={backAngle(view, target.trap.field)} color={colorOf(target.seat)} /> : <Pawn color={colorOf(target.seat)} />}
    </g>
  );
}

const funnelWidth = (y: number) => 34 + 280 * Math.max(0, 1 - (y + 90) / 1260) ** 1.7;
const FUNNEL_PATH = (() => {
  const left: string[] = [];
  const right: string[] = [];
  for (let y = -90; y <= 1170; y += 45) {
    const w = funnelWidth(y) * (1 + 0.06 * Math.sin(y / 70));
    left.push(`${(-w).toFixed(1)} ${y}`);
    right.unshift(`${w.toFixed(1)} ${y}`);
  }
  return `M${left.join('L')}L${right.join('L')}z`;
})();

function Funnel() {
  // Die Bänder laufen seitlich durch und werden am Trichter abgeschnitten, so dreht er sich
  const bands = Array.from({ length: 22 }, (_, i) => -40 + i * 56);
  return (
    <g>
      <defs>
        <linearGradient id="chaos-funnel" x1="0" x2="1">
          <stop offset="0" stopColor="#2d3743" /><stop offset=".28" stopColor="#8e9cab" /><stop offset=".48" stopColor="#dbe3ea" /><stop offset=".7" stopColor="#7f8d9c" /><stop offset="1" stopColor="#252e39" />
        </linearGradient>
        <filter id="chaos-tornado-noise" x="-30%" y="-10%" width="160%" height="120%">
          <feTurbulence type="fractalNoise" baseFrequency="0.012 0.06" numOctaves="2" seed="3" result="n">
            <animate attributeName="seed" values="1;2;3;4;5;6;7;8" dur="0.5s" repeatCount="indefinite" />
          </feTurbulence>
          <feDisplacementMap in="SourceGraphic" in2="n" scale="26" />
        </filter>
        <filter id="chaos-soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="16" /></filter>
        <clipPath id="chaos-funnel-clip"><path d={FUNNEL_PATH} /></clipPath>
      </defs>
      <ellipse cx="0" cy="1110" rx="200" ry="60" fill="#8a7a66" opacity=".6" filter="url(#chaos-soft)" className="chaos-dust" />
      <ellipse cx="0" cy="-70" rx="440" ry="100" fill="#26303b" opacity=".85" filter="url(#chaos-soft)" />
      <g filter="url(#chaos-tornado-noise)">
        <path d={FUNNEL_PATH} fill="url(#chaos-funnel)" opacity=".92" />
        <g clipPath="url(#chaos-funnel-clip)">
          {bands.map((y, i) => (
            <path
              key={y} d={`M-700 ${y}q175 ${16 + (i % 5) * 4} 350 0t350 0 350 0 350 0`} fill="none"
              stroke={i % 2 ? '#f1f5f8' : '#1f2832'} strokeWidth={8 + (i % 3) * 4} strokeLinecap="round" opacity={i % 2 ? 0.5 : 0.38}
              className="chaos-band" style={{ animationDuration: `${0.32 + (i % 4) * 0.05}s` }}
            />
          ))}
        </g>
      </g>
      <g className="chaos-debris">
        {Array.from({ length: 10 }, (_, i) => {
          const y = 100 + i * 100;
          return (
            <g key={i} transform={`translate(0 ${y})`}>
              <g className="chaos-orbit" style={css({ '--r': `${funnelWidth(y) + 26}px`, animationDelay: `${-i * 0.13}s`, animationDuration: `${0.6 + (i % 3) * 0.12}s` })}>
                {i % 3 === 0
                  ? <path d="M-9-9 11-4 4 12z" fill="#6b5a45" stroke="#2a2016" strokeWidth="2" />
                  : <path d="M0-10c6 0 10 6 10 10S6 10 0 10-10 6-10 0s4-10 10-10z" fill={i % 2 ? '#4c7a34' : '#6a9a44'} stroke="#1f2f14" strokeWidth="2" />}
              </g>
            </g>
          );
        })}
      </g>
    </g>
  );
}

// Figur ohne alles, für das, was im Sturm herumfliegt
const Pawn = ({ color }: { color: string }) => (
  <g style={{ color }}>
    <path d="M-30 18c0-12 14-12 17-34h26c3 22 17 22 17 34 0 9-13 15-30 15s-30-6-30-15z" fill="currentColor" stroke="rgb(0 0 0 / .55)" strokeWidth="3" />
    <circle cx="0" cy="-34" r="20" fill="currentColor" stroke="rgb(0 0 0 / .55)" strokeWidth="3" />
    <ellipse cx="-7" cy="-41" rx="6" ry="5" fill="#fff" opacity=".7" />
  </g>
);

// ---------- Truhe ----------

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

function Chest({ chest, view }: { chest: NonNullable<Fx['chest']>; view: GameView }) {
  const p = pointOfField(view, chest.field);
  const open = !!chest.opened;
  const clip = `chaos-ground-${chest.field}`;
  // Wer später dazukommt (oder neu lädt), sieht die Truhe ohne Vergraben einfach liegen
  const [settled] = useState(() => Date.now() > chest.until);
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

function Heat({ scores, view }: { scores: Record<number, number>; view: GameView }) {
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

// ---------- Krone und Gold ----------

// Sitzt klein auf dem Kopf der Figur
function Crown() {
  return (
    <g transform="translate(0 -62)">
      <g className="chaos-crown">
        <g className="chaos-crown-shine">
          {Array.from({ length: 6 }, (_, i) => <path key={i} d="M0-30 3-24 0-18-3-24z" fill="#fff6c8" transform={`rotate(${i * 60})`} />)}
        </g>
        <g transform="scale(.42) translate(-50 -62)"><ChaosArt kind="crown" size={100} /></g>
      </g>
    </g>
  );
}

// Goldener Glanz um die Figur. Ohne eigenen Ring: beim Super Shield zählt der normale
// Schildring, beim Golden Joker sieht man das Laufen. Er geht selbst weg, auch wenn
// der Server gerade nichts Neues schickt.
function GoldAura({ until }: { until: number }) {
  const [over, setOver] = useState(() => Date.now() >= until);
  useEffect(() => {
    const timer = window.setTimeout(() => setOver(true), Math.max(0, until - Date.now()));
    return () => clearTimeout(timer);
  }, [until]);
  if (over) return null;
  return (
    <g transform="translate(0 -10)">
      <g className="chaos-gold">
        {Array.from({ length: 8 }, (_, i) => (
          <path key={i} d="M0-56 5-48 0-40-5-48z" fill="#ffe27a" transform={`rotate(${i * 45})`} />
        ))}
      </g>
    </g>
  );
}

// ---------- Explosion, Rauch, Tausch ----------

function Boom({ at, size }: { at: Point; size: number }) {
  const scale = 0.55 + size * 0.35;
  return (
    <g transform={`translate(${at.x} ${at.y}) scale(${scale})`}>
      <circle r="260" className="chaos-shock" />
      <g className="chaos-fireball">
        <circle r="200" fill="#ff5a3d" />
        <circle r="150" cx="-40" cy="-20" fill="#ff8a3d" />
        <circle r="110" cx="30" cy="10" fill="#ffc94d" />
        <circle r="60" cx="-10" cy="-10" fill="#fff6c8" />
      </g>
      {Array.from({ length: 14 }, (_, i) => {
        const a = (i / 14) * Math.PI * 2;
        const d = 260 + ((i * 47) % 120);
        return (
          <path key={i} d="M-14-10 16-4 4 16z" className="chaos-debris-shard" fill={i % 2 ? '#2a2a2a' : '#ff8a3d'}
            style={css({ '--dx': `${Math.cos(a) * d}px`, '--dy': `${Math.sin(a) * d}px` })} />
        );
      })}
      <text className="chaos-boom-text chaos-boom-small" y="30" textAnchor="middle">BOOM!</text>
    </g>
  );
}

function Poof({ at, color }: { at: Point; color: string }) {
  return (
    <g transform={`translate(${at.x} ${at.y})`}>
      {[0, 1, 2, 3, 4, 5].map((i) => {
        const a = (i / 6) * Math.PI * 2;
        return (
          <circle key={i} r="18" fill={i % 2 ? '#fff' : color} className="chaos-poof"
            style={css({ '--dx': `${Math.cos(a) * 44}px`, '--dy': `${Math.sin(a) * 26 + 8}px` })} />
        );
      })}
    </g>
  );
}

function Swirl({ a, b }: { a: Point; b: Point }) {
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const nx = -(b.y - a.y) * 0.45;
  const ny = (b.x - a.x) * 0.45;
  return (
    <g className="chaos-swirl">
      <path d={`M${a.x} ${a.y}Q${mid.x + nx} ${mid.y + ny} ${b.x} ${b.y}`} pathLength={1} />
      <path d={`M${b.x} ${b.y}Q${mid.x - nx} ${mid.y - ny} ${a.x} ${a.y}`} pathLength={1} />
    </g>
  );
}
