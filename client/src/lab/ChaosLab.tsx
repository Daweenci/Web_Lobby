import { useEffect, useRef, useState } from 'react';
import { Board } from '@/game/Board';
import { Card } from '@/game/GameCard';
import { useGame } from '@/game/gameStore';
import { SeatCorner } from '@/game/SeatCorner';
import { BoardFx } from '@/game/chaos/BoardFx';
import { BONUSES, CHAOS, EVENTS } from '@/game/chaos/chaos';
import { ChaosBack, ChaosCard } from '@/game/chaos/ChaosCard';
import { Arrival, Banner, DrawShow, Flying, Note, NumberPicker, PickHint, Slam } from '@/game/chaos/Overlays';
import { useChaos } from '@/game/chaos/store';
import {
  demoBringOut, demoGrabChest, demoPassPotato, demoShield, demoStealCrown, demoWalk, drawNext, giveBonus, newHand,
  playBonus, playEvent, playHandCard, reset, setAuto, setSpeed, stackArrives,
} from './lab';

const NO_AIM = { figures: [], fields: false };

export function ChaosLab() {
  const view = useGame((s) => s.view);
  const players = useGame((s) => s.players);
  const fogged = useChaos((s) => !!s.fx.fog && !s.fx.fog.leaving);
  const hidden = useChaos((s) => s.hidden);
  const shake = useChaos((s) => s.shake);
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
      <style>{hidden.map((h) => `.chaos-board [data-piece="${h}"]{opacity:0;transition:opacity .2s}`).join('')}</style>
      <main className="lab-main">
        <div className="chaos-banner-row"><Banner /></div>
        <div className="lab-table">
          <div ref={board} className={fogged ? 'game-board-box chaos-board chaos-fogged' : 'game-board-box chaos-board'}>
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
  const stack = useChaos((s) => s.stack);
  const pile = useChaos((s) => s.pile);
  const gap = useChaos((s) => s.gap);
  const active = useChaos((s) => s.active);
  const count = stack === 'none' ? 0 : pile.length || 9;
  return (
    <section className="lab-panel chaos-stack-panel">
      <h2>Chaos stack</h2>
      <div className="lab-stack-row">
        <div className={`lab-pile ${stack === 'none' ? 'lab-pile-empty' : ''}`} data-pile>
          {stack === 'none'
            ? <span className="lab-pile-ghost">comes when half of all figures are home</span>
            : Array.from({ length: Math.min(count, 5) }, (_, i) => (
              <ChaosBack key={i} className="chaos-pile-card" style={{ '--i': i } as React.CSSProperties} />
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

// ---------- Hand ----------

function Hand() {
  const hand = useChaos((s) => s.hand);
  const bonus = useChaos((s) => s.bonus);
  const quick = useChaos((s) => s.fx.quickdraw);
  return (
    <div className={quick ? 'lab-hand lab-hand-quick' : 'lab-hand'}>
      <div className="lab-hand-cards">
        {hand.map((c) => (
          <button
            key={c.id} type="button" className={c.fresh ? 'chaos-hand-card lab-fresh' : 'chaos-hand-card'} onClick={() => playHandCard(c.id)}
            title={c.kind === 'trap' ? 'Place a trap (in the fog only where you can see)' : 'Play (only removes the card here)'}
          >
            <Card kind={c.kind} />
          </button>
        ))}
        {hand.length < 6 && <button type="button" className="lab-refill" onClick={newHand}>New hand</button>}
      </div>
      <div className="chaos-bonus-slots" data-bonus>
        {[0].map((i) => {
          const b = bonus[i];
          return b ? (
            <button key={b.id} type="button" className="chaos-hand-card chaos-bonus-card" onClick={() => playBonus(b.id)}>
              <ChaosCard kind={b.kind} />
            </button>
          ) : <span key={`empty${i}`} className="chaos-bonus-empty">bonus</span>;
        })}
      </div>
    </div>
  );
}

// ---------- Steuerung ----------

function Controls() {
  const speed = useChaos((s) => s.speed);
  const auto = useChaos((s) => s.auto);
  const heat = useChaos((s) => s.heat);
  const stack = useChaos((s) => s.stack);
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
        <label className="lab-toggle"><input type="checkbox" checked={heat} onChange={(e) => useChaos.setState({ heat: e.target.checked })} /> Chest scores</label>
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
