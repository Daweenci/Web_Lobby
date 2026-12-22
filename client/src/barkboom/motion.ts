// Bewegungen auf dem Spieltisch von Bark & Boom. Jeder Flug wird einmal vermessen und
// fertig in Keyframes gerechnet. Danach kann React neu zeichnen, so oft es will, ohne
// dass sich Start oder Ziel verschieben.

export type Point = { x: number; y: number };
export type Spot = Point & { size: number }; // size: Schriftgröße, also Größe der Karte
export type Pose = Point & { s: number; r: number; o?: number }; // Skalierung, Drehung in Grad, Deckkraft

export type Ease = (t: number) => number;

const smooth: Ease = (t) => t * t * (3 - 2 * t);
export const glide: Ease = (t) => smooth(Math.pow(t, 0.82)); // hebt weich ab, gleitet lange aus
export const easeOut: Ease = (t) => 1 - (1 - t) ** 3;
export const easeIn: Ease = (t) => t ** 2.4;
export const linear: Ease = (t) => t;
export const springy: Ease = (t) => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2; // schießt etwas übers Ziel

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export const poseFrame = (p: Pose, offset?: number): Keyframe => ({
  transform: `translate3d(${p.x.toFixed(2)}px, ${p.y.toFixed(2)}px, 0) rotate(${p.r.toFixed(2)}deg) scale(${Math.max(0.001, p.s).toFixed(4)})`,
  opacity: p.o ?? 1,
  ...(offset === undefined ? {} : { offset }),
});

export type Leg = {
  to: Pose;
  ms: number;
  ease?: Ease;
  bend?: number; // wie weit der Bogen ausholt, als Anteil der Strecke
  lift?: number; // so viel größer wird die Karte unterwegs, als läge sie näher am Auge
};

// Reiht Etappen aneinander. Ein Bild je 16 ms, dazwischen linear: So sind Bogen und
// Tempo genau die gerechneten und nicht vom easing des Browsers abhängig
export function route(from: Pose, legs: Leg[]): { frames: Keyframe[]; ms: number } {
  const ms = legs.reduce((sum, leg) => sum + leg.ms, 0);
  const frames = [poseFrame(from, 0)];
  let start = from;
  let begun = 0;
  for (const { to, ms: length, ease = glide, bend = 0, lift = 0 } of legs) {
    const a = start;
    const still = a.x === to.x && a.y === to.y && a.s === to.s && a.r === to.r && (a.o ?? 1) === (to.o ?? 1) && !lift;
    const steps = still ? 1 : Math.max(2, Math.round(length / 16));
    const side = to.x >= a.x ? 1 : -1; // nach außen, nicht quer durch die Mitte
    // Quer von Platz zu Platz am oberen Rand geht der Bogen nach unten über den Tisch, sonst nach oben
    const across = Math.abs(to.y - a.y) < Math.abs(to.x - a.x) * 0.35 && a.y + to.y < innerHeight;
    const mid = {
      x: (a.x + to.x) / 2 + Math.abs(to.y - a.y) * bend * side,
      y: (a.y + to.y) / 2 + Math.abs(to.x - a.x) * bend * (across ? 1 : -1),
    };
    for (let i = 1; i <= steps; i++) {
      const t = ease(i / steps);
      frames.push(poseFrame({
        x: (1 - t) ** 2 * a.x + 2 * t * (1 - t) * mid.x + t * t * to.x,
        y: (1 - t) ** 2 * a.y + 2 * t * (1 - t) * mid.y + t * t * to.y,
        s: lerp(a.s, to.s, t) + Math.sin(Math.PI * Math.min(1, Math.max(0, t))) * lift,
        r: lerp(a.r, to.r, t),
        o: lerp(a.o ?? 1, to.o ?? 1, t),
      }, Math.min(1, (begun + (length * i) / steps) / ms)));
    }
    begun += length;
    start = to;
  }
  return { frames, ms };
}

export function travel(el: Element, from: Pose, legs: Leg[], delay = 0) {
  const { frames, ms } = route(from, legs);
  return el.animate(frames, { duration: ms, delay, fill: 'both' });
}

// Umdrehen der Karte in echtem 3D. Winkel 180 zeigt die Rückseite
export const flip = (el: Element, from: number, to: number, delay: number, ms: number, fill: FillMode = 'both') =>
  el.animate([{ transform: `rotateY(${from}deg)` }, { transform: `rotateY(${to}deg)` }], { duration: ms, delay, fill, easing: 'cubic-bezier(.45,.05,.35,1)' });

export function measure(element: Element | null): Spot | null {
  if (!element) return null;
  const r = element.getBoundingClientRect();
  if (!r.width || !r.height) return null; // ausgeblendet
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, size: parseFloat(getComputedStyle(element).fontSize) };
}
export const find = (selector: string) => measure(document.querySelector(selector));

export const isCalm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function shakeTable(strength = 1) {
  if (isCalm()) return;
  document.querySelector('.bb-screen-inner')?.animate(
    [0, -8, 7, -5, 3, 0].map((x, i) => ({ translate: `${x * strength}px ${(i % 2 ? -x : x) * 0.6 * strength}px` })),
    { duration: 360, easing: 'ease-out' },
  );
}

const seatElement = (seat: number) => document.querySelector<HTMLElement>(`[data-seat="${seat}"]`);

// Der Platz antwortet: Er federt kurz, wenn eine Karte ankommt oder ihn etwas trifft
export function bumpSeat(seat: number, color: string) {
  const place = seatElement(seat);
  const hand = place?.querySelector('.bb-hand'); // am eigenen Platz federt die Hand, nicht der ganze Rand
  const el = hand ?? place;
  if (!el || isCalm()) return;
  const peak = hand ? 1.025 : 1.12;
  el.animate([{ scale: 1 }, { scale: peak, offset: 0.3 }, { scale: 1 - (peak - 1) * 0.3, offset: 0.65 }, { scale: 1 }], { duration: 440, easing: 'ease-out' });
  el.animate([{ filter: `drop-shadow(0 0 1.1rem ${color})` }, { filter: 'drop-shadow(0 0 0 transparent)' }], { duration: 700, easing: 'ease-out' });
}

export function wiggleSeat(seat: number) {
  if (isCalm()) return;
  seatElement(seat)?.animate([0, -9, 8, -6, 4, 0].map((x) => ({ translate: `${x}px 0` })), { duration: 460, easing: 'ease-out' });
}

export function bumpPile(selector: string, down = 4) {
  if (isCalm()) return;
  document.querySelector(selector)?.animate(
    [{ translate: '0 0', scale: 1 }, { translate: `0 ${down}px`, scale: 0.965, offset: 0.35 }, { translate: `0 ${-down / 3}px`, scale: 1.015, offset: 0.7 }, { translate: '0 0', scale: 1 }],
    { duration: 300, easing: 'ease-out' },
  );
}
