import { create } from 'zustand';
import { useGame } from '@/game/gameStore';
import { bumpPile, find, isCalm, wiggleSeat, type Point, type Spot } from './motion';
import type { BarkCard, BarkCardKind, BarkPending, BarkView } from './types';

// Regie für den Spieltisch. Jeder neue Stand vom Server wird mit dem vorigen verglichen,
// und zwar bevor React ihn zeichnet: Die Karten liegen dann noch da, wo sie losfliegen.
// Start und Ziel werden genau einmal gemessen, gezeichnet wird in TableShow.tsx.

// Zeiten in ms
export const CAST = { pick: 100, fly: 560, settle: 130, stagger: 95 };
export const CAST_IN = CAST.pick + CAST.fly + CAST.settle; // so lange fliegt eine Karte zur Mitte
export const NOPE = { pick: 80, fly: 390, slam: 90, settle: 150 };
export const NOPE_HIT = NOPE.pick + NOPE.fly + NOPE.slam; // hier knallt sie auf den Stapel
export const LAND = 580; // von der Mitte auf den Ablagestapel
export const DEFUSE = { rub: 720, hit: 1300, leave: 2250, end: 2850 };
export const BOOM = { bang: 1050, leave: 2550, end: 3150 };
export const PAW_TIME = 640;
const DRAW_TIME = 680;
const GIFT_TIME = 760;
const REST = 420; // so lange liegt eine Karte mindestens in der Mitte

export const GAIN_COLOR = '#ffd166';

export type CastShow = {
  type: 'cast';
  id: string;
  own: boolean;
  still: boolean; // liegt schon da, z. B. nach einem Reconnect
  pending: BarkPending;
  victim: number; // auf wen die Karte zielt, -1: niemand
  victimAt: Point | null;
  from: Spot[]; // je Karte
  hub: Spot;
  nopes: { seat: number; own: boolean; still: boolean; from: Spot }[];
  readyAt: number; // vorher räumt die Mitte nicht auf
  leaving: boolean; // schon aufgelöst
  exit: { cancelled: boolean; pile: Spot } | null; // Abflug läuft
};
export type FlyShow = {
  type: 'fly';
  id: string;
  from: Spot;
  toSeat: number;
  hand?: number; // landet in der eigenen Hand auf dieser Karte
  kind?: BarkCardKind; // unbekannt: man sieht nur die Rückseite
  faceFrom: boolean;
  faceTo: boolean;
  ms: number;
  delay: number;
  tag?: string; // Übersetzungsschlüssel des Rufs bei der Ankunft
};
export type DefuseShow = { type: 'defuse'; id: string; seat: number; deck: Spot; from: Spot; hub: Spot; intoDeck: boolean };
export type BoomShow = { type: 'boom'; id: string; seat: number; deck: Spot; hub: Spot; still: boolean };
export type InsertShow = { type: 'insert'; id: string; from: Spot; deck: Spot };
export type ShuffleShow = { type: 'shuffle'; id: string; deck: Spot };
export type PawShow = { type: 'paw'; id: string; from: Point; to: Point; seat: number };
export type TagShow = { type: 'tag'; id: string; at: Point; key?: string; card?: BarkCardKind; color: string; big?: boolean };
export type SplashShow = { type: 'splash'; id: string; key: string; tone: 'turn' | 'favor' };
export type RingShow = { type: 'ring'; id: string; at: Point; color: string };
export type Show = CastShow | FlyShow | DefuseShow | BoomShow | InsertShow | ShuffleShow | PawShow | TagShow | SplashShow | RingShow;

type TableState = {
  shows: Show[];
  discard: BarkCard[]; // die sichtbaren obersten Karten der Ablage, zuletzt gelandete am Ende
  hidden: number[]; // Karten der eigenen Hand, die noch in der Luft sind
  fuse: number; // Platz, dessen Boom Pup gleich hochgeht, -1: keiner
};

export const useTable = create<TableState>(() => ({ shows: [], discard: [], hidden: [], fuse: -1 }));

let counter = 0;
const nextID = () => `s${++counter}`;
const timers = new Set<ReturnType<typeof setTimeout>>();
let busyUntil = 0; // bis dahin gehört die Mitte einem Boom Pup

function later(ms: number, run: () => void) {
  if (ms <= 0) return run();
  const timer = setTimeout(() => { timers.delete(timer); run(); }, ms);
  timers.add(timer);
}

const add = (show: Show) => useTable.setState((s) => ({ shows: [...s.shows, show] }));
const patch = (id: string, change: (show: CastShow) => CastShow) =>
  useTable.setState((s) => ({ shows: s.shows.map((x) => (x.id === id && x.type === 'cast' ? change(x) : x)) }));

