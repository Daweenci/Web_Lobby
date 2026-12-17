import { create } from 'zustand';
import { serverNow, useGame } from '@/game/gameStore';
import { fieldOf, ringFields, ringIndex, type Point } from '@/game/geometry';
import type { CardKind, GameEvent, GameView } from '@/game/types';
import { BONUSES, CHAOS, EVENTS, TIMES, type BonusKind, type ChaosKind, type EventKind } from './chaos';

// Die Testseite spielt alles nur im Browser nach: ein Brett mit vier Spielern, das
// sich per Knopf mit jedem Event und jeder Bonuskarte bespielen lässt. Die Regeln hier
// sind eine einfache Nachbildung, nicht der Server.

const LAP = 40;
const STEP = 500;
const YOU = 0;
export const NAMES = ['You', 'Panda', 'Wizard', 'Luna'];
export const STATIONS = [4, 14, 24, 34]; // die inneren Ecken des Kreuzes
const STARTS = [0, 10, 20, 30];

type Spot = { seat: number; figure: number };

export type Pick =
  | null
  | { type: 'field'; hint: string; fields: number[]; done: (field: number) => void }
  | { type: 'figure'; hint: string; options: Spot[]; done: (spot: Spot) => void }
  | { type: 'number'; done: (n: number) => void };

type Timed = { until: number; total: number };
type Rider = Spot & { exit: number }; // exit: Index der Station, an der ausgestiegen wird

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

type LabStore = {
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

let nextID = 1;
const id = () => nextID++;
const shuffle = <T,>(list: T[]) => {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
};
const pickOne = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)];

const DECK: CardKind[] = ['1', '2', '3', '4', '5', '6', 'stop', 'shield', 'trap', 'joker', 'echo'];
const newCard = (fresh = false) => ({ id: id(), kind: pickOne(DECK), fresh });

export const useLab = create<LabStore>(() => ({
  live: false, hiddenTraps: [], speed: 1, auto: false, heat: false, fx: NO_FX, pick: null, pile: [], stack: 'none', arrival: 0, announcing: 0, gap: null,
  show: null, active: null, hidden: [], hand: Array.from({ length: 6 }, () => newCard()), bonus: [], flying: [], note: null, shake: 0,
}));

const lab = () => useLab.getState();
const setFx = (change: (fx: Fx) => Partial<Fx>) => useLab.setState((s) => ({ fx: { ...s.fx, ...change(s.fx) } }));
const ms = (x: number) => x / lab().speed;
const until = (x: number): Timed => ({ until: Date.now() + ms(x), total: ms(x) });
export const note = (text: string) => useLab.setState({ note: { id: id(), text } });
const shake = () => useLab.setState((s) => ({ shake: s.shake + 1 }));

// ---------- Abläufe, die sich abbrechen lassen ----------

type Token = { alive: boolean; cleanups: (() => void)[] };
const ABORT = new Error('abort');
const lanes = new Map<string, Token>();

function kill(t: Token) {
  if (!t.alive) return;
  t.alive = false;
  t.cleanups.splice(0).reverse().forEach((f) => f());
}

function sleep(t: Token, x: number) {
  return new Promise<void>((resolve, reject) => {
    if (!t.alive) return reject(ABORT);
    const timer = setTimeout(() => (t.alive ? resolve() : reject(ABORT)), ms(x));
    t.cleanups.push(() => { clearTimeout(timer); reject(ABORT); });
  });
}

async function run(name: string, script: (t: Token) => Promise<void>) {
  const old = lanes.get(name);
  if (old) kill(old);
  const t: Token = { alive: true, cleanups: [] };
  lanes.set(name, t);
  try {
    await script(t);
  } catch (e) {
    if (e !== ABORT) console.error(e);
  } finally {
    kill(t);
    if (lanes.get(name) === t) lanes.delete(name);
  }
}

// ---------- Das Brett ----------

const V = () => useGame.getState().view!;
const fig = (v: GameView, { seat, figure }: Spot) => v.seats[seat].figures[figure];
const onTrack = (pos: number) => pos >= 0 && pos < LAP;
const posOf = (seat: number, field: number) => (field - STARTS[seat] + LAP) % LAP;
export const pointOfField = (v: GameView, field: number) => ringFields[ringIndex(v, field)];
const shielded = (v: GameView, s: Spot) => fig(v, s).shieldUntil > serverNow();
const same = (a: Spot, b: Spot) => a.seat === b.seat && a.figure === b.figure;

function track(v: GameView) {
  return v.seats.flatMap((seat, s) => seat.figures.flatMap((f, i) =>
    onTrack(f.pos) ? [{ seat: s, figure: i, field: fieldOf(v, s, f.pos) }] : []));
}
const standing = (v: GameView, field: number) =>
  track(v).find((f) => f.field === field && !fig(v, f).walkAt);

function commit(change: (v: GameView) => void, events: GameEvent[] = []) {
  const v = structuredClone(V());
  change(v);
  v.now = serverNow();
  useGame.getState().update(v, events);
}

function startView(): GameView {
  // Die Hälfte aller Figuren ist im Ziel, also kommt gleich der Chaos-Stapel
  const positions = [[41, 22, 5, -1], [40, 15, 31, 43], [42, 8, 41, -1], [3, 40, -1, -1]];
  return {
    now: Date.now(), startAt: 0, stepMs: STEP, refillMs: 4000, shieldMs: 5000, stoppedMs: 5000, lap: LAP,
    seats: positions.map((figures, s) => ({
      id: `p${s}`, start: STARTS[s], auto: s !== YOU, cards: 6, bonus: 0, lockedUntil: 0, refillAt: 0, captures: 0, played: 0,
      figures: figures.map((pos) => ({ pos, to: pos, walkAt: 0, shieldUntil: 0, stopUntil: 0 })),
    })),
    you: YOU, hand: [], draw: 17, last: '', traps: [{ field: 27, owner: 2 }, { field: 14, owner: 1 }, { field: 37, owner: 3 }],
    winner: -1, ranking: [], bonus: [], chaos: null,
  };
}

