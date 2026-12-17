import { useEffect, useMemo, useState } from 'react';
import { BOARD, armOf, fieldOf, goalFields, ringFields, ringIndex, yardFields } from '@/game/geometry';
import type { GameView } from '@/game/types';
import { fogFields, pointOfField } from '../store';

// Nebel

// Nur die Felder der Bahn verschwinden. Sichtbar bleibt, was bis zwei Felder vor
// und hinter den eigenen Figuren liegt. Gegner auf verdeckten Feldern sind weg.
export function Fog({ leaving, view }: { leaving: boolean; view: GameView }) {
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
export function Haze({ leaving }: { leaving: boolean }) {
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