export const addRing = (at: Point, color: string) => add({ type: 'ring', id: nextID(), at, color });
export const addTag = (tag: Omit<TagShow, 'type' | 'id'>) => add({ type: 'tag', id: nextID(), ...tag });
export const addSplash = (key: string, tone: 'turn' | 'favor') =>
  useTable.setState((s) => ({
    shows: [...s.shows.filter((x) => x.type !== 'splash'), { type: 'splash', id: nextID(), key, tone }],
  }));

const PILE_DEPTH = 5;
// Leicht unordentlich, aber für jede Karte immer gleich: Flug und Stapel stimmen überein
export const pileTilt = (id: number) => ((Math.abs(id) * 37) % 15) - 7;

export function landOnPile(card: BarkCard) {
  useTable.setState((s) => (s.discard.some((c) => c.id === card.id) ? s : { discard: [...s.discard, card].slice(-PILE_DEPTH) }));
  bumpPile('[data-discard-pile]', 5);
}

export function reveal(card: number) {
  useTable.setState((s) => ({ hidden: s.hidden.filter((id) => id !== card) }));
}

// Der Ablagestapel zeigt eine Karte erst, wenn sie gelandet ist. Fliegt gerade keine
// dorthin, gilt einfach der Stand vom Server
function settleDiscard(view: BarkView | null) {
  const top = view?.discardTop;
  const { shows, discard } = useTable.getState();
  if (!top || discard.at(-1)?.id === top.id) return;
  if (shows.some((s) => s.type === 'cast' || s.type === 'defuse' || s.type === 'boom')) return;
  useTable.setState({ discard: [...discard.filter((c) => c.id !== top.id), top].slice(-PILE_DEPTH) });
}

export function endShow(id: string) {
  useTable.setState((s) => ({ shows: s.shows.filter((x) => x.id !== id) }));
  settleDiscard(useGame.getState().bark);
}

// ---------- Orte ----------

const BADGE = 46; // Platz für die Namen über und für Text und Knöpfe unter der Karte
const ACTIONS = 104;

function hubSpot(count: number): Spot {
  const box = document.querySelector('[data-hub]')?.getBoundingClientRect();
  const area = box?.height ? box : new DOMRect(0, innerHeight * 0.2, innerWidth, innerHeight * 0.5);
  const widest = (innerWidth * 0.92) / (8 + (count - 1) * 2.6);
  const height = Math.min(Math.max(area.height - BADGE - ACTIONS, Math.min(200, innerHeight * 0.3)), 372, widest * 9.8);
  const spare = (area.height - BADGE - ACTIONS - height) / 2;
  return { x: area.left + area.width / 2, y: area.top + spare + BADGE + height / 2, size: height / 9.8 };
}

const deckSpot = (): Spot => find('[data-draw-pile]') ?? { x: innerWidth / 2, y: innerHeight / 2, size: 15 };
const pileSpot = (): Spot => find('[data-discard-pile]') ?? deckSpot();

// Karten starten und enden bei einem Mitspieler klein auf seinem Platz
const SEAT_CARD = 8;
export const seatSpot = (seat: number): Spot => {
  const at = find(`[data-seat="${seat}"] [data-avatar]`) ?? find(`[data-seat="${seat}"]`);
  return at ? { ...at, size: SEAT_CARD } : { x: innerWidth / 2, y: innerHeight, size: SEAT_CARD };
};
// Eine eigene Karte startet genau dort, wo man sie sieht: am Mauszeiger oder in der Hand
const cardSpot = (card: number, seat: number): Spot =>
  find(`[data-ghost-card="${card}"]`) ?? find(`[data-hand-card="${card}"]`) ?? seatSpot(seat);

const nextAlive = (view: BarkView, from: number) => {
  for (let step = 1; step < view.seats.length; step++) {
    const seat = (from + step) % view.seats.length;
    if (view.seats[seat].alive) return seat;
  }
  return -1;
};

// ---------- Regie ----------

function castOf(view: BarkView, pending: BarkPending, still: boolean): CastShow {
  const victim = pending.target >= 0 ? pending.target : pending.action === 'attack' ? nextAlive(view, pending.actor) : -1;
  return {
    type: 'cast', id: still ? `still${pending.cards[0].id}` : nextID(), own: pending.actor === view.you, still, pending, victim,
    victimAt: victim >= 0 ? find(`[data-seat="${victim}"]`) : null,
    from: pending.cards.map((c) => cardSpot(c.id, pending.actor)),
    hub: hubSpot(pending.cards.length),
    nopes: Array.from({ length: pending.nopes }, (_, i) => nopeOf(view, pending, i, null, true)),
    readyAt: performance.now() + (still ? 0 : CAST_IN + (pending.cards.length - 1) * CAST.stagger + REST),
    leaving: false, exit: null,
  };
}

