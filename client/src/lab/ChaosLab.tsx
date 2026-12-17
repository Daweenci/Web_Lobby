import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Board } from '@/game/Board';
import { Card } from '@/game/GameCard';
import { useGame } from '@/game/gameStore';
import { SeatCorner } from '@/game/SeatCorner';
import { BoardFx } from './BoardFx';
import { BONUSES, CHAOS, EVENTS, TIMES, type ChaosKind } from './chaos';
import { ChaosBack, ChaosCard } from './ChaosCard';
import {
  cancelPick, demoBringOut, demoGrabChest, demoPassPotato, demoShield, demoStealCrown, demoWalk, drawNext, giveBonus, newHand,
  playBonus, playEvent, playHandCard, reset, setAuto, setSpeed, stackArrives, useLab,
} from './lab';

const NO_AIM = { figures: [], fields: false };

export function ChaosLab() {
  const view = useGame((s) => s.view);
  const players = useGame((s) => s.players);
  const fogged = useLab((s) => !!s.fx.fog && !s.fx.fog.leaving);
  const hidden = useLab((s) => s.hidden);
  const shake = useLab((s) => s.shake);
  const board = useRef<HTMLDivElement>(null);

  useEffect(() => { reset(); }, []);
  useEffect(() => {
    if (shake) board.current?.animate(
      [{ translate: '0 0' }, { translate: '-10px 6px' }, { translate: '9px -7px' }, { translate: '-6px -4px' }, { translate: '4px 5px' }, { translate: '0 0' }],
      { duration: 420, easing: 'ease-out' },
    );
  }, [shake]);

  return (
    <div className="lab">
      <style>{hidden.map((h) => `.lab-board [data-piece="${h}"]{opacity:0;transition:opacity .2s}`).join('')}</style>
      <main className="lab-main">
        <div className="lab-banner-row"><Banner /></div>
        <div className="lab-table">
          <div ref={board} className={fogged ? 'game-board-box lab-board lab-fogged' : 'game-board-box lab-board'}>
            {view && <Board view={view} aim={NO_AIM} onFigure={() => {}} onField={() => {}} />}
            {view?.seats.map((s, seat) => <SeatCorner key={s.id} view={view} seat={seat} player={players[seat]} />)}
            <BoardFx />
            <Slam />
            <Note />
            <PickHint />
          </div>
        </div>
        <Hand />
      </main>
      <aside className="lab-side">
        <Stack />
        <Controls />
        <Gallery />
      </aside>
      <Arrival />
      <DrawShow />
      <Flying />
      <NumberPicker />
    </div>
  );
}

// ---------- Stapel ----------

function Stack() {
  const stack = useLab((s) => s.stack);
  const pile = useLab((s) => s.pile);
  const gap = useLab((s) => s.gap);
  const active = useLab((s) => s.active);
  const count = stack === 'none' ? 0 : pile.length || 9;
  return (
    <section className="lab-panel lab-stack-panel">
      <h2>Chaos stack</h2>
      <div className="lab-stack-row">
        <div className={`lab-pile ${stack === 'none' ? 'lab-pile-empty' : ''}`} data-pile>
          {stack === 'none'
            ? <span className="lab-pile-ghost">comes when half of all figures are home</span>
            : Array.from({ length: Math.min(count, 5) }, (_, i) => (
              <ChaosBack key={i} className="lab-pile-card" style={{ '--i': i } as React.CSSProperties} />
            ))}
          {stack !== 'none' && <span className="lab-pile-count">{pile.length}</span>}
          {gap && <GapRing key={gap.until} total={gap.total} />}
        </div>
        <div className="lab-stack-info">
          {active ? <p><b style={{ color: CHAOS[active.kind].color }}>{CHAOS[active.kind].name}</b> is running</p>
            : gap ? <p>Next card in a moment…</p>
              : stack === 'ready' ? <p>Ready. Draw a card or turn on auto.</p>
                : <p>Not in the game yet.</p>}
          <p className="lab-dim">{pile.length} of {EVENTS.length} left before it is shuffled again</p>
        </div>
      </div>
    </section>
  );
}