export function reset() {
  lanes.forEach(kill);
  lanes.clear();
  const s = lab();
  useLab.setState({
    fx: NO_FX, pick: null, pile: [], stack: 'none', gap: null, show: null, active: null, hidden: [], flying: [], bonus: [],
    hand: Array.from({ length: 6 }, () => newCard()), note: null, auto: s.auto,
  });
  const v = startView();
  v.stepMs = STEP / s.speed;
  useGame.getState().update(v, [], NAMES.map((name, i) => ({ id: `p${i}`, name, avatar: '', isBot: i !== YOU })));
}

export function setSpeed(speed: number) {
  useLab.setState({ speed });
  commit((v) => { v.stepMs = STEP / speed; });
}

// Laufen Feld für Feld, damit Vorbeiziehen (Kartoffel) im richtigen Moment passiert
async function walk(t: Token, who: Spot, steps: number) {
  const from = fig(V(), who).pos;
  commit((v) => { const f = fig(v, who); f.to = from + steps; f.walkAt = serverNow(); });
  for (let i = 1; i <= steps; i++) {
    await sleep(t, STEP);
    if (!fig(V(), who).walkAt) return; // angehalten, etwa vom Tornado
    if (i < steps) passBy(who, from + i);
  }
  land(who, from + steps);
}

function land(who: Spot, target: number) {
  const v = structuredClone(V());
  const events: GameEvent[] = [];
  let pos = target;
  const take = (p: number) => {
    const f = fig(v, who);
    f.pos = p; f.to = p; f.walkAt = 0;
  };
  let victim: Spot | null = null;
  if (onTrack(pos)) {
    const field = fieldOf(v, who.seat, pos);
    const trap = v.traps.findIndex((tr) => tr.field === field);
    const other = standing(v, field);
    if (trap >= 0) {
      const owner = v.traps[trap].owner;
      v.traps.splice(trap, 1);
      if (shielded(v, who)) {
        events.push({ type: 'trapBroken', seat: owner < 0 ? who.seat : owner, victim: who.seat, figure: who.figure, from: pos, to: pos });
      } else {
        const back = freeBehind(v, who, Math.max(pos - 5, 0));
        events.push({ type: 'trapped', seat: owner < 0 ? who.seat : owner, victim: who.seat, figure: who.figure, from: pos, to: back });
        pos = back;
      }
    } else if (other && !same(other, who)) {
      if (shielded(v, other)) {
        events.push({ type: 'blocked', seat: who.seat, victim: other.seat, figure: other.figure, from: fig(v, other).pos, to: fig(v, other).pos });
        pos = freeBehind(v, who, pos - 1);
      } else {
        events.push({ type: 'captured', seat: who.seat, victim: other.seat, figure: other.figure, from: fig(v, other).pos, to: -1 });
        Object.assign(fig(v, other), { pos: -1, to: -1, walkAt: 0, shieldUntil: 0, stopUntil: 0 });
        victim = other;
      }
    }
  }
  take(pos);
  events.push({ type: 'landed', seat: who.seat, victim: who.seat, figure: who.figure, from: target, to: pos });
  useGame.getState().update({ ...v, now: serverNow() }, events);
  if (events.some((e) => e.type === 'captured' || e.type === 'trapped')) shake();
  if (victim) gone(victim, who);
  afterLanding(who);
}

// Geht zurück bis zu einem freien Feld, ohne jemanden zu schlagen
function freeBehind(v: GameView, who: Spot, pos: number) {
  for (let p = pos; p >= 0; p--) {
    const other = standing(v, fieldOf(v, who.seat, p));
    if (!other || same(other, who)) return p;
  }
  return 0;
}

// Eine Figur ist raus. by: wer sie direkt geschlagen hat, sonst null (Bombe, Nuke)
function gone(who: Spot, by: Spot | null) {
  const { crown, potato } = lab().fx;
  if (crown && same(crown, who)) {
    if (by) setFx((fx) => ({ crown: { ...fx.crown!, ...by, hop: fx.crown!.hop + 1 } }));
    else { setFx(() => ({ crown: undefined })); note('The crown is gone, its figure died without being knocked out'); endEvent('crown'); }
  }
  if (potato && same(potato, who)) {
    setFx(() => ({ potato: undefined }));
    note('The potato is out of the game, its carrier was knocked out');
    endEvent('potato');
  }
}

function sendHome(list: Spot[]) {
  if (!list.length) return;
  const v = V();
  commit((nv) => list.forEach((s) => Object.assign(fig(nv, s), { pos: -1, to: -1, walkAt: 0, shieldUntil: 0, stopUntil: 0 })),
    list.map((s) => ({ type: 'captured' as const, seat: s.seat, victim: s.seat, figure: s.figure, from: fig(v, s).pos, to: -1 })));
  list.forEach((s) => gone(s, null));
}

