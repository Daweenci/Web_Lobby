// Sense Check, wie es der Server schickt (senses/view.go)

// Was gesucht und eingestellt wird. Farben: HSV wie auf den Reglern, Farbton 0–360,
// Sättigung (grau bis kräftig) und Helligkeit (schwarz bis zur vollen Farbe) je 0–100.
// Töne: nur hz. Rhythmus: Zeiten der Klänge in ms ab dem ersten, und welcher Klang.
// Formen: Formtyp, Zentrum (-1 bis 1) und Skalierung. Zeit: Dauer in ms.
export type Answer = {
  h: number;
  s: number;
  v: number;
  hz: number;
  taps?: number[];
  sound?: string;
  shape?: string;
  x?: number;
  y?: number;
  scale?: number;
  ms?: number;
};
export type HSV = Pick<Answer, 'h' | 's' | 'v'>;
export type Category = 'colors' | 'tones' | 'rhythm' | 'shape' | 'time';

export type SensesPhase = 'ready' | 'show' | 'guess' | 'reveal' | 'done';

export type SensesSeat = {
  id: string;
  auto: boolean;
  locked: boolean;
  points: number[]; // je fertige Runde
  guesses?: Answer[]; // je fertige Runde
};

export type SensesView = {
  kind: 'senses';
  now: number;
  startAt: number;
  category: Category; // der laufenden Runde
  categories: Category[];
  perCategory: number;
  round: number;
  rounds: number;
  phase: SensesPhase;
  until: number;
  guessMs: number;
  showMs: number;
  sound?: string; // Rhythmus: welcher Klang
  beats?: number; // Rhythmus: wie viele Klänge
  shape?: string; // Formen: welche Form
  target?: Answer; // nur solange sie gezeigt oder gespielt wird und bei der Auflösung
  targets: Answer[]; // was in den fertigen Runden gesucht war
  you: number; // -1: Zuschauer
  start?: Answer;
  guess?: Answer;
  seats: SensesSeat[];
  winner: number;
};

// CSS kennt kein HSV, also umrechnen nach HSL
export const css = (c: HSV) => {
  const v = c.v / 100;
  const l = v * (1 - c.s / 200);
  const s = l > 0 && l < 1 ? (v - l) / Math.min(l, 1 - l) : 0;
  return `hsl(${c.h.toFixed(1)} ${(s * 100).toFixed(1)}% ${(l * 100).toFixed(1)}%)`;
};

export const total = (points: number[]) => points.reduce((a, b) => a + b, 0);

// Text, der auf der Farbe lesbar bleibt: grob die wahrgenommene Helligkeit
export const inkOn = (c: HSV) => {
  const k = (n: number) => (n + c.h / 60) % 6;
  const f = (n: number) => (c.v / 100) * (1 - (c.s / 100) * Math.max(0, Math.min(k(n), 4 - k(n), 1)));
  return 0.2126 * f(5) + 0.7152 * f(3) + 0.0722 * f(1) > 0.5 ? '#14110f' : '#fff';
};

export const categoryOf = (view: SensesView, round: number): Category =>
  view.categories[Math.min(Math.floor(round / view.perCategory), view.categories.length - 1)];
