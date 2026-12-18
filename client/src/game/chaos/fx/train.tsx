import { useLayoutEffect, useRef } from 'react';
import { gameDate } from '@/game/gameStore';
import { ringFields, ringIndex, type Point } from '@/game/geometry';
import type { GameView } from '@/game/types';
import { pointOfField, type Fx } from '../store';
import { TimerRing } from './Follow';
import { colorOf } from './util';

// Zug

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

export function Rails({ train, view }: { train: TrainFx; view: GameView }) {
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

export function Train({ train, view }: { train: TrainFx; view: GameView }) {
  const parts = useRef<(SVGGElement | null)[]>([]);
  useLayoutEffect(() => {
    let frame = 0;
    const base = ringIndex(view, train.stations[train.leg]);
    const tick = () => {
      const t = Math.min((gameDate() - train.since) / train.ms, 1);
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