// Was beim Ankommen noch passiert: Truhe, Zug, Krone im Ziel
function afterLanding(who: Spot) {
  const v = V();
  const pos = fig(v, who).pos;
  const { chest, train, crown } = lab().fx;
  if (crown && same(crown, who) && pos >= LAP) {
    setFx(() => ({ crown: undefined }));
    award(who.seat, pickOne(BONUSES), pointOfGoal(v, who));
    note(`${NAMES[who.seat]} brought the crown home`);
    endEvent('crown');
  }
  if (!onTrack(pos)) return;
  const field = fieldOf(v, who.seat, pos);
  if (chest && !chest.opened && chest.field === field) {
    setFx((fx) => ({ chest: { ...fx.chest!, opened: true } }));
    setTimeout(() => award(who.seat, pickOne(BONUSES), pointOfField(V(), field)), ms(700));
    setTimeout(() => setFx((fx) => (fx.chest?.field === field && fx.chest.opened ? { chest: undefined } : {})), ms(TIMES.chestOpen));
  }
  if (train && train.state === 'wait' && train.stations[train.leg] === field && !train.used.includes(who.seat)) {
    const rest = LAP - 1 - pos; // so weit darf die Fahrt höchstens gehen
    if (rest >= 10) {
      setFx((fx) => ({ train: { ...fx.train!, riders: [...fx.train!.riders, { ...who, exit: (train.leg + 1) % 4 }], used: [...fx.train!.used, who.seat] } }));
      useLab.setState((s) => ({ hidden: [...s.hidden, `${who.seat}-${who.figure}`] }));
      note(`${NAMES[who.seat]} boarded the train`);
    } else {
      note(`${NAMES[who.seat]} stays: the ride would pass their goal`);
    }
  }
}

const pointOfGoal = (v: GameView, who: Spot) => {
  const p = fig(v, who).pos;
  return onTrack(p) ? pointOfField(v, fieldOf(v, who.seat, p)) : { x: 550, y: 550 };
};

// Kartoffel wechselt beim Vorbeiziehen, nie an eine Figur mit Schild
function passBy(walker: Spot, pos: number) {
  const { potato } = lab().fx;
  if (!potato) return;
  const v = V();
  const field = fieldOf(v, walker.seat, pos);
  const there = standing(v, field);
  if (!there || same(there, walker)) return;
  let to: Spot | null = null;
  if (same(potato, walker) && !shielded(v, there)) to = there;
  else if (same(potato, there) && !shielded(v, walker)) to = walker;
  if (to) {
    const target = to;
    setFx((fx) => ({ potato: { ...fx.potato!, ...target, hop: fx.potato!.hop + 1 } }));
  }
}

// ---------- Belohnungen und Hand ----------

// Welche Karte es ist, sieht nur der Empfänger, alle anderen sehen die Rückseite
function award(seat: number, kind: BonusKind, from: Point) {
  const fly = { id: id(), kind, from: boardToScreen(from), seat };
  useLab.setState((s) => ({ flying: [...s.flying, fly] }));
  if (seat !== YOU) note(`${NAMES[seat]} got a secret bonus card`);
  setTimeout(() => {
    useLab.setState((s) => ({ flying: s.flying.filter((f) => f !== fly) }));
    if (seat === YOU) giveBonus(kind);
  }, 950);
}

export function boardToScreen(p: Point): Point {
  const matrix = document.querySelector<SVGSVGElement>('.lab-board .game-board')?.getScreenCTM();
  return matrix ? new DOMPoint(p.x, p.y).matrixTransform(matrix) : { x: innerWidth / 2, y: innerHeight / 2 };
}

// Höchstens zwei Bonuskarten, danach ersetzt die neue die neuere der beiden
export function giveBonus(kind: BonusKind) {
  useLab.setState({ bonus: [{ id: id(), kind }] });
}

export function playHandCard(cardID: number) {
  const card = lab().hand.find((c) => c.id === cardID);
  if (!card) return;
  const spend = () => useLab.setState((s) => ({
    hand: s.fx.quickdraw
      ? s.hand.map((c) => (c.id === cardID ? newCard(true) : c))
      : s.hand.filter((c) => c.id !== cardID),
  }));
  if (card.kind !== 'trap') return spend();
  // Eine Falle geht nur auf freie Felder, im Nebel nur auf die, die man sieht
  run(`trap-${cardID}`, async (t) => {
    const v = V();
    const seen = lab().fx.fog ? fogFields(v) : null;
    const free = Array.from({ length: LAP }, (_, f) => f).filter((f) => !STATIONS_TAKEN().includes(f) &&
      !v.traps.some((tr) => tr.field === f) && !standing(v, f) && lab().fx.chest?.field !== f && (!seen || seen.has(f)));
    const field = await askField(seen ? 'Trap: only on fields you can see' : 'Trap: pick a free field', free);
    spend();
    await dropTrap(t, field, YOU, 700); // aus der Hand geht es schnell
  });
}

// Stationen gibt es nur, solange der Zug fährt
const STATIONS_TAKEN = () => lab().fx.train?.stations ?? [];

// Eine Falle fällt vom Himmel: erst wächst ihr Schatten, dann schlägt sie ein
async function dropTrap(t: Token, field: number, owner: number, fall = TIMES.rainShadow) {
  const drop = { id: id(), field, owner, ms: ms(fall) };
  setFx((fx) => ({ drops: [...fx.drops, drop] }));
  t.cleanups.push(() => setFx((fx) => ({ drops: fx.drops.filter((d) => d !== drop) })));
  await sleep(t, fall);
  setFx((fx) => ({ drops: fx.drops.filter((d) => d !== drop), poofs: [...fx.poofs, { id: id(), at: pointOfField(V(), field), color: '#b9a58a' }] }));
  commit((v) => { if (!v.traps.some((tr) => tr.field === field)) v.traps.push({ field, owner }); });
}

// Im Nebel sieht man nur die Felder bis zwei vor und zwei hinter den eigenen Figuren
// auf der Bahn. Figuren im Haus oder im Ziel sehen nichts.
export function fogFields(v: GameView) {
  if (v.chaos?.seen) return new Set(v.chaos.seen); // im echten Spiel sagt es der Server
  const seen = new Set<number>();
  if (v.you < 0) return seen;
  seen.add(fieldOf(v, v.you, 0)); // das eigene Startfeld bleibt frei
  v.seats[v.you].figures.forEach((f) => {
    if (!onTrack(f.pos)) return;
    const field = fieldOf(v, v.you, f.pos);
    for (let d = -2; d <= 2; d++) seen.add((field + d + LAP) % LAP);
  });
  return seen;
}