export function GapRing({ total, left = total }: { total: number; left?: number }) {
  const [delay] = useState(() => Math.min(0, left - total)); // nur einmal, sonst springt der Ring
  return (
    <svg viewBox="-60 -60 120 120" className="lab-gap">
      <circle r="52" className="lab-gap-track" />
      <circle r="52" className="lab-gap-fill" pathLength={1} style={{ animationDuration: `${total}ms`, animationDelay: `${delay}ms` }} />
    </svg>
  );
}

// Ansage, sobald der Stapel ins Spiel kommt. Sie liegt nur am Rand und auf dem Stapel,
// das Brett bleibt frei, weil währenddessen weitergespielt wird
export function Arrival() {
  const announcing = useLab((s) => s.announcing);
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
    const board = document.querySelector('.lab-board')?.getBoundingClientRect();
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
    <div className="lab-arrival">
      {/* bis die Karten liegen, ist der Stapel selbst noch leer */}
      {!landed && <style>{'[data-pile] .lab-pile-card,[data-pile] .lab-pile-count{visibility:hidden}'}</style>}
      <div ref={cards} className={landed ? 'lab-arrival-cards lab-arrival-landed' : 'lab-arrival-cards'}>
        {Array.from({ length: DEAL }, (_, i) => <ChaosBack key={i} className="lab-arrival-card" />)}
      </div>
      {landed && <ArrivalRing />}
      {title && (
        <div className="lab-arrival-text" style={{ left: title.x, top: title.y }}>
          <span className="lab-arrival-title">CHAOS STACK!</span>
          <span className="lab-arrival-sub">Half of all figures are home. Things get weird now</span>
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
  return <i className="lab-arrival-ring" style={{ left: at.x, top: at.y, width: at.s, height: at.s }} />;
}

// Karte fliegt vom Stapel in die Mitte, dreht sich um, ruft ihren Namen und fliegt in die Leiste
export function DrawShow() {
  const show = useLab((s) => s.show);
  const fly = useRef<HTMLDivElement>(null);
  const turn = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = fly.current;
    if (!show || !el) return;
    const pile = document.querySelector('[data-pile]')?.getBoundingClientRect();
    const box = document.querySelector('.lab-board')?.getBoundingClientRect();
    if (!pile || !box) return;
    const from = { x: pile.left + pile.width / 2, y: pile.top + pile.height / 2 };
    const mid = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
    // ans Ende fliegt sie in die Leiste, wo es eine gibt
    const slot = document.querySelector('[data-banner]')?.getBoundingClientRect();
    const end = slot ? { x: slot.left + slot.width / 2, y: slot.top + slot.height / 2 } : { x: box.left + box.width / 2, y: box.top - 30 };
    const at = (p: { x: number; y: number }, s: number, r = 0) => ({ transform: `translate(${p.x}px, ${p.y}px) translate(-50%, -50%) scale(${s}) rotate(${r}deg)` });
    // Zeitpunkte in ms: Flug, Umdrehen, kurz lesen, dann zügig in die Leiste
    const total = TIMES.reveal;
    const o = (ms: number) => ms / total;
    const a = el.animate([
      { ...at(from, 1, 0), opacity: 1, offset: 0 },
      { ...at({ x: (from.x + mid.x) / 2, y: mid.y - 140 }, 1.6, -25), offset: o(200) },
      { ...at(mid, 2.4, 6), offset: o(420) },
      { ...at(mid, 2.5, -2), offset: o(700) },
      { ...at(mid, 2.4, 0), opacity: 1, offset: o(total - 320) },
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
    const done = () => useLab.setState((s) => (s.show === show ? { show: null } : {}));
    a.onfinish = done;
    return () => { a.cancel(); flips.forEach((f) => f.cancel()); };
  }, [show]);

  if (!show) return null;
  const info = CHAOS[show.kind];
  return (
    <div className="lab-show" style={{ '--glow': info.color, '--show': `${TIMES.reveal}ms` } as React.CSSProperties}>
      <div className="lab-show-dim" />
      <div ref={fly} className="lab-show-fly">
        <div className="lab-show-rays" />
        <div ref={turn} className="lab-show-turn">
          <ChaosCard kind={show.kind} className="lab-show-front" />
          <ChaosBack className="lab-show-back" />
        </div>
      </div>
      <div className="lab-show-shout" style={{ color: info.color }}>{info.shout}</div>
    </div>
  );
}

// Laufendes Event oben auf dem Brett
export function Banner() {
  const active = useLab((s) => s.active);
  if (!active) return null;
  return <BannerBody key={active.until} active={active} />;
}

function BannerBody({ active }: { active: NonNullable<ReturnType<typeof useLab.getState>['active']> }) {
  const info = CHAOS[active.kind];
  // nur einmal beim Erscheinen: würde sich die Verzögerung bei jedem Neuzeichnen
  // ändern, spränge der Balken jedes Mal nach vorne
  const [elapsed] = useState(() => active.total - (active.until - Date.now()));
  return (
    <div className="lab-banner" style={{ '--c': info.color, '--d': info.dark } as React.CSSProperties}>
      <ChaosCard kind={active.kind} className="lab-banner-card" />
      <div className="lab-banner-body">
        <b>{info.name}</b>
        <span>{info.text}</span>
        <i className="lab-banner-bar" style={{ animationDuration: `${active.total}ms`, animationDelay: `${-elapsed}ms` }} />
      </div>
    </div>
  );
}

export function Slam() {
  const slam = useLab((s) => s.fx.slam);
  if (!slam) return null;
  return <div key={slam.id} className="lab-slam" style={{ color: slam.color }}>{slam.text}</div>;
}

export function Note() {
  const note = useLab((s) => s.note);
  if (!note) return null;
  return <div key={note.id} className="lab-note">{note.text}</div>;
}

export function PickHint() {
  const pick = useLab((s) => s.pick);
  if (!pick || pick.type === 'number') return null;
  return (
    <div className="lab-pickhint">
      {pick.hint}
      <button type="button" onClick={cancelPick}>Cancel</button>
    </div>
  );
}

export function NumberPicker() {
  const pick = useLab((s) => s.pick);
  if (pick?.type !== 'number') return null;
  return (
    <div className="lab-modal" onClick={cancelPick}>
      <div className="lab-numbers" onClick={(e) => e.stopPropagation()}>
        <h3>Golden Joker: pick a number</h3>
        <div>
          {Array.from({ length: 12 }, (_, i) => (
            <button key={i} type="button" style={{ animationDelay: `${i * 30}ms` }} onClick={() => { useLab.setState({ pick: null }); pick.done(i + 1); }}>{i + 1}</button>
          ))}
        </div>
      </div>
    </div>
  );
}

// ---------- Hand ----------

function Hand() {
  const hand = useLab((s) => s.hand);
  const bonus = useLab((s) => s.bonus);
  const quick = useLab((s) => s.fx.quickdraw);
  return (
    <div className={quick ? 'lab-hand lab-hand-quick' : 'lab-hand'}>
      <div className="lab-hand-cards">
        {hand.map((c) => (
          <button
            key={c.id} type="button" className={c.fresh ? 'lab-hand-card lab-fresh' : 'lab-hand-card'} onClick={() => playHandCard(c.id)}
            title={c.kind === 'trap' ? 'Place a trap (in the fog only where you can see)' : 'Play (only removes the card here)'}
          >
            <Card kind={c.kind} />
          </button>
        ))}
        {hand.length < 6 && <button type="button" className="lab-refill" onClick={newHand}>New hand</button>}
      </div>
      <div className="lab-bonus-slots" data-bonus>
        {[0].map((i) => {
          const b = bonus[i];
          return b ? (
            <button key={b.id} type="button" className="lab-hand-card lab-bonus-card" onClick={() => playBonus(b.id)}>
              <ChaosCard kind={b.kind} />
            </button>
          ) : <span key={`empty${i}`} className="lab-bonus-empty">bonus</span>;
        })}
      </div>
    </div>
  );
}

// Bonuskarte fliegt vom Brett in die Bonusplätze
export function Flying() {
  const flying = useLab((s) => s.flying);
  return <>{flying.map((f) => <FlyingCard key={f.id} kind={f.kind} from={f.from} seat={f.seat} />)}</>;
}

// Nur der Empfänger sieht die Karte, bei allen anderen fliegt die Rückseite zu dessen Ecke
function FlyingCard({ kind, from, seat }: { kind: ChaosKind; from: { x: number; y: number }; seat: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const own = seat === useGame.getState().view?.you;
  useLayoutEffect(() => {
    const slots = document.querySelector(own ? '[data-bonus]' : `.lab-board [data-plate="${seat}"]`)?.getBoundingClientRect();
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
  return <div ref={ref} className="lab-flying">{own ? <ChaosCard kind={kind} /> : <ChaosBack />}</div>;
}

// ---------- Steuerung ----------

function Controls() {
  const speed = useLab((s) => s.speed);
  const auto = useLab((s) => s.auto);
  const heat = useLab((s) => s.heat);
  const stack = useLab((s) => s.stack);
  return (
    <section className="lab-panel">
      <h2>Stack</h2>
      <div className="lab-buttons">
        <button type="button" className="lab-btn lab-btn-hot" onClick={stackArrives}>Stack arrives</button>
        <button type="button" className="lab-btn" disabled={stack === 'none'} onClick={drawNext}>Draw next</button>
        <label className="lab-toggle"><input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} /> Auto (10 s gaps)</label>
      </div>
      <h2>Events</h2>
      <div className="lab-buttons">
        {EVENTS.map((k) => (
          <button key={k} type="button" className="lab-btn" style={{ '--c': CHAOS[k].color } as React.CSSProperties} onClick={() => playEvent(k)}>{CHAOS[k].name}</button>
        ))}
      </div>
      <h2>Bonus cards <span className="lab-dim">(into your hand, click them there)</span></h2>
      <div className="lab-buttons">
        {BONUSES.map((k) => (
          <button key={k} type="button" className="lab-btn" style={{ '--c': CHAOS[k].color } as React.CSSProperties} onClick={() => giveBonus(k)}>{CHAOS[k].name}</button>
        ))}
      </div>
      <h2>Poke the board</h2>
      <div className="lab-buttons">
        <button type="button" className="lab-btn" onClick={demoWalk}>Someone walks</button>
        <button type="button" className="lab-btn" onClick={demoShield}>Random shield</button>
        <button type="button" className="lab-btn" onClick={demoGrabChest}>Grab the chest</button>
        <button type="button" className="lab-btn" onClick={demoBringOut}>Last player: figure out</button>
        <button type="button" className="lab-btn" onClick={demoStealCrown}>Steal the crown</button>
        <button type="button" className="lab-btn" onClick={demoPassPotato}>Pass the potato</button>
        <label className="lab-toggle"><input type="checkbox" checked={heat} onChange={(e) => useLab.setState({ heat: e.target.checked })} /> Chest scores</label>
      </div>
      <h2>Lab</h2>
      <div className="lab-buttons">
        {[1, 2, 4].map((s) => (
          <button key={s} type="button" className={speed === s ? 'lab-btn lab-btn-on' : 'lab-btn'} onClick={() => setSpeed(s)}>{s}× speed</button>
        ))}
        <button type="button" className="lab-btn" onClick={reset}>Reset board</button>
      </div>
    </section>
  );
}

function Gallery() {
  return (
    <section className="lab-panel">
      <h2>All cards</h2>
      <div className="lab-gallery">
        <ChaosBack className="lab-gallery-card" />
        {[...EVENTS, ...BONUSES].map((k) => <ChaosCard key={k} kind={k} className="lab-gallery-card" />)}
      </div>
    </section>
  );
}
