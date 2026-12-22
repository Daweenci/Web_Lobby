import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { gameDate, useGame } from '@/game/gameStore';
import { useT } from '@/i18n';
import { chaosInfo, TIMES, type ChaosKind } from './chaos';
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
  const t = useT();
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
          <span className="chaos-arrival-title">{t('chaos.stackTitle')}</span>
          <span className="chaos-arrival-sub">{t('chaos.stackSub')}</span>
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

// Die gezogene Karte: Das Spiel steht so lange (TIMES.reveal). Die Karte fliegt vom
// Stapel, dreht sich um und steht groß über dem abgedunkelten Brett, mit Namen und
// Regel in großer Schrift. Am Ende fliegt sie in die Leiste, und das Event beginnt.
// Höhe der großen Karte als Anteil der Bretthöhe, höchstens als Anteil des Fensters
const BIG_OF_BOARD = 0.5;
const BIG_OF_WINDOW = 0.46;

// Der Abgang dauert so lange: Blitz, Auflösen, Funken fliegen in die Leiste
const SPARK_EXIT = 550;
const SPARKS = 26;

// Funken: erst ein Stück auseinander, dann hoch in die Leiste, wo das Event beginnt
function sparks(stage: HTMLElement, mid: { x: number; y: number }, end: { x: number; y: number }, height: number, delay: number) {
  const w = height * 0.71;
  return Array.from({ length: SPARKS }, () => {
    const spark = document.createElement('i');
    spark.className = 'chaos-show-spark';
    stage.appendChild(spark);
    const x0 = mid.x + (Math.random() - 0.5) * w, y0 = mid.y + (Math.random() - 0.5) * height;
    const x1 = mid.x + (x0 - mid.x) * 1.6, y1 = mid.y + (y0 - mid.y) * 1.3 - height * 0.1;
    const x2 = end.x + (Math.random() - 0.5) * 30;
    const p = (x: number, y: number, s: number) => `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${s})`;
    const lag = Math.random() * 60;
    return spark.animate([
      { transform: p(x0, y0, 0.4), opacity: 0 },
      { transform: p(x1, y1, 1), opacity: 1, offset: 0.35 },
      { transform: p(x2, end.y, 0.3), opacity: 0.2 },
    ], { duration: SPARK_EXIT - 120 - lag - Math.random() * 60, delay: delay + lag, easing: 'cubic-bezier(.4,0,.6,1)', fill: 'both' });
  });
}