// Zum Ausprobieren der Krone: der Letzte stellt eine Figur aufs Startfeld
export function demoBringOut() {
  const v = V();
  const seat = lastPlayer(v);
  const home = v.seats[seat].figures.findIndex((f) => f.pos < 0);
  if (home < 0) return note(`${NAMES[seat]} has no figure left at home`);
  if (standing(v, STARTS[seat])) return note(`${NAMES[seat]}'s start field is taken`);
  commit((nv) => { const f = nv.seats[seat].figures[home]; f.pos = f.to = 0; });
  note(`${NAMES[seat]} (last place) brought a figure out`);
}
export const newHand = () => useLab.setState({ hand: Array.from({ length: 6 }, () => newCard(true)) });

// ---------- Stapel, Ziehen, Pause ----------

// Die Ansage läuft einmal ganz durch, egal was in der Zwischenzeit passiert
export function announceArrival() {
  const n = useLab.getState().arrival + 1;
  useLab.setState({ arrival: n, announcing: n });
  setTimeout(() => useLab.setState((s) => (s.announcing === n ? { announcing: 0 } : {})), TIMES.arrivalShow + 100);
}

export function stackArrives() {
  run('stack', async (t) => {
    announceArrival();
    useLab.setState({ stack: 'arriving', pile: shuffle(EVENTS), gap: null });
    await sleep(t, TIMES.arrival * lab().speed); // die Ansage läuft immer in echter Zeit
    useLab.setState({ stack: 'ready' });
    if (lab().auto) startGap(TIMES.firstGap);
  });
}

function startGap(ms: number = TIMES.gap) {
  run('gap', async (t) => {
    useLab.setState({ gap: until(ms) });
    await sleep(t, ms);
    useLab.setState({ gap: null });
    drawNext();
  });
}

export function drawNext() {
  let pile = lab().pile;
  if (!pile.length) pile = shuffle(EVENTS); // erst wenn alles einmal dran war, wird neu gemischt
  const [kind, ...rest] = pile;
  useLab.setState({ pile: rest });
  playEvent(kind);
}

export function setAuto(auto: boolean) {
  useLab.setState({ auto });
  if (!auto) { const g = lanes.get('gap'); if (g) kill(g); useLab.setState({ gap: null }); }
  else if (!lanes.has('event') && lab().stack === 'ready') startGap();
}

const SCRIPTS: Record<EventKind, (t: Token) => Promise<void>> = {
  nuke, fog, train, trapRain, tornado, chest, crown, quickdraw, potato,
};

export function playEvent(kind: EventKind) {
  const g = lanes.get('gap');
  if (g) kill(g);
  useLab.setState({ gap: null });
  run('event', async (t) => {
    useLab.setState({ show: { id: id(), kind }, active: null });
    await sleep(t, TIMES.reveal * 0.82 * lab().speed); // die Karte selbst läuft in echter Zeit
    try {
      await SCRIPTS[kind](t);
    } finally {
      useLab.setState({ active: null });
    }
    if (lab().auto && lab().stack === 'ready') startGap();
  });
}

function endEvent(kind: EventKind) {
  if (lab().active?.kind === kind) { const t = lanes.get('event'); if (t) kill(t); if (lab().auto) startGap(); }
}

const banner = (t: Token, kind: ChaosKind, total: number) => {
  useLab.setState({ active: { kind, ...until(total) } });
  t.cleanups.push(() => useLab.setState({ active: null }));
};

// ---------- Die Events ----------

async function nuke(t: Token) {
  const half = Math.floor(Math.random() * 4); // oben, rechts, unten, links
  banner(t, 'nuke', TIMES.nuke);
  setFx(() => ({ nuke: { half, ...until(TIMES.nuke) } }));
  t.cleanups.push(() => setFx(() => ({ nuke: undefined })));
  await sleep(t, TIMES.nuke);
  setFx((fx) => ({ nuke: { ...fx.nuke!, boom: true } }));
  shake();
  await sleep(t, 250);
  const v = V();
  const inside = (p: Point) => [p.y <= 550, p.x >= 550, p.y >= 550, p.x <= 550][half];
  const hit = track(v).filter((f) => inside(pointOfField(v, f.field)) && !shielded(v, f));
  sendHome(hit);
  await sleep(t, 2000 * lab().speed); // der Pilz braucht seine Zeit, auch im schnellen Lauf
}

async function fog(t: Token) {
  banner(t, 'fog', TIMES.fog);
  setFx(() => ({ fog: {} }));
  t.cleanups.push(() => setFx(() => ({ fog: undefined })));
  await sleep(t, TIMES.fog);
  setFx(() => ({ fog: { leaving: true } }));
  await sleep(t, 900);
}

