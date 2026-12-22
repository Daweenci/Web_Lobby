import { useEffect, useRef } from 'react';
import { gameDate, gameNow, serverNow, useGame } from '@/game/gameStore';
import { BOARD, fieldOf, ringIndex } from '@/game/geometry';
import type { BonusKind, ChaosView, GameView, LoggedEvent, Move } from '@/game/types';
import { t } from '@/i18n';
import { CHAOS, chaosInfo, TIMES } from './chaos';
import { announceArrival, askField, askFigure, askNumber, boardToScreen, NO_FX, pointOfField, useChaos, type Fx, type Target, type Tornado } from './store';

// Im echten Spiel bestimmt der Server alles. Hier wird sein Stand in den Store der
// Testseite übersetzt, damit dieselben Effekte laufen. Zeiten kommen in Server-Zeit
// und werden auf die eigene Uhr umgerechnet.

const LAP = 40;
const CENTER = { x: BOARD / 2, y: BOARD / 2 };
const local = (t: number) => (t ? t + (Date.now() - serverNow()) : 0);

let lastEvent = 0; // zuletzt verarbeitetes Ereignis
let shownID = 0; // diese Karte wurde schon gezeigt
let tornadoKey = ''; // Phase des Sturms, die schon übernommen ist
let nextID = 1_000_000;
const id = () => nextID++;
const dropMs = new Map<number, number>(); // Fallzeit je Falle, beim ersten Sehen festgelegt

export function useChaosLive() {
  useEffect(() => {
    lastEvent = useGame.getState().events.at(-1)?.id ?? 0; // Altes nicht noch einmal zeigen
    shownID = 0;
    tornadoKey = '';
    useChaos.setState({ live: true, fx: NO_FX, hidden: [], hiddenTraps: [], show: null, active: null, stack: 'none', gap: null, flying: [], bonus: [], pick: null, note: null });
    let arrivalTimer = 0;
    const sync = () => {
      const { view, events } = useGame.getState();
      if (!view) return;
      const fresh = events.filter((e) => e.id > lastEvent);
      if (fresh.length) lastEvent = fresh[fresh.length - 1].id;
      fresh.forEach((e) => onEvent(view, e));
      syncView(view);
      // Die Ansage endet von selbst, auch wenn der Server gerade nichts schickt
      clearTimeout(arrivalTimer);
      if (useChaos.getState().stack === 'arriving' && view.chaos) {
        arrivalTimer = window.setTimeout(sync, Math.max(50, local(view.chaos.arriveAt) + TIMES.arrival - Date.now()));
      }
    };
    sync();
    const stop = useGame.subscribe((s, before) => { if (s.view !== before.view) sync(); });
    // Effekte, die nur kurz stehen, räumen sich selbst weg
    const prune = setInterval(() => {
      const now = Date.now();
      const old = (x: { id: number }) => (born.get(x.id) ?? now) > now - 3500;
      const fx = useChaos.getState().fx;
      if (fx.booms.length || fx.poofs.length || fx.swirls.length) {
        useChaos.setState((s) => ({ fx: { ...s.fx, booms: s.fx.booms.filter(old), poofs: s.fx.poofs.filter(old), swirls: s.fx.swirls.filter(old) } }));
      }
    }, 1000);
    return () => {
      stop();
      clearInterval(prune);
      clearTimeout(arrivalTimer);
      useChaos.setState({ live: false, fx: NO_FX, hidden: [], hiddenTraps: [], show: null, active: null, stack: 'none', gap: null, flying: [], bonus: [], pick: null });
    };
  }, []);
}

// So lange bleibt die Info der Schatztruhe oben stehen, nachdem sie liegt
const CHEST_INFO = 5000;

const born = new Map<number, number>();
const stamp = <T extends { id: number }>(x: T) => { born.set(x.id, Date.now()); return x; };
const setFx = (change: (fx: Fx) => Partial<Fx>) => useChaos.setState((s) => ({ fx: { ...s.fx, ...change(s.fx) } }));
const note = (text: string) => useChaos.setState({ note: { id: id(), text } });
const shake = () => useChaos.setState((s) => ({ shake: s.shake + 1 }));
const nameOf = (seat: number) => (seat === useGame.getState().view?.you ? t('common.you') : useGame.getState().players[seat]?.name ?? t('common.someone'));

// Die Hälfte des Nukes zählt der Server fest fürs Brett, gezeigt wird es gedreht wie das Brett
const screenHalf = (view: GameView, half: number) => (half + ringIndex(view, 0) / 10) % 4;

