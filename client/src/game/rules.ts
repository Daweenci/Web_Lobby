import { fieldOf } from './geometry';
import { HOME, type CardKind, type GameView } from './types';

// Nur damit man sieht, was geht. Entschieden wird auf dem Server (game/play.go).

const FIGURES = 4;
const LEAVE_ON = 6; // nur damit kommt eine Figur aus dem Haus

// Wo eine eigene Figur mit n Schritten ankommt, oder null, wenn es nicht geht
export function targetOf(view: GameView, figure: number, n: number): number | null {
  const figures = view.seats[view.you].figures;
  const { pos, walkAt, stopUntil } = figures[figure];
  if (view.chaos?.active === 'tornado') return null; // solange der Sturm tobt, zieht keiner
  if (pos === HOME && n !== LEAVE_ON || stopUntil > 0) return null;
  if (pos === HOME && startShielded(view)) return null;
  const to = pos === HOME ? 0 : pos + n;
  const taken = figures.some((f) => !f.walkAt && f.pos === to);
  return walkAt || taken || to >= view.lap + FIGURES ? null : to;
}

// Steht auf dem eigenen Startfeld ein Gegner mit Schild, kommt keiner raus, bis es abläuft
function startShielded(view: GameView) {
  const start = fieldOf(view, view.you, 0);
  return view.seats.some((s, seat) => seat !== view.you &&
    s.figures.some((f) => !f.walkAt && f.shieldUntil > 0 && fieldOf(view, seat, f.pos) === start));
}

export const isWalking = (view: GameView, seat: number) => view.seats[seat].figures.some((f) => f.walkAt > 0);

// Eigene Figuren, die mit der Karte etwas anfangen können
export function usableFigures(view: GameView, kind: CardKind, n: number): number[] {
  const figures = view.seats[view.you].figures;
  const all = figures.map((_, i) => i);
  if (kind === 'shield') {
    return all.filter((i) => figures[i].walkAt > 0 || fieldOf(view, view.you, figures[i].pos) >= 0);
  }
  if (n === 0 || isWalking(view, view.you)) return [];
  return all.filter((i) => targetOf(view, i, n) !== null);
}

export type Threat = { seat: number; figure: number; by: number };

// Figuren, die gleich geschlagen werden, wenn niemand etwas tut. Ein Schild rettet
// nur, wenn es bis zur Ankunft hält.
export function threatsOf(view: GameView): Threat[] {
  return view.seats.flatMap((attacker, by) => attacker.figures.flatMap((walker) => {
    const field = walker.walkAt ? fieldOf(view, by, walker.to) : -1;
    if (field < 0) return [];
    const arrival = walker.walkAt + (walker.to - walker.pos) * view.stepMs;
    return view.seats.flatMap((s, seat) => s.figures.flatMap((f, figure) =>
      seat !== by && !f.walkAt && fieldOf(view, seat, f.pos) === field && f.shieldUntil <= arrival
        ? [{ seat, figure, by }] : []));
  }));
}

export const hasTrap = (view: GameView, field: number) => view.traps.some((t) => t.field === field);

export const isTaken = (view: GameView, field: number) =>
  view.seats.some((s, i) => s.figures.some((f) => !f.walkAt && fieldOf(view, i, f.pos) === field));