async function train(t: Token) {
  const first = Math.floor(Math.random() * 4);
  const stations = [0, 1, 2, 3].map((i) => STATIONS[(first + i) % 4]);
  const total = 4 * TIMES.trainWait + 4 * TIMES.trainRide;
  banner(t, 'train', total);
  // Fallen auf den Stationen gehen kaputt
  const broken = V().traps.filter((tr) => stations.includes(tr.field));
  if (broken.length) {
    commit((v) => { v.traps = v.traps.filter((tr) => !stations.includes(tr.field)); });
    setFx((fx) => ({ poofs: [...fx.poofs, ...broken.map((tr) => ({ id: id(), at: pointOfField(V(), tr.field), color: '#ffc933' }))] }));
  }
  const state = (leg: number, s: 'wait' | 'ride' | 'gone', x: number) =>
    setFx((fx) => ({ train: { ...(fx.train ?? { riders: [], used: [] }), stations, leg, state: s, since: Date.now(), ms: ms(x) } }));
  t.cleanups.push(() => { setFx(() => ({ train: undefined })); useLab.setState({ hidden: [] }); });

  // Zum Ausprobieren: ein Bot steigt an der ersten Station ein, an der zweiten steht
  // schon eine eigene Figur auf dem Ausstiegsfeld, also rutscht er auf die Station zurück.
  // Es fährt nur, wer dabei nicht am eigenen Ziel vorbeikommt.
  const seat = [1, 2, 3].find((s) => posOf(s, stations[0]) >= 2 && posOf(s, stations[0]) <= 29) ?? 1;
  const panda = { seat, figure: [0, 1, 1, 0][seat] };
  const blocker = { seat: YOU, figure: 3 };
  commit((v) => {
    fig(v, panda).pos = fig(v, panda).to = posOf(seat, (stations[0] + LAP - 2) % LAP);
    fig(v, blocker).pos = fig(v, blocker).to = posOf(YOU, (stations[1] + 1) % LAP);
  });

  for (let leg = 0; leg < 4; leg++) {
    state(leg, 'wait', TIMES.trainWait);
    if (leg === 0) { await sleep(t, 1200); await walk(t, panda, 2); await sleep(t, TIMES.trainWait - 1200 - 2 * STEP); }
    else await sleep(t, TIMES.trainWait);
    // Wer drin sitzt, fliegt unsichtbar mit zur nächsten Station
    const riders = lab().fx.train!.riders;
    commit((v) => riders.forEach((r) => {
      const f = fig(v, r);
      f.pos = f.to = posOf(r.seat, stations[(leg + 1) % 4]);
    }));
    state(leg, 'ride', TIMES.trainRide);
    await sleep(t, TIMES.trainRide);
    unload((leg + 1) % 4, stations);
  }
  state(0, 'gone', 900);
  await sleep(t, 900);
}

// Aussteigen schlägt nie: wer zuerst eingestiegen ist, steht vorn, die anderen rutschen nach hinten
function unload(station: number, stations: number[]) {
  const riders = lab().fx.train!.riders.filter((r) => r.exit === station);
  if (!riders.length) return;
  setFx((fx) => ({ train: { ...fx.train!, riders: fx.train!.riders.filter((r) => r.exit !== station) } }));
  const v = structuredClone(V());
  riders.forEach((r) => {
    let field = (stations[station] + 1) % LAP;
    while (standing(v, field)) field = (field + LAP - 1) % LAP;
    const f = fig(v, r);
    f.pos = f.to = posOf(r.seat, field);
    f.walkAt = 0;
  });
  useLab.setState((s) => ({ hidden: s.hidden.filter((h) => !riders.some((r) => h === `${r.seat}-${r.figure}`)) }));
  // erst sichtbar machen, dann den kleinen Hüpfer auf den Platz
  requestAnimationFrame(() => {
    useGame.getState().update({ ...v, now: serverNow() }, []);
    riders.forEach((r) => {
      land(r, fig(v, r).pos);
      if (fig(v, r).pos !== posOf(r.seat, (stations[station] + 1) % LAP)) note(`${NAMES[r.seat]} slid back, the exit was taken`);
    });
  });
}

async function trapRain(t: Token) {
  banner(t, 'trapRain', TIMES.rainEvery * TIMES.rainCount);
  setFx(() => ({ rain: true }));
  t.cleanups.push(() => setFx(() => ({ rain: undefined })));
  for (let i = 0; i < TIMES.rainCount; i++) {
    const v = V();
    const free = Array.from({ length: LAP }, (_, f) => f).filter((f) => !STARTS.includes(f) && !STATIONS_TAKEN().includes(f) &&
      !v.traps.some((tr) => tr.field === f) && !standing(v, f) && lab().fx.chest?.field !== f);
    // Die Schatten wachsen schon, während die vorige Falle noch fällt
    const falling = lab().fx.drops.map((d) => d.field);
    const open = shuffle(free.filter((f) => !falling.includes(f)));
    for (const field of open.slice(0, TIMES.rainBatch)) dropTrap(t, field, -1).catch(() => {}); // neutrale Fallen, sie bleiben liegen
    await sleep(t, TIMES.rainEvery);
  }
  await sleep(t, Math.max(0, TIMES.rainShadow - TIMES.rainEvery) + 300);
}