function nopeOf(view: BarkView, pending: BarkPending, index: number, card: BarkCard | null, still = false) {
  const seat = pending.nopeActors?.[index] ?? pending.lastActor;
  return { seat, own: seat === view.you, still, from: card ? cardSpot(card.id, seat) : seatSpot(seat) };
}

// Alles sofort auf den Stand vom Server: beim Betreten, nach einem Reconnect, wenn der
// Tab im Hintergrund war und bei reduzierter Bewegung
function resync(view: BarkView | null) {
  timers.forEach(clearTimeout);
  timers.clear();
  busyUntil = 0;
  const shows: Show[] = [];
  if (view?.pending) shows.push(castOf(view, view.pending, true));
  if (view?.phase === 'boom') shows.push({ type: 'boom', id: `still-boom${view.boomSeat}`, seat: view.boomSeat, deck: deckSpot(), hub: hubSpot(1), still: true });
  if (view?.phase === 'turn' && view.turn === view.you && (view.feed?.length ?? 0) === 0 && !isCalm()) {
    shows.push({ type: 'splash', id: nextID(), key: 'bark.yourTurnPop', tone: 'turn' });
  }
  const top = view?.discardTop;
  const onTable = view?.pending?.cards.some((c) => c.id === top?.id) || !!view?.pending?.nopes;
  useTable.setState({ shows, hidden: [], fuse: -1, discard: top && !onTable ? [top] : [] });
}

// Eine neue Karte braucht die Mitte: Was dort noch vom Boom Pup liegt, ist vorbei
function clearHub() {
  if (performance.now() >= busyUntil) return;
  busyUntil = 0;
  useTable.setState((s) => ({ shows: s.shows.filter((x) => x.type !== 'defuse' && x.type !== 'boom'), fuse: -1 }));
}

