import { create } from 'zustand';
import { fieldOf, ringFields, ringIndex, type Point } from '@/game/geometry';
import type { CardKind, GameView } from '@/game/types';
import { TIMES, type BonusKind, type ChaosKind, type EventKind } from './chaos';

// Was der Chaos-Stapel gerade zeigt. Im Spiel füllt live.ts den Store aus dem, was der
// Server schickt, im Labor spielt lab/lab.ts alles im Browser nach.

const LAP = 40;

export type Spot = { seat: number; figure: number };

export type Pick =
  | null
  | { type: 'field'; hint: string; fields: number[]; done: (field: number) => void }
  | { type: 'figure'; hint: string; options: Spot[]; done: (spot: Spot) => void }
  | { type: 'number'; done: (n: number) => void };

export type Timed = { until: number; total: number };
export type Rider = Spot & { exit: number }; // exit: Index der Station, an der ausgestiegen wird

export type Fx = {
  nuke?: Timed & { half: number; boom?: boolean };
  fog?: { leaving?: boolean };
  train?: { stations: number[]; leg: number; state: 'wait' | 'ride' | 'gone'; since: number; ms: number; riders: Rider[]; used: number[] };
  rain?: boolean;
  drops: { id: number; field: number; owner: number; ms: number }[]; // Fallen im Fall
  tornado?: Tornado;
  chest?: Timed & { field: number; opened?: boolean; scores: Record<number, number> };
  crown?: Timed & Spot & { hop: number };
  potato?: Timed & Spot & { hop: number };
  bombs: (Timed & { id: number; field: number })[];
  booms: { id: number; at: Point; size: number; color: string }[];
  poofs: { id: number; at: Point; color: string }[];
  golds: (Timed & Spot & { id: number })[];
  swirls: { id: number; a: Point; b: Point }[];
  slam: { id: number; text: string; color: string } | null;
  quickdraw: boolean;
};

// Was der Tornado mitnimmt: Figuren und Fallen, mit ihrem Platz vor dem Sturm
// to: wohin der Sturm es wieder ausspuckt
export type Target = { key: string; seat: number; at: Point; to?: Point; trap?: { field: number; owner: number } };
export type Tornado = { phase: 'warn' | 'spin' | 'place' | 'calm'; since: number; ms: number; targets: Target[]; sucked: string[] };

export const NO_FX: Fx = { drops: [], bombs: [], booms: [], poofs: [], golds: [], swirls: [], slam: null, quickdraw: false };

export type ChaosStore = {
  live: boolean; // im echten Spiel: der Server bestimmt, hier wird nur gezeigt
  hiddenTraps: number[]; // Fallen, die gerade im Sturm fliegen
  speed: number;
  auto: boolean;
  heat: boolean; // Bewertung der Truhenfelder zeigen
  fx: Fx;
  pick: Pick;
  pile: EventKind[];
  stack: 'none' | 'arriving' | 'ready';
  arrival: number;
  announcing: number; // die Ansage mit dieser Nummer läuft gerade, 0: keine
  gap: Timed | null;
  show: { id: number; kind: ChaosKind } | null;
  active: (Timed & { kind: ChaosKind }) | null;
  hidden: string[]; // Figuren im Zug
  hand: { id: number; kind: CardKind; fresh: boolean }[];
  bonus: { id: number; kind: BonusKind }[];
  flying: { id: number; kind: BonusKind; from: Point; seat: number }[]; // nur der Empfänger sieht, was es ist
  note: { id: number; text: string } | null;
  shake: number;
};

export const useChaos = create<ChaosStore>(() => ({
  live: false, hiddenTraps: [], speed: 1, auto: false, heat: false, fx: NO_FX, pick: null, pile: [], stack: 'none', arrival: 0, announcing: 0, gap: null,
  show: null, active: null, hidden: [], hand: [], bonus: [], flying: [], note: null, shake: 0,
}));


export const pointOfField = (v: GameView, field: number) => ringFields[ringIndex(v, field)];

export function boardToScreen(p: Point): Point {
  const matrix = document.querySelector<SVGSVGElement>('.chaos-board .game-board')?.getScreenCTM();
  return matrix ? new DOMPoint(p.x, p.y).matrixTransform(matrix) : { x: innerWidth / 2, y: innerHeight / 2 };
}


// Im Nebel sieht man nur die Felder bis zwei vor und zwei hinter den eigenen Figuren
// auf der Bahn. Figuren im Haus oder im Ziel sehen nichts.
export function fogFields(v: GameView) {
  if (v.chaos?.seen) return new Set(v.chaos.seen); // im echten Spiel sagt es der Server
  const seen = new Set<number>();
  if (v.you < 0) return seen;
  seen.add(fieldOf(v, v.you, 0)); // das eigene Startfeld bleibt frei
  v.seats[v.you].figures.forEach((f) => {
    if (f.pos < 0 || f.pos >= LAP) return;
    const field = fieldOf(v, v.you, f.pos);
    for (let d = -2; d <= 2; d++) seen.add((field + d + LAP) % LAP);
  });
  return seen;
}

// Die Ansage läuft einmal ganz durch, egal was in der Zwischenzeit passiert
export function announceArrival() {
  const n = useChaos.getState().arrival + 1;
  useChaos.setState({ arrival: n, announcing: n });
  setTimeout(() => useChaos.setState((s) => (s.announcing === n ? { announcing: 0 } : {})), TIMES.arrivalShow + 100);
}

export const askFigure = (hint: string, options: Spot[]) => new Promise<Spot>((done) => useChaos.setState({ pick: { type: 'figure', hint, options, done } }));
export const askField = (hint: string, fields: number[]) => new Promise<number>((done) => useChaos.setState({ pick: { type: 'field', hint, fields, done } }));
export const askNumber = () => new Promise<number>((done) => useChaos.setState({ pick: { type: 'number', done } }));
export const cancelPick = () => useChaos.setState({ pick: null });


// Eine Figur oder Falle ist aus dem Tornado auf ihrem neuen Feld gelandet
export function tornadoLanded(target: Target) {
  const s = useChaos.getState();
  if (target.trap && !s.live && placeTrap) placeTrap(target.trap);
  else if (target.trap) useChaos.setState({ hiddenTraps: s.hiddenTraps.filter((f) => f !== target.trap!.field) });
  else useChaos.setState({ hidden: s.hidden.filter((h) => h !== target.key) });
  if (target.to) useChaos.setState((st) => ({ fx: { ...st.fx, poofs: [...st.fx.poofs, { id: nextPoof--, at: target.to!, color: '#cfeee9' }] } }));
}

// Im Labor gibt es keinen Server, der die Falle wieder hinstellt: das macht das Labor selbst
let placeTrap: ((trap: { field: number; owner: number }) => void) | null = null;
export const setTrapPlacer = (place: typeof placeTrap) => { placeTrap = place; };
let nextPoof = -1; // negativ, damit es sich nicht mit den IDs von Labor und Spiel trifft