async function tornado(t: Token) {
  banner(t, 'tornado', TIMES.tornadoWarn + 1400 + 2000 + 600 + 200); // genau so lang wie der Sturm
  const phase = (p: Tornado['phase'], x: number, targets: Target[] = []) =>
    setFx((fx) => ({ tornado: { phase: p, since: Date.now(), ms: ms(x), targets, sucked: fx.tornado?.sucked ?? [] } }));
  phase('warn', TIMES.tornadoWarn);
  t.cleanups.push(() => { setFx(() => ({ tornado: undefined })); useLab.setState({ hidden: [] }); });

  // Zum Ausprobieren: Luna schildet sich, Wizard ist beim Sturm mitten im Lauf
  const luna = { seat: 3, figure: 0 };
  const wizard = { seat: 2, figure: 0 };
  if (onTrack(fig(V(), luna).pos)) commit((v) => { fig(v, luna).shieldUntil = serverNow() + ms(5000); });
  await sleep(t, 600);
  if (onTrack(fig(V(), wizard).pos) && !fig(V(), wizard).walkAt) walk(t, wizard, 6).catch(() => {});
  await sleep(t, TIMES.tornadoWarn - 600 - 1100);

  // Laufende Figuren beenden den angefangenen Schritt, alles löst sich auf
  const v = V();
  v.seats.forEach((seat, s) => seat.figures.forEach((f, i) => {
    if (!f.walkAt) return;
    const done = Math.min(Math.ceil((serverNow() - f.walkAt) / v.stepMs), f.to - f.pos);
    land({ seat: s, figure: i }, f.pos + done);
  }));
  await sleep(t, 1100); // immer, damit der Sturm gleich lang dauert

  // Der Sturm zieht einmal von links nach rechts übers Brett und saugt alles ein, was
  // keinen Schild hat. Die Fallen nimmt er dem Brett weg und zeichnet sie selbst.
  const now = V();
  const figures = track(now).filter((f) => !shielded(now, f));
  const traps = now.traps;
  const targets: Target[] = [
    ...figures.map((f) => ({ key: `${f.seat}-${f.figure}`, seat: f.seat, at: pointOfField(now, f.field) })),
    ...traps.map((tr) => ({ key: `trap${tr.field}`, seat: tr.owner, at: pointOfField(now, tr.field), trap: tr })),
  ];
  commit((nv) => { nv.traps = []; });
  phase('spin', 1400, targets);
  await sleep(t, 1400);

  // Neu verteilen, solange alles im Trichter steckt. Danach spuckt der Sturm eins nach
  // dem anderen aus, jedes landet auf seinem neuen Feld (siehe tornadoLanded).
  const places = shuffle([...figures.map((f) => f.field), ...traps.map((tr) => tr.field)]);
  commit((nv) => { figures.forEach((f, i) => { const x = fig(nv, f); x.pos = x.to = posOf(f.seat, places[i]); }); });
  const after = V();
  phase('place', 2000, targets.map((g, i) => ({
    ...g,
    to: pointOfField(after, places[i]),
    trap: g.trap && { owner: g.trap.owner, field: places[i] },
  })));
  await sleep(t, 2100);
  // Falls ein Flug nicht fertig wurde (Tab im Hintergrund): alles auf seinen Platz
  useLab.setState({ hidden: [] });
  commit((nv) => { nv.traps = traps.map((tr, i) => ({ owner: tr.owner, field: places[figures.length + i] })); });
  phase('calm', 600);
  await sleep(t, 700);
}

// Eine Figur oder Falle ist aus dem Tornado auf ihrem neuen Feld gelandet
export function tornadoLanded(target: Target) {
  if (lab().live) {
    useLab.setState((s) => target.trap
      ? { hiddenTraps: s.hiddenTraps.filter((f) => f !== target.trap!.field) }
      : { hidden: s.hidden.filter((h) => h !== target.key) });
  } else if (target.trap) {
    const trap = target.trap;
    commit((v) => { if (!v.traps.some((tr) => tr.field === trap.field)) v.traps.push(trap); });
  } else {
    useLab.setState((s) => ({ hidden: s.hidden.filter((h) => h !== target.key) }));
  }
  if (target.to) setFx((fx) => ({ poofs: [...fx.poofs, { id: id(), at: target.to!, color: '#cfeee9' }] }));
}

// Wo die Truhe hin soll: ein Feld, das alle ungefähr gleich gut erreichen. Es zählt nur
// die beste Figur jedes Spielers auf der Bahn, Haus und Startfelder zählen nicht.
export function chestScores(v: GameView) {
  const players = [0, 1, 2, 3].filter((s) => v.seats[s].figures.some((f) => onTrack(f.pos)));
  const scores: Record<number, number> = {};
  for (let field = 0; field < LAP; field++) {
    // nicht auf Stationen, sonst ginge die Truhe beim nächsten Zug kaputt
    if (STARTS.includes(field) || STATIONS.includes(field) || v.traps.some((tr) => tr.field === field) || standing(v, field)) continue;
    const chances = players.map((s) => Math.max(0, ...v.seats[s].figures.map((f) => {
      if (!onTrack(f.pos)) return 0;
      const d = posOf(s, field) - f.pos;
      return d >= 1 && d <= 6 ? 1 : d >= 7 && d <= 12 ? 0.4 : d >= 13 && d <= 18 ? 0.15 : 0;
    })));
    if (!chances.length || Math.max(...chances) === 0) continue;
    const mean = chances.reduce((a, b) => a + b, 0) / chances.length;
    scores[field] = mean - 1.5 * (Math.max(...chances) - Math.min(...chances));
  }
  return scores;
}

// Die Truhe bleibt liegen, bis jemand sie öffnet. Eine neue ersetzt die alte.
async function chest(t: Token) {
  const old = lab().fx.chest;
  if (old) setFx((fx) => ({ chest: undefined, poofs: [...fx.poofs, { id: id(), at: pointOfField(V(), old.field), color: '#d99a2b' }] }));
  const scores = chestScores(V());
  const best = Object.entries(scores).sort((a, b) => b[1] - a[1]).slice(0, 3);
  if (!best.length) { note('No field for the chest'); return; }
  const field = Number(pickOne(best)[0]);
  banner(t, 'chest', TIMES.chestPlace);
  setFx(() => ({ chest: { field, scores, ...until(TIMES.chestPlace) } }));
  await sleep(t, TIMES.chestPlace);
}

// Krone: Der insgesamt Letzte bekommt sie, auf seine vorderste Figur auf der Bahn
function lastPlayer(v: GameView) {
  const rank = (s: number) => {
    const fs = v.seats[s].figures;
    return fs.filter((f) => f.pos >= LAP).length * 1000 + fs.reduce((a, f) => a + Math.max(f.pos, 0), 0);
  };
  return [0, 1, 2, 3].sort((a, b) => rank(a) - rank(b))[0];
}

