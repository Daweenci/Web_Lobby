import { useLayoutEffect, useRef, useState } from 'react';
import { useGame } from '@/game/gameStore';
import { CHAOS, TIMES, type ChaosKind } from './chaos';
import { ChaosBack, ChaosCard } from './ChaosCard';
import { cancelPick, useChaos } from './store';

// Was über dem Brett und der Seite liegt: Ansage des Stapels, gezogene Karte, Leiste
// des laufenden Events, Hinweise und fliegende Bonuskarten. Spiel und Labor zeigen dasselbe.

// Ansage, sobald der Stapel ins Spiel kommt. Sie liegt nur am Rand und auf dem Stapel,
// das Brett bleibt frei, weil währenddessen weitergespielt wird
export function Arrival() {
  const announcing = useChaos((s) => s.announcing);
  if (!announcing) return null;
  return <ArrivalShow key={announcing} />;
}

const DEAL = 9;
const DEAL_STEP = 70; // ms zwischen zwei Karten
const DEAL_FLIGHT = TIMES.arrival - (DEAL - 1) * DEAL_STEP - 140; // die letzte liegt kurz vor dem Ende

function ArrivalShow() {
  const cards = useRef<HTMLDivElement>(null);
  const [landed, setLanded] = useState(false);
  const [title, setTitle] = useState<{ x: number; y: number } | null>(null);

  useLayoutEffect(() => {
    const pile = document.querySelector('[data-pile]')?.getBoundingClientRect();
    const board = document.querySelector('.chaos-board')?.getBoundingClientRect();
    const slot = document.querySelector('[data-banner]')?.getBoundingClientRect();
    if (board) setTitle(slot ? { x: slot.left + slot.width / 2, y: slot.top + slot.height / 2 } : { x: board.left + board.width / 2, y: board.top + 40 });
    const el = cards.current;
    if (!pile || !el) return;
    // die Karten haben genau die Größe des Stapels, dann sitzen sie am Ende darauf
    el.style.fontSize = `${pile.width / 7}px`;
    const to = { x: pile.left + pile.width / 2, y: pile.top + pile.height / 2 };
    const flights = [...el.children].map((card, i) => {
      // aus wechselnden Richtungen vom Rand des Fensters
      const angle = -Math.PI / 2 + (i - (DEAL - 1) / 2) * 0.42 + (i % 2 ? 0.15 : -0.15);
      const reach = Math.max(innerWidth, innerHeight) * 0.75;
      const from = { x: to.x + Math.cos(angle) * reach, y: to.y + Math.sin(angle) * reach };
      const spin = (i % 2 ? 1 : -1) * (160 + i * 25);
      const at = (p: { x: number; y: number }, s: number, r: number) => `translate(${p.x}px, ${p.y}px) translate(-50%, -50%) scale(${s}) rotate(${r}deg)`;
      return card.animate([
        { transform: at(from, 1.5, spin), opacity: 0 },
        { opacity: 1, offset: 0.2 },
        { transform: at({ x: to.x + (from.x - to.x) * 0.25, y: to.y + (from.y - to.y) * 0.25 - 40 }, 1.15, spin * 0.2), offset: 0.7 },
        { transform: at(to, 1, (i - 4) * 1.2), opacity: 1 },
      ], { duration: DEAL_FLIGHT, delay: i * DEAL_STEP, easing: 'cubic-bezier(.3,.1,.4,1)', fill: 'both' });
    });
    flights[flights.length - 1].onfinish = () => setLanded(true);
    return () => flights.forEach((f) => f.cancel());
  }, []);

  return (
    <div className="chaos-arrival">
      {/* bis die Karten liegen, ist der Stapel selbst noch leer */}
      {!landed && <style>{'[data-pile] .chaos-pile-card,[data-pile] .lab-pile-count{visibility:hidden}'}</style>}
      <div ref={cards} className={landed ? 'chaos-arrival-cards chaos-arrival-landed' : 'chaos-arrival-cards'}>
        {Array.from({ length: DEAL }, (_, i) => <ChaosBack key={i} className="chaos-arrival-card" />)}
      </div>
      {landed && <ArrivalRing />}
      {title && (
        <div className="chaos-arrival-text" style={{ left: title.x, top: title.y }}>
          <span className="chaos-arrival-title">CHAOS STACK!</span>
          <span className="chaos-arrival-sub">Half of all figures are home. Things get weird now</span>
        </div>
      )}
    </div>
  );
}

// Ein Ring läuft vom gelandeten Stapel weg
function ArrivalRing() {
  const [at] = useState(() => {
    const pile = document.querySelector('[data-pile]')?.getBoundingClientRect();
    return pile && { x: pile.left + pile.width / 2, y: pile.top + pile.height / 2, s: pile.height };
  });
  if (!at) return null;
  return <i className="chaos-arrival-ring" style={{ left: at.x, top: at.y, width: at.s, height: at.s }} />;
}

