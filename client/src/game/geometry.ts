import type { GameView } from './types';

// Das Brett ist ein Kreuz auf 11 mal 11 Feldern, jedes 100 Einheiten groß.
export const CELL = 100;
export const BOARD = 11 * CELL;

export type Point = { x: number; y: number };

const cell = (x: number, y: number): Point => ({ x: (x + 0.5) * CELL, y: (y + 0.5) * CELL });

// Ein Viertel der Strecke, vom Startfeld links bis vor das Startfeld oben
const QUARTER: [number, number][] = [
  [0, 4], [1, 4], [2, 4], [3, 4], [4, 4], [4, 3], [4, 2], [4, 1], [4, 0], [5, 0],
];
const GOAL: [number, number][] = [[1, 5], [2, 5], [3, 5], [4, 5]];
const YARD: [number, number][] = [[0.95, 1.75], [2.05, 1.75], [0.95, 2.85], [2.05, 2.85]];

const turn = ([x, y]: [number, number], times: number): [number, number] =>
  times === 0 ? [x, y] : turn([10 - y, x], times - 1);

// Arme im Uhrzeigersinn: 0 links oben, 1 rechts oben, 2 rechts unten, 3 links unten.
// Das Brett ist so gedreht, dass das eigene Haus immer unten links liegt.
export function armOf(view: GameView, seat: number) {
  const arm = (view.seats[seat].start * 4) / view.lap;
  const own = view.you >= 0 ? (view.seats[view.you].start * 4) / view.lap : 3;
  return (arm + 3 - own + 4) % 4;
}

const ring = Array.from({ length: 40 }, (_, i) => {
  const [x, y] = turn(QUARTER[i % 10], Math.floor(i / 10));
  return cell(x, y);
});
const goals = [0, 1, 2, 3].map((arm) => GOAL.map((g) => cell(...turn(g, arm))));
// Das Haus wird nicht mitgedreht, sonst läge es je nach Ecke anders zum Namen
const yards = [0, 1, 2, 3].map((arm) => YARD.map(([x, y]) =>
  cell(arm === 1 || arm === 2 ? x + 7 : x, arm >= 2 ? y + 5.4 : y)));

export const ringFields = ring;
export const goalFields = (arm: number) => goals[arm];
export const yardFields = (arm: number) => yards[arm];

// Feld der Rundstrecke, wie der Server es zählt, auf den gedrehten Ring
export function ringIndex(view: GameView, field: number) {
  const own = view.you >= 0 ? view.seats[view.you].start : 30;
  return (field + 30 - own + 2 * view.lap) % view.lap;
}

// Richtung zum vorigen Feld in Grad, dorthin schleudert ein Sprungbrett
export function backAngle(view: GameView, field: number) {
  const i = ringIndex(view, field);
  const here = ring[i];
  const back = ring[(i + view.lap - 1) % view.lap];
  return (Math.atan2(back.y - here.y, back.x - here.x) * 180) / Math.PI;
}

// fieldOf liefert -1 für Haus und Ziel
export function fieldOf(view: GameView, seat: number, pos: number) {
  return pos < 0 || pos >= view.lap ? -1 : (view.seats[seat].start + pos) % view.lap;
}

export function pointOf(view: GameView, seat: number, figure: number, pos: number): Point {
  const arm = armOf(view, seat);
  if (pos < 0) return yards[arm][figure];
  if (pos >= view.lap) return goals[arm][Math.min(pos - view.lap, 3)];
  return ring[ringIndex(view, fieldOf(view, seat, pos))];
}