async function crown(t: Token) {
  const v = V();
  const seat = lastPlayer(v);
  const front = v.seats[seat].figures.map((f, i) => ({ f, i })).filter(({ f }) => onTrack(f.pos)).sort((a, b) => b.f.pos - a.f.pos)[0];
  if (!front) {
    note(`${NAMES[seat]} is last with no figure out and gets the bonus card for free`);
    award(seat, pickOne(BONUSES), { x: 550, y: 550 });
    return;
  }
  banner(t, 'crown', TIMES.crown);
  setFx(() => ({ crown: { seat, figure: front.i, hop: 0, ...until(TIMES.crown) } }));
  t.cleanups.push(() => setFx(() => ({ crown: undefined })));
  await sleep(t, TIMES.crown);
  const c = lab().fx.crown;
  if (c) {
    note(`${NAMES[c.seat]} held the crown to the end`);
    award(c.seat, pickOne(BONUSES), pointOfGoal(V(), c));
    setFx(() => ({ crown: undefined }));
    await sleep(t, 400);
  }
}

async function quickdraw(t: Token) {
  banner(t, 'quickdraw', TIMES.quickdraw);
  setFx(() => ({ quickdraw: true }));
  t.cleanups.push(() => setFx(() => ({ quickdraw: false })));
  await sleep(t, TIMES.quickdraw);
}

async function potato(t: Token) {
  const v = V();
  const options = track(v).filter((f) => !shielded(v, f));
  if (!options.length) { note('Nobody to give the potato to'); return; }
  const carrier = pickOne(options);
  banner(t, 'potato', TIMES.potato);
  setFx(() => ({ potato: { seat: carrier.seat, figure: carrier.figure, hop: 0, ...until(TIMES.potato) } }));
  t.cleanups.push(() => setFx(() => ({ potato: undefined })));
  await sleep(t, TIMES.potato);
  const p = lab().fx.potato;
  if (!p) return;
  const nv = V();
  const at = fieldOf(nv, p.seat, fig(nv, p).pos);
  setFx(() => ({ potato: undefined }));
  explode(at, 2, false);
  await sleep(t, 1200);
}

// Explosion: alle Figuren bis dist Felder davor und dahinter, Schilde halten
function explode(field: number, dist: number, traps: boolean) {
  const v = V();
  const near = (f: number) => Math.min((f - field + LAP) % LAP, (field - f + LAP) % LAP) <= dist;
  setFx((fx) => ({ booms: [...fx.booms, { id: id(), at: pointOfField(v, field), size: dist, color: '#ff8a3d' }] }));
  shake();
  if (traps) commit((nv) => { nv.traps = nv.traps.filter((tr) => !near(tr.field)); });
  sendHome(track(v).filter((f) => near(f.field) && !shielded(v, f)));
}

// ---------- Knöpfe zum Ausprobieren während eines Events ----------

export function demoGrabChest() {
  const c = lab().fx.chest;
  if (!c || c.opened) return note('No chest on the board');
  const v = V();
  const reach = track(v).map((f) => ({ ...f, d: posOf(f.seat, c.field) - fig(v, f).pos }))
    .filter((f) => f.d >= 1 && f.d <= 20 && !fig(v, f).walkAt).sort((a, b) => a.d - b.d)[0];
  if (!reach) return note('Nobody is close enough to the chest');
  run('demo', (t) => walk(t, reach, reach.d));
}

export function demoStealCrown() {
  const c = lab().fx.crown;
  if (!c) return note('No crown on the board');
  const v = V();
  const field = fieldOf(v, c.seat, fig(v, c).pos);
  const hunter = track(v).filter((f) => f.seat !== c.seat && !fig(v, f).walkAt)
    .map((f) => ({ ...f, d: posOf(f.seat, field) - fig(v, f).pos })).filter((f) => f.d >= 1 && f.d <= 12).sort((a, b) => a.d - b.d)[0];
  if (!hunter) return note('Nobody is close enough behind the crown');
  run('demo', (t) => walk(t, hunter, hunter.d));
}

export function demoPassPotato() {
  const p = lab().fx.potato;
  if (!p) return note('No potato on the board');
  const v = V();
  const carrierField = fieldOf(v, p.seat, fig(v, p).pos);
  // Jemand dahinter zieht am Träger vorbei, sonst zieht der Träger an jemandem vorbei
  const behind = track(v).filter((f) => !same(f, p) && !fig(v, f).walkAt && !shielded(v, f))
    .map((f) => ({ ...f, d: posOf(f.seat, carrierField) - fig(v, f).pos })).filter((f) => f.d >= 1 && f.d <= 5).sort((a, b) => a.d - b.d)[0];
  if (behind) {
    let steps = behind.d + 1;
    while (standing(v, fieldOf(v, behind.seat, fig(v, behind).pos + steps))) steps++;
    return run('demo', (t) => walk(t, behind, steps));
  }
  const ahead = track(v).filter((f) => !same(f, p)).map((f) => ({ ...f, d: posOf(p.seat, f.field) - fig(v, p).pos }))
    .filter((f) => f.d >= 1 && f.d <= 5).sort((a, b) => a.d - b.d)[0];
  if (!ahead) return note('Nobody is close to the potato');
  let steps = ahead.d + 1;
  while (standing(v, fieldOf(v, p.seat, fig(v, p).pos + steps))) steps++;
  run('demo', (t) => walk(t, p, steps));
}

export function demoShield() {
  const v = V();
  const options = track(v).filter((f) => !shielded(v, f));
  if (!options.length) return;
  const s = pickOne(options);
  commit((nv) => { fig(nv, s).shieldUntil = serverNow() + ms(5000); });
  run(`shield-${id()}`, async (t) => {
    await sleep(t, 5000);
    commit((nv) => { fig(nv, s).shieldUntil = 0; });
  });
}

export function demoWalk() {
  const v = V();
  const options = track(v).filter((f) => !fig(v, f).walkAt);
  const who = pickOne(options);
  if (who) run(`walk-${id()}`, (t) => walk(t, who, 1 + Math.floor(Math.random() * 6)));
}

// ---------- Bonuskarten ----------