// Karte fliegt vom Stapel in die Mitte, dreht sich um, ruft ihren Namen und fliegt in die Leiste
// Die gezogene Karte zeigt sich groß neben dem Brett, damit kein Feld verdeckt wird.
// Nur wenn daneben kein Platz ist, bleibt sie klein in der freien Brettmitte
// (so hoch ist die Lücke zwischen den Zielfeldern und den Eckfeldern der Bahn).
const BESIDE = 0.5; // Höhe neben dem Brett, Anteil der Bretthöhe
const BESIDE_MIN = 0.3; // kleiner lohnt sich nicht, dann lieber in die Mitte
const FREE_MIDDLE = 0.15;

// Wo und wie hoch die Karte gezeigt wird
function showSpot(box: DOMRect, ratio: number) {
  const left = box.left;
  const right = window.innerWidth - box.right;
  const room = Math.max(left, right) - 48; // etwas Abstand zu Brett und Fensterrand
  const height = Math.min(box.height * BESIDE, room / ratio);
  const y = box.top + box.height / 2;
  if (height >= box.height * BESIDE_MIN) {
    const x = right >= left ? box.right + right / 2 : left / 2;
    return { at: { x, y }, height };
  }
  return { at: { x: box.left + box.width / 2, y }, height: box.height * FREE_MIDDLE };
}

export function DrawShow() {
  const show = useChaos((s) => s.show);
  const fly = useRef<HTMLDivElement>(null);
  const turn = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = fly.current;
    if (!show || !el) return;
    const pile = document.querySelector('[data-pile]')?.getBoundingClientRect();
    const box = document.querySelector('.chaos-board')?.getBoundingClientRect();
    if (!pile || !box) return;
    const from = { x: pile.left + pile.width / 2, y: pile.top + pile.height / 2 };
    // ans Ende fliegt sie in die Leiste, wo es eine gibt
    const slot = document.querySelector('[data-banner]')?.getBoundingClientRect();
    const end = slot ? { x: slot.left + slot.width / 2, y: slot.top + slot.height / 2 } : { x: box.left + box.width / 2, y: box.top - 30 };
    const spot = showSpot(box, el.offsetWidth / el.offsetHeight);
    const mid = spot.at;
    const big = spot.height / el.offsetHeight;
    // Sie startet so groß wie die Karten im Stapel, sonst springt sie im ersten Bild
    const small = pile.height / el.offsetHeight;
    const at = (p: { x: number; y: number }, s: number, r = 0) => ({ transform: `translate(${p.x}px, ${p.y}px) translate(-50%, -50%) scale(${s}) rotate(${r}deg)` });
    // Zeitpunkte in ms: Flug, Umdrehen, kurz lesen, dann zügig in die Leiste
    const total = TIMES.reveal;
    const o = (ms: number) => ms / total;
    const a = el.animate([
      { ...at(from, small, 0), opacity: 1, offset: 0 },
      { ...at({ x: (from.x + mid.x) / 2, y: mid.y - box.height * 0.1 }, (small + big) / 2, -25), offset: o(200) },
      { ...at(mid, big, 6), offset: o(420) },
      { ...at(mid, big * 1.04, -2), offset: o(700) },
      { ...at(mid, big, 0), opacity: 1, offset: o(total - 320) },
      { ...at(end, 0.35, 0), opacity: 0, offset: 1 },
    ], { duration: total, easing: 'cubic-bezier(.3,.7,.3,1)', fill: 'forwards' });
    // Umdrehen als flaches Zusammenklappen: bis zur Mitte Rückseite, danach Vorderseite
    const turning = turn.current;
    const flips = turning ? [
      turning.animate([{ transform: 'scaleX(1)' }, { transform: 'scaleX(1)', offset: o(400) }, { transform: 'scaleX(0.02) scaleY(1.08)', offset: o(520) }, { transform: 'scaleX(1.1)', offset: o(640) }, { transform: 'scaleX(1)', offset: o(720) }, { transform: 'scaleX(1)' }], { duration: total, fill: 'forwards' }),
      turning.lastElementChild!.animate([{ opacity: 1 }, { opacity: 1, offset: o(520) }, { opacity: 0, offset: o(521) }, { opacity: 0 }], { duration: total, fill: 'forwards' }),
      // die Vorderseite gibt es erst ab der Mitte, sonst schaut ihr Schild oben raus
      turning.firstElementChild!.animate([{ opacity: 0 }, { opacity: 0, offset: o(520) }, { opacity: 1, offset: o(521) }, { opacity: 1 }], { duration: total, fill: 'forwards' }),
    ] : [];
    const done = () => useChaos.setState((s) => (s.show === show ? { show: null } : {}));
    a.onfinish = done;
    return () => { a.cancel(); flips.forEach((f) => f.cancel()); };
  }, [show]);

  if (!show) return null;
  const info = CHAOS[show.kind];
  return (
    <div className="chaos-show" style={{ '--glow': info.color, '--show': `${TIMES.reveal}ms` } as React.CSSProperties}>
      <div ref={fly} className="chaos-show-fly">
        <div className="chaos-show-rays" />
        <div ref={turn} className="chaos-show-turn">
          <ChaosCard kind={show.kind} className="chaos-show-front" />
          <ChaosBack className="chaos-show-back" />
        </div>
      </div>
      <div className="chaos-show-shout" style={{ color: info.color }}>{info.shout}</div>
    </div>
  );
}