export function DrawShow() {
  const t = useT();
  const show = useChaos((s) => s.show);
  const root = useRef<HTMLDivElement>(null);
  const fly = useRef<HTMLDivElement>(null);
  const turn = useRef<HTMLDivElement>(null);
  const flash = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = fly.current;
    const stage = root.current;
    if (!show || !el || !stage) return;
    const pile = document.querySelector('[data-pile]')?.getBoundingClientRect();
    const box = document.querySelector('.chaos-board')?.getBoundingClientRect();
    if (!pile || !box) return;
    // Die Karte hat von sich aus die große Größe, sonst wäre die Schrift unscharf
    const height = Math.min(box.height * BIG_OF_BOARD, innerHeight * BIG_OF_WINDOW);
    el.style.fontSize = `${height / 9.8}px`;
    const mid = { x: box.left + box.width / 2, y: box.top + box.height * 0.47 };
    stage.style.setProperty('--mx', `${mid.x}px`);
    stage.style.setProperty('--my', `${mid.y}px`);
    stage.style.setProperty('--card-top', `${mid.y - height / 2}px`);
    stage.style.setProperty('--card-bottom', `${mid.y + height / 2}px`);
    stage.style.setProperty('--card-h', `${height}px`);

    const from = { x: pile.left + pile.width / 2, y: pile.top + pile.height / 2 };
    const small = pile.height / height; // so groß wie die Karten im Stapel, sonst springt sie
    const slot = document.querySelector('[data-banner]')?.getBoundingClientRect();
    const end = slot ? { x: slot.left + slot.width / 2, y: slot.top + slot.height / 2 } : { x: mid.x, y: box.top - 30 };
    const at = (p: { x: number; y: number }, s: number, r = 0) => ({ transform: `translate(${p.x}px, ${p.y}px) translate(-50%, -50%) scale(${s}) rotate(${r}deg)` });
    // Zeitpunkte in ms: hoch und umdrehen, groß stehen, zügig in die Leiste
    const total = TIMES.reveal;
    const exit = total - SPARK_EXIT; // ab hier löst sie sich auf, die Funken kommen genau mit dem Ende an
    const o = (ms: number) => ms / total;
    const a = el.animate([
      { ...at(from, small, 0), opacity: 1, offset: 0 },
      { ...at({ x: from.x, y: from.y - height * 0.15 }, (small + 1) / 2, -10), offset: o(260) },
      { ...at(mid, 1.05, 4), offset: o(560) },
      { ...at(mid, 1, 0), offset: o(720) },
      { ...at(mid, 1, 0), opacity: 1, filter: 'brightness(1)', offset: o(exit) },
      // Abgang: kurz aufglühen, dann löst sie sich in Funken auf
      { ...at(mid, 1.04, 0), opacity: 1, filter: 'brightness(2.2)', offset: o(exit + 80), easing: 'ease-in' },
      { ...at(mid, 0.9, 0), opacity: 0, filter: 'brightness(3)', offset: o(exit + 260) },
      { ...at(mid, 0.9, 0), opacity: 0, offset: 1 },
    // Die Kurve gilt je Abschnitt: für die ganze Animation verschöbe sie alle Zeitpunkte nach vorn
    ].map((k, i) => (i < 4 ? { easing: 'cubic-bezier(.3,.7,.3,1)', ...k } : k)), { duration: total, fill: 'forwards' });
    const exitFx = [
      flash.current?.animate([{ opacity: 0 }, { opacity: 0.85, offset: 0.25 }, { opacity: 0 }], { duration: 260, delay: exit, fill: 'both' }),
      ...sparks(stage, mid, end, height, exit + 120),
    ];
    // Umdrehen als flaches Zusammenklappen: bis zur Mitte Rückseite, danach Vorderseite
    const turning = turn.current;
    const flips = turning ? [
      turning.animate([{ transform: 'scaleX(1)' }, { transform: 'scaleX(1)', offset: o(180) }, { transform: 'scaleX(0.02) scaleY(1.08)', offset: o(330) }, { transform: 'scaleX(1.08)', offset: o(470) }, { transform: 'scaleX(1)', offset: o(560) }, { transform: 'scaleX(1)' }], { duration: total, fill: 'forwards' }),
      turning.lastElementChild!.animate([{ opacity: 1 }, { opacity: 1, offset: o(330) }, { opacity: 0, offset: o(331) }, { opacity: 0 }], { duration: total, fill: 'forwards' }),
      // die Vorderseite gibt es erst ab der Mitte, sonst schaut ihr Schild oben raus
      turning.firstElementChild!.animate([{ opacity: 0 }, { opacity: 0, offset: o(330) }, { opacity: 1, offset: o(331) }, { opacity: 1 }], { duration: total, fill: 'forwards' }),
    ] : [];
    const done = () => useChaos.setState((s) => (s.show === show ? { show: null } : {}));
    a.onfinish = done;
    return () => { a.cancel(); flips.forEach((f) => f.cancel()); exitFx.forEach((f) => f?.cancel()); stage.querySelectorAll('.chaos-show-spark').forEach((x) => x.remove()); };
  }, [show]);

  if (!show) return null;
  const info = chaosInfo(show.kind, t);
  return (
    <div ref={root} className="chaos-show" style={{ '--glow': info.color, '--show': `${TIMES.reveal}ms` } as React.CSSProperties}>
      <div className="chaos-show-veil" />
      <div ref={flash} className="chaos-show-flash" />
      <div ref={fly} className="chaos-show-fly">
        <div className="chaos-show-rays" />
        <div ref={turn} className="chaos-show-turn">
          <ChaosCard kind={show.kind} className="chaos-show-front" />
          <ChaosBack className="chaos-show-back" />
        </div>
      </div>
      {/* nach der Karte, damit ihre Strahlen nicht über der Schrift liegen */}
      <div className="chaos-show-shout" style={{ color: info.color }}>{info.shout}</div>
      <div className="chaos-show-rule">{info.text}</div>
    </div>
  );
}

// Laufendes Event oben auf dem Brett
export function Banner() {
  const active = useChaos((s) => s.active);
  // Läuft die Info nach dem Ende des Events nach (Truhe), räumt sie sich selbst ab
  useEffect(() => {
    if (active?.kind !== 'chest') return;
    const timer = setTimeout(() => {
      if (useChaos.getState().active === active) useChaos.setState({ active: null });
    }, Math.max(0, active.until - gameDate()) + 100);
    return () => clearTimeout(timer);
  }, [active]);
  if (!active) return null;
  return <BannerBody key={active.until} active={active} />;
}

function BannerBody({ active }: { active: NonNullable<ReturnType<typeof useChaos.getState>['active']> }) {
  const t = useT();
  const info = chaosInfo(active.kind, t);
  // nur einmal beim Erscheinen: würde sich die Verzögerung bei jedem Neuzeichnen
  // ändern, spränge der Balken jedes Mal nach vorne
  const [elapsed] = useState(() => active.total - (active.until - gameDate()));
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
  const t = useT();
  const pick = useChaos((s) => s.pick);
  if (!pick || pick.type === 'number') return null;
  return (
    <div className="chaos-pickhint">
      {pick.hint}
      <button type="button" onClick={cancelPick}>{t('common.cancel')}</button>
    </div>
  );
}

export function NumberPicker() {
  const t = useT();
  const pick = useChaos((s) => s.pick);
  if (pick?.type !== 'number') return null;
  return (
    <div className="chaos-modal" onClick={cancelPick}>
      <div className="chaos-numbers" onClick={(e) => e.stopPropagation()}>
        <h3>{t('chaos.goldenJokerPrompt')}</h3>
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