function step(view: BarkView, before: BarkView) {
  const now = performance.now();
  const last = before.feed.at(-1)?.id ?? 0;
  const fresh = view.feed.filter((e) => e.id > last);
  const hand = view.hand ?? [];
  const oldHand = before.hand ?? [];
  const gone = oldHand.filter((c) => !hand.some((h) => h.id === c.id));
  const gained = hand.filter((c) => !oldHand.some((h) => h.id === c.id));
  const { pending } = view;

  if (view.phase !== 'boom') useTable.setState((s) => ({ shows: s.shows.filter((x) => x.type !== 'boom' || !x.still) }));

  // Ausgespielte Karten, die noch in der Mitte liegen
  let wait = Math.max(0, busyUntil - now); // so lange ist die Mitte noch belegt
  let active: CastShow | undefined;
  for (const show of useTable.getState().shows) {
    if (show.type !== 'cast' || show.leaving) continue;
    if (pending?.cards[0]?.id === show.pending.cards[0].id) { active = show; continue; }
    const rest = Math.max(0, show.readyAt - now);
    wait = Math.max(wait, rest);
    patch(show.id, (s) => ({ ...s, leaving: true }));
    later(rest, () => patch(show.id, (s) => ({ ...s, exit: { cancelled: s.nopes.length % 2 === 1, pile: pileSpot() } })));
  }
  if (pending && !active) {
    clearHub();
    add(castOf(view, pending, false));
  } else if (pending && active) {
    const more = Array.from({ length: Math.max(0, pending.nopes - active.nopes.length) }, (_, i) =>
      nopeOf(view, pending, active.nopes.length + i, gone.find((c) => c.kind === 'nope') ?? null));
    patch(active.id, (s) => ({
      ...s, pending, nopes: [...s.nopes, ...more],
      readyAt: more.length ? Math.max(s.readyAt, now + NOPE_HIT + NOPE.settle + REST) : s.readyAt,
    }));
  }

  // Karten, die den Besitzer wechseln
  const hide = (card?: BarkCard) => card && useTable.setState((s) => ({ hidden: [...s.hidden, card.id] }));
  for (const e of fresh) {
    const target = e.target ?? -1;
    switch (e.type) {
      case 'draw': {
        const card = e.actor === view.you ? gained[0] : undefined;
        hide(card);
        add({ type: 'fly', id: nextID(), from: deckSpot(), toSeat: e.actor, hand: card?.id, kind: card?.kind, faceFrom: false, faceTo: !!card, ms: DRAW_TIME, delay: 0 });
        bumpPile('[data-draw-pile]', -5);
        break;
      }
      case 'steal':
      case 'demandHit':
      case 'favor': {
        const mine = e.actor === view.you ? gained[0] : target === view.you ? gone[0] : undefined;
        const known = mine?.kind ?? e.wanted; // eine geforderte Karte kennen alle
        hide(e.actor === view.you ? mine : undefined);
        add({
          type: 'fly', id: nextID(), kind: known, toSeat: e.actor, hand: e.actor === view.you ? mine?.id : undefined,
          from: mine && target === view.you ? cardSpot(mine.id, target) : seatSpot(target),
          faceFrom: target === view.you || e.type === 'demandHit', faceTo: e.actor === view.you || e.type === 'demandHit',
          ms: GIFT_TIME, delay: wait + (e.type === 'favor' ? 0 : 320), tag: e.type === 'favor' ? undefined : 'bark.fx.steal',
        });
        break;
      }
      case 'salvage': {
        const mine = e.actor === view.you ? gained[0] : undefined;
        hide(mine);
        add({
          type: 'fly', id: nextID(), kind: mine?.kind ?? e.wanted, toSeat: e.actor, hand: mine?.id,
          from: pileSpot(), faceFrom: true, faceTo: true,
          ms: GIFT_TIME, delay: wait + 320, tag: 'bark.fx.salvage',
        });
        break;
      }
      case 'demandMiss':
        later(wait + 250, () => {
          wiggleSeat(target);
          addTag({ at: tagSpot(target), card: e.wanted, color: '#8b98ad' });
        });
        break;
      case 'shuffle':
        later(wait + LAND - 120, addShuffle);
        break;
      case 'defuse': {
        const rub = e.actor === view.you ? gone.find((c) => c.kind === 'defuse') : undefined;
        const intoDeck = fresh.some((x) => x.type === 'insertShuffle');
        add({
          type: 'defuse', id: nextID(), seat: e.actor, deck: deckSpot(), hub: hubSpot(2), intoDeck,
          from: rub ? cardSpot(rub.id, e.actor) : seatSpot(e.actor),
        });
        busyUntil = now + DEFUSE.end;
        wait = Math.max(wait, DEFUSE.end);
        break;
      }
      case 'insert': {
        const from = find('[data-insert-card]');
        later(wait, () => add({ type: 'insert', id: nextID(), from: from ?? seatSpot(e.actor), deck: deckSpot() }));
        wait += 500;
        break;
      }
      case 'insertShuffle':
        later(wait, addShuffle);
        break;
      case 'boom':
        add({ type: 'boom', id: nextID(), seat: e.actor, deck: deckSpot(), hub: hubSpot(1), still: false });
        busyUntil = now + BOOM.end;
        useTable.setState({ fuse: e.actor });
        later(BOOM.bang, () => useTable.setState({ fuse: -1 }));
        break;
    }
  }

  // Der Zug wandert sichtbar weiter
  if (view.turn !== before.turn && view.phase !== 'done') {
    later(wait + (fresh.some((e) => e.type === 'draw') ? 420 : 200), () => { // erst kommt die gezogene Karte an
      const from = find(`[data-seat="${before.turn}"]`);
      const to = find(`[data-seat="${view.turn}"]`);
      if (from && to) add({ type: 'paw', id: nextID(), from, to, seat: view.turn });
    });
  }
  // Hundeblick: Du musst sofort eine Karte abgeben
  if (before.phase !== 'favor' && view.phase === 'favor' && view.favorFrom === view.you) {
    later(wait + 180, () => addSplash('bark.favorPop', 'favor'));
  }
  settleDiscard(view);
}

// Rufe stehen neben dem Platz zur Tischmitte hin, über der eigenen Hand
export function tagSpot(seat: number): Point {
  const box = document.querySelector(`[data-seat="${seat}"]`)?.getBoundingClientRect();
  if (!box) return { x: innerWidth / 2, y: innerHeight / 2 };
  const x = Math.min(innerWidth - 90, Math.max(90, box.left + box.width / 2));
  return { x, y: box.top > innerHeight / 2 ? box.top - 6 : box.bottom + 26 };
}

function addShuffle() {
  add({ type: 'shuffle', id: nextID(), deck: deckSpot() });
}

export function runTable() {
  resync(useGame.getState().bark);
  const unsubscribe = useGame.subscribe((state, previous) => {
    const view = state.bark;
    if (!view || view === previous.bark) return;
    // Mitspieler kommen nur mit dem ganzen Stand, also bei neuem Spiel oder Reconnect
    const jump = !previous.bark || state.players !== previous.players || view.phase === 'done';
    if (jump || document.hidden || isCalm()) resync(view);
    else step(view, previous.bark!);
  });
  const onVisible = () => resync(useGame.getState().bark);
  document.addEventListener('visibilitychange', onVisible);
  return () => {
    unsubscribe();
    document.removeEventListener('visibilitychange', onVisible);
    timers.forEach(clearTimeout);
    timers.clear();
    useTable.setState({ shows: [], hidden: [], discard: [], fuse: -1 });
  };
}