function syncView(view: GameView) {
  const c = view.chaos;
  const lab = useChaos.getState();
  const now = gameDate(); // steht, solange das Spiel steht
  if (!c) {
    if (lab.stack !== 'none' || lab.fx.bombs.length || lab.fx.golds.length) {
      useChaos.setState({ stack: 'none', active: null, gap: null, fx: { ...lab.fx, bombs: [], golds: [] } });
    }
    useChaos.setState({ bonus: view.bonus ?? [] });
    return;
  }
  const arriving = c.stage === 'arriving' && now < local(c.arriveAt) + TIMES.arrival;
  const stack = !c.stage ? 'none' : arriving ? 'arriving' : 'ready';

  // Die gezogene Karte wird genau einmal gezeigt, solange sie frisch ist
  let show = lab.show;
  if (c.shown && c.showAt !== shownID && Date.now() < local(c.showAt) + TIMES.reveal) {
    shownID = c.showAt;
    show = { id: c.showAt, kind: c.shown };
  }
  // Die Truhe ist nach dem Vergraben schon fertig, ihre Info bleibt trotzdem noch stehen
  const linger = c.active === 'chest' ? CHEST_INFO : 0;
  let active = c.active ? sameTimed(lab.active, { kind: c.active, until: local(c.until) + linger, total: c.total + linger }) : null;
  if (!active && !c.shown && lab.active?.kind === 'chest' && lab.active.until > now) active = lab.active;
  const gap = !c.active && !c.shown && c.nextAt && local(c.nextAt) > now && c.gapFrom
    ? sameTimed(lab.gap, { until: local(c.nextAt), total: c.nextAt - c.gapFrom })
    : null;

  useChaos.setState({
    stack, show, active, gap,
    pile: Array.from({ length: c.pile }, () => 'nuke' as const), // nur die Anzahl zählt
    bonus: view.bonus ?? [],
    fx: { ...lab.fx, ...fxOf(view, c, lab.fx) },
  });
  syncTornado(view, c);
}

// Gleiche Zeiten behalten dasselbe Objekt, sonst fangen Animationen neu an
function sameTimed<T extends { until: number; total: number }>(old: T | null, next: T): T {
  return old && Math.abs(old.until - next.until) < 30 && old.total === next.total && JSON.stringify({ ...old, until: 0 }) === JSON.stringify({ ...next, until: 0 }) ? old : next;
}

function fxOf(view: GameView, c: ChaosView, fx: Fx): Partial<Fx> {
  const t = c.train;
  return {
    nuke: c.nuke ? sameTimed(fx.nuke ?? null, { half: screenHalf(view, c.nuke.half), until: local(c.nuke.until), total: c.nuke.total, ...(c.nuke.boom ? { boom: true } : {}) }) : undefined,
    fog: c.fog ? (fx.fog && !!fx.fog.leaving === (c.fog === 'fading') ? fx.fog : { leaving: c.fog === 'fading' }) : undefined,
    train: t ? {
      stations: fx.train && fx.train.stations.join() === t.stations.join() ? fx.train.stations : t.stations,
      leg: t.leg, state: t.state, since: local(t.since), ms: t.ms,
      riders: t.riders.map((r) => ({ ...r, exit: 0 })), used: t.used,
    } : undefined,
    drops: c.drops.map((d) => {
      if (!dropMs.has(d.id)) dropMs.set(d.id, Math.max(300, local(d.at) - gameDate()));
      return fx.drops.find((x) => x.id === d.id) ?? { id: d.id, field: d.field, owner: -1, ms: dropMs.get(d.id)! };
    }),
    chest: c.chest ? sameTimed(fx.chest ?? null, { field: c.chest.field, until: local(c.chest.until), total: c.chest.total, scores: {}, ...(c.chest.opened ? { opened: true } : {}) }) : undefined,
    crown: c.crown ? sameTimed(fx.crown ?? null, { seat: c.crown.seat, figure: c.crown.figure, hop: c.crown.hop, until: local(c.crown.until), total: c.crown.total }) : undefined,
    potato: c.potato ? sameTimed(fx.potato ?? null, { seat: c.potato.seat, figure: c.potato.figure, hop: c.potato.hop, until: local(c.potato.until), total: c.potato.total }) : undefined,
    quickdraw: c.quickdraw,
    bombs: c.bombs.map((b) => fx.bombs.find((x) => x.id === b.id) ?? { id: b.id, field: b.field, until: local(b.until), total: b.total }),
    golds: c.golds.map((g) => fx.golds.find((x) => x.id === g.id) ?? { id: g.id, seat: g.seat, figure: g.figure, until: local(g.until), total: g.total }),
  };
}

