import { useLayoutEffect, useRef, useState } from 'react';
import { gameDate } from '@/game/gameStore';
import { BOARD, backAngle } from '@/game/geometry';
import { Springboard } from '@/game/Springboard';
import type { GameView } from '@/game/types';
import { pointOfField, tornadoLanded, useChaos, type Fx, type Target, type Tornado as TornadoFx } from '../store';
import { colorOf, css } from './util';

// Fallenregen und Tornado

export function Drop({ drop, view }: { drop: Fx['drops'][number]; view: GameView }) {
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

// Ein Sturm, so hoch wie das ganze Brett. Er zieht einmal von links nach rechts und
// saugt alles ohne Schild ein. Wenn er weg ist, steht alles schon auf den neuen Plätzen.
export function Tornado({ tornado, view }: { tornado: TornadoFx; view: GameView }) {
  const group = useRef<SVGGElement>(null);
  const [ghosts, setGhosts] = useState<(Target & { dx: number; ty: number })[]>([]);
  const taken = useRef(new Set<string>());

  useLayoutEffect(() => {
    let frame = 0;
    const tick = () => {
      const t = Math.min((gameDate() - tornado.since) / tornado.ms, 1);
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