export const askFigure = (hint: string, options: Spot[]) => new Promise<Spot>((done) => useLab.setState({ pick: { type: 'figure', hint, options, done } }));
export const askField = (hint: string, fields: number[]) => new Promise<number>((done) => useLab.setState({ pick: { type: 'field', hint, fields, done } }));
export const askNumber = () => new Promise<number>((done) => useLab.setState({ pick: { type: 'number', done } }));
export const cancelPick = () => useLab.setState({ pick: null });

export function playBonus(bonusID: number) {
  const card = lab().bonus.find((b) => b.id === bonusID);
  if (!card) return;
  run(`bonus-${card.id}`, async (t) => {
    // Weg ist die Karte erst, wenn alles gewählt ist
    await BONUS[card.kind](t, () => useLab.setState((s) => ({ bonus: s.bonus.filter((b) => b.id !== bonusID) })));
  });
}

const slam = (kind: BonusKind) =>
  setFx(() => ({ slam: { id: id(), text: CHAOS[kind].shout, color: CHAOS[kind].color } }));

const BONUS: Record<BonusKind, (t: Token, spend: () => void) => Promise<void>> = {
  async goldenJoker(t, spend) {
    const v = V();
    const own = v.seats[YOU].figures.map((_, i) => ({ seat: YOU, figure: i })).filter((s) => onTrack(fig(v, s).pos) && !fig(v, s).walkAt);
    if (!own.length) return note('No figure of yours on the track');
    const n = await askNumber();
    const who = await askFigure(`Golden Joker ${n}: pick your figure`, own);
    spend();
    slam('goldenJoker');
    const gold = { ...who, id: id(), ...until(n * STEP + 600) };
    setFx((fx) => ({ golds: [...fx.golds, gold] }));
    await walk(t, who, Math.min(n, LAP + 3 - fig(V(), who).pos));
    setFx((fx) => ({ golds: fx.golds.filter((g) => g !== gold) }));
  },
  async superShield(t, spend) {
    const v = V();
    const options = track(v).map(({ seat, figure }) => ({ seat, figure }));
    const who = await askFigure('Super Shield: pick any figure, yours or not', options);
    spend();
    slam('superShield');
    commit((nv) => { nv.shieldMs = ms(TIMES.superShield); fig(nv, who).shieldUntil = serverNow() + ms(TIMES.superShield); });
    const gold = { ...who, id: id(), ...until(TIMES.superShield) };
    setFx((fx) => ({ golds: [...fx.golds, gold] }));
    await sleep(t, TIMES.superShield);
    commit((nv) => { fig(nv, who).shieldUntil = 0; nv.shieldMs = ms(5000); });
    setFx((fx) => ({ golds: fx.golds.filter((g) => g !== gold) }));
  },
  async miniBomb(t, spend) {
    const field = await askField('Mini Bomb: pick a field', Array.from({ length: LAP }, (_, f) => f));
    spend();
    const bomb = { id: id(), field, ...until(TIMES.miniBomb) };
    setFx((fx) => ({ bombs: [...fx.bombs, bomb] }));
    await sleep(t, TIMES.miniBomb);
    setFx((fx) => ({ bombs: fx.bombs.filter((b) => b !== bomb) }));
    explode(field, 2, true);
  },
  async swap(t, spend) {
    const v = V();
    const valid = v.seats[YOU].figures.map((_, i) => ({ seat: YOU, figure: i, target: targetOf(v, { seat: YOU, figure: i }) }))
      .filter((s) => s.target);
    if (!valid.length) return note('No figure of yours has an opponent ahead to swap with');
    const who = await askFigure('Swap: pick your figure', valid.map(({ seat, figure }) => ({ seat, figure })));
    // erst jetzt zählt es: in der Zwischenzeit kann der Gegner ein Schild bekommen haben
    const target = targetOf(V(), who);
    if (!target) return note('The opponent ahead is shielded or gone, no swap');
    spend();
    slam('swap');
    const a = fig(V(), who).pos;
    const b = fig(V(), target).pos;
    const nv0 = V();
    setFx((fx) => ({ swirls: [...fx.swirls, { id: id(), a: pointOfField(nv0, fieldOf(nv0, YOU, a)), b: pointOfField(nv0, fieldOf(nv0, target.seat, b)) }] }));
    await sleep(t, 350);
    commit((nv) => {
      const fieldA = fieldOf(nv, YOU, a);
      const fieldB = fieldOf(nv, target.seat, b);
      fig(nv, who).pos = fig(nv, who).to = posOf(YOU, fieldB);
      fig(nv, target).pos = fig(nv, target).to = posOf(target.seat, fieldA);
    });
    await sleep(t, 900);
  },
  async bigStop(t, spend) {
    spend();
    slam('bigStop');
    const v = V();
    const hit = track(v).filter((f) => f.seat !== YOU && !shielded(v, f));
    commit((nv) => {
      nv.stoppedMs = ms(TIMES.bigStop);
      hit.forEach((f) => { const x = fig(nv, f); if (x.walkAt) { x.to = x.pos; x.walkAt = 0; } x.stopUntil = serverNow() + ms(TIMES.bigStop); });
    });
    await sleep(t, TIMES.bigStop);
    commit((nv) => { hit.forEach((f) => { fig(nv, f).stopUntil = 0; }); nv.stoppedMs = ms(5000); });
  },
};

// Platztausch: die nächste Gegnerfigur vor der eigenen, ohne Schild und vor dem eigenen Ziel
function targetOf(v: GameView, who: Spot): Spot | null {
  const pos = fig(v, who).pos;
  if (!onTrack(pos) || fig(v, who).walkAt) return null;
  for (let p = pos + 1; p < LAP; p++) {
    const there = standing(v, fieldOf(v, who.seat, p));
    if (!there) continue;
    if (there.seat === who.seat) continue;
    return shielded(v, there) ? null : { seat: there.seat, figure: there.figure };
  }
  return null;
}