// Der Sturm: jede Phase ist ein eigenes Objekt, damit seine Animation einmal läuft.
// Beim Ausspucken stehen die Figuren schon auf den neuen Feldern, bleiben aber
// unsichtbar, bis ihr Flug landet (tornadoLanded).
function syncTornado(view: GameView, c: ChaosView) {
  const t = c.tornado;
  if (!t) {
    if (tornadoKey) {
      tornadoKey = '';
      useChaos.setState((s) => ({ fx: { ...s.fx, tornado: undefined }, hidden: [], hiddenTraps: [] }));
    }
    return;
  }
  const key = `${t.phase}-${t.since}`;
  if (key === tornadoKey) return;
  tornadoKey = key;
  const targets: Target[] = t.targets.map((x) => ({
    key: x.figure >= 0 ? `${x.seat}-${x.figure}` : `trap${x.from}`,
    seat: x.seat,
    at: pointOfField(view, x.from),
    to: pointOfField(view, x.to),
    trap: x.figure < 0 ? { field: x.to, owner: x.seat } : undefined,
  }));
  const tornado: Tornado = { phase: t.phase, since: local(t.since), ms: t.ms, targets, sucked: [] };
  const traps = t.targets.filter((x) => x.figure < 0);
  const pieces = targets.filter((x) => !x.trap).map((x) => x.key);
  useChaos.setState((s) => ({
    fx: { ...s.fx, tornado },
    // Im Trichter: Fallen an ihrem alten Platz weg, beim Ausspucken an ihrem neuen
    hiddenTraps: t.phase === 'spin' ? traps.map((x) => x.from) : t.phase === 'place' ? traps.map((x) => x.to) : [],
    hidden: t.phase === 'place' ? pieces : t.phase === 'spin' ? s.hidden : [],
  }));
}

// Klassen für den Kasten um das Brett
export function useChaosBoard() {
  useChaosLive();
  const fogged = useChaos((s) => !!s.fx.fog && !s.fx.fog.leaving);
  const you = useGame((s) => s.view?.you ?? -1);
  const shake = useChaos((s) => s.shake);
  const inPlay = useChaos((s) => s.stack !== 'none');
  const board = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (shake) board.current?.animate(
      [{ translate: '0 0' }, { translate: '-10px 6px' }, { translate: '9px -7px' }, { translate: '-6px -4px' }, { translate: '4px 5px' }, { translate: '0 0' }],
      { duration: 420, easing: 'ease-out' },
    );
  }, [shake]);
  return { board, inPlay, className: fogged && you >= 0 ? 'chaos-board chaos-fogged' : 'chaos-board' };
}

export const useQuickdraw = () => useChaos((s) => s.fx.quickdraw);

// ---------- Ereignisse ----------