// Laufendes Event oben auf dem Brett
export function Banner() {
  const active = useChaos((s) => s.active);
  if (!active) return null;
  return <BannerBody key={active.until} active={active} />;
}

function BannerBody({ active }: { active: NonNullable<ReturnType<typeof useChaos.getState>['active']> }) {
  const info = CHAOS[active.kind];
  // nur einmal beim Erscheinen: würde sich die Verzögerung bei jedem Neuzeichnen
  // ändern, spränge der Balken jedes Mal nach vorne
  const [elapsed] = useState(() => active.total - (active.until - Date.now()));
  return (
    <div className="chaos-banner" style={{ '--c': info.color, '--d': info.dark } as React.CSSProperties}>
      <ChaosCard kind={active.kind} className="chaos-banner-card" />
      <div className="chaos-banner-body">
        <b>{info.name}</b>
        <span>{info.text}</span>
        <i className="chaos-banner-bar" style={{ animationDuration: `${active.total}ms`, animationDelay: `${-elapsed}ms` }} />
      </div>
    </div>
  );
}

export function Slam() {
  const slam = useChaos((s) => s.fx.slam);
  if (!slam) return null;
  return <div key={slam.id} className="chaos-slam" style={{ color: slam.color }}>{slam.text}</div>;
}

export function Note() {
  const note = useChaos((s) => s.note);
  if (!note) return null;
  return <div key={note.id} className="chaos-note">{note.text}</div>;
}

export function PickHint() {
  const pick = useChaos((s) => s.pick);
  if (!pick || pick.type === 'number') return null;
  return (
    <div className="chaos-pickhint">
      {pick.hint}
      <button type="button" onClick={cancelPick}>Cancel</button>
    </div>
  );
}

export function NumberPicker() {
  const pick = useChaos((s) => s.pick);
  if (pick?.type !== 'number') return null;
  return (
    <div className="chaos-modal" onClick={cancelPick}>
      <div className="chaos-numbers" onClick={(e) => e.stopPropagation()}>
        <h3>Golden Joker: pick a number</h3>
        <div>
          {Array.from({ length: 12 }, (_, i) => (
            <button key={i} type="button" style={{ animationDelay: `${i * 30}ms` }} onClick={() => { useChaos.setState({ pick: null }); pick.done(i + 1); }}>{i + 1}</button>
          ))}
        </div>
      </div>
    </div>
  );
}

// Bonuskarte fliegt vom Brett in die Bonusplätze
export function Flying() {
  const flying = useChaos((s) => s.flying);
  return <>{flying.map((f) => <FlyingCard key={f.id} kind={f.kind} from={f.from} seat={f.seat} />)}</>;
}

// Nur der Empfänger sieht die Karte, bei allen anderen fliegt die Rückseite zu dessen Ecke
function FlyingCard({ kind, from, seat }: { kind: ChaosKind; from: { x: number; y: number }; seat: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const own = seat === useGame.getState().view?.you;
  useLayoutEffect(() => {
    const slots = document.querySelector(own ? '[data-bonus]' : `.chaos-board [data-plate="${seat}"]`)?.getBoundingClientRect();
    if (!slots || !ref.current) return;
    const to = { x: slots.left + slots.width / 2, y: slots.top + slots.height / 2 };
    const at = (x: number, y: number, s: number, r: number) => ({ transform: `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${s}) rotate(${r}deg)` });
    // Kurz aufploppen, dann auf gerader Linie zur Hand, leicht in Flugrichtung geneigt
    const tilt = Math.max(-14, Math.min(14, (to.x - from.x) / 40));
    const a = ref.current.animate([
      { ...at(from.x, from.y, 0.3, 0), opacity: 0, easing: 'cubic-bezier(.2,1.4,.4,1)' },
      { ...at(from.x, from.y - 16, 1.2, 0), opacity: 1, offset: 0.2, easing: 'cubic-bezier(.45,0,.25,1)' },
      { ...at(to.x, to.y, own ? 1 : 0.55, tilt * 0.3), opacity: 1, offset: own ? 1 : 0.85 },
      ...(own ? [] : [{ ...at(to.x, to.y, 0.35, 0), opacity: 0 }]),
    ], { duration: 950, fill: 'forwards' });
    return () => a.cancel();
  }, [from, own, seat]);
  return <div ref={ref} className="chaos-flying">{own ? <ChaosCard kind={kind} /> : <ChaosBack />}</div>;
}