function onEvent(view: GameView, e: LoggedEvent) {
  const at = (field: number) => (field >= 0 && field < LAP ? pointOfField(view, field) : CENTER);
  switch (e.type) {
    case 'chaosArrive':
      announceArrival();
      return;
    case 'chaosFizzle':
      if (e.card && e.card in CHAOS) note(t('chaos.fizzle', { name: chaosInfo(e.card as keyof typeof CHAOS).name }));
      return;
    case 'boom':
      setFx((fx) => ({ booms: [...fx.booms, stamp({ id: id(), at: at(e.to), size: e.value ?? 2, color: '#ff8a3d' })] }));
      shake();
      return;
    case 'blown':
      shake();
      return;
    case 'poof':
      setFx((fx) => ({ poofs: [...fx.poofs, stamp({ id: id(), at: at(e.to), color: e.card === 'train' ? '#ffc933' : e.card === 'chest' ? '#d99a2b' : '#b9a58a' })] }));
      return;
    case 'boarded':
      note(e.seat === view.you ? t('chaos.boardedYou') : t('chaos.boarded', { name: nameOf(e.seat) }));
      return;
    case 'crownStolen':
      note(e.seat === view.you ? t('chaos.crownStolenYou') : t('chaos.crownStolen', { name: nameOf(e.seat) }));
      return;
    case 'crownLost':
      note(t('chaos.crownLost'));
      return;
    case 'potatoPassed':
      note(e.victim === view.you ? t('chaos.potatoPassedYou') : t('chaos.potatoPassed', { name: nameOf(e.victim) }));
      return;
    case 'potatoLost':
      note(e.seat === view.you ? t('chaos.potatoLostYou') : t('chaos.potatoLost', { name: nameOf(e.seat) }));
      return;
    case 'swapped':
      setFx((fx) => ({ swirls: [...fx.swirls, stamp({ id: id(), a: at(e.from), b: at(e.to) })] }));
      return;
    case 'bonus': {
      // Was es ist, weiß nur der Empfänger. Die anderen sehen die Rückseite fliegen
      const kind = (e.card || 'goldenJoker') as BonusKind;
      const fly = { id: id(), kind, from: boardToScreen(at(e.to)), seat: e.seat };
      useChaos.setState((s) => ({ flying: [...s.flying, fly] }));
      if (e.seat !== view.you) note(t('chaos.gotBonus', { name: nameOf(e.seat) }));
      setTimeout(() => useChaos.setState((s) => ({ flying: s.flying.filter((f) => f !== fly) })), 950);
      return;
    }
    case 'played':
      if (e.card && e.card in CHAOS) {
        const info = chaosInfo(e.card as keyof typeof CHAOS);
        setFx(() => ({ slam: { id: id(), text: info.shout, color: info.color } }));
        if (e.seat !== view.you) note(t('chaos.playedBonus', { name: nameOf(e.seat), card: info.name }));
      }
      return;
  }
}

// ---------- Bonuskarten spielen ----------

type Spot = { seat: number; figure: number };
const fig = (v: GameView, s: Spot) => v.seats[s.seat].figures[s.figure];
const onTrack = (pos: number) => pos >= 0 && pos < LAP;

function track(v: GameView) {
  return v.seats.flatMap((seat, s) => seat.figures.flatMap((f, i) =>
    onTrack(f.pos) && !f.hidden && !(v.chaos?.riding ?? []).some((r) => r.seat === s && r.figure === i)
      ? [{ seat: s, figure: i, field: fieldOf(v, s, f.pos) }] : []));
}

// Wie der Server: die nächste Gegnerfigur vor der eigenen, ohne Schild
function swapTarget(v: GameView, who: Spot): Spot | null {
  const f = fig(v, who);
  if (!onTrack(f.pos) || f.walkAt) return null;
  const all = track(v).filter((x) => !fig(v, x).walkAt);
  for (let p = f.pos + 1; p < LAP; p++) {
    const field = fieldOf(v, who.seat, p);
    const there = all.find((x) => x.field === field);
    if (!there || there.seat === who.seat) continue;
    return fig(v, there).shieldUntil > gameNow() ? null : there;
  }
  return null;
}

export async function playBonusLive(card: { id: number; kind: BonusKind }, play: (move: Move) => void) {
  const v = useGame.getState().view;
  if (!v || v.you < 0) return;
  const you = v.you;
  const pick = { card: card.id };
  switch (card.kind) {
    case 'goldenJoker': {
      const n = await askNumber();
      const now = useGame.getState().view!;
      const own = now.seats[you].figures.map((_, i) => ({ seat: you, figure: i }))
        .filter((s) => { const f = fig(now, s); return f.pos >= 0 && !f.walkAt && f.pos + n <= LAP + 3; });
      if (!own.length) return note(t('chaos.noFigureFar'));
      const who = await askFigure(t('chaos.pickGolden', { n }), own);
      return play({ ...pick, seat: you, figure: who.figure, value: n });
    }
    case 'superShield': {
      const options = track(v).map(({ seat, figure }) => ({ seat, figure }));
      if (!options.length) return note(t('chaos.noFigureTrack'));
      const who = await askFigure(t('chaos.pickShield'), options);
      return play({ ...pick, seat: who.seat, figure: who.figure });
    }
    case 'miniBomb': {
      const field = await askField(t('chaos.pickBomb'), Array.from({ length: LAP }, (_, f) => f));
      return play({ ...pick, field });
    }
    case 'swap': {
      const valid = v.seats[you].figures.map((_, i) => ({ seat: you, figure: i })).filter((s) => swapTarget(v, s));
      if (!valid.length) return note(t('chaos.noSwapTarget'));
      const who = await askFigure(t('chaos.pickSwap'), valid);
      return play({ ...pick, seat: you, figure: who.figure });
    }
    case 'bigStop':
      return play({ ...pick, seat: you });
  }
}
