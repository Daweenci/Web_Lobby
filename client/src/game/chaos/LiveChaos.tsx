import { useState, type CSSProperties } from 'react';
import { gameDate } from '@/game/gameStore';
import { useGame } from '@/game/gameStore';
import type { BonusKind, Move } from '@/game/types';
import { BoardFx } from './BoardFx';
import { CHAOS } from './chaos';
import { ChaosBack, ChaosCard } from './ChaosCard';
import { Arrival, Banner, DrawShow, Flying, Note, NumberPicker, PickHint, Slam } from './Overlays';
import { useChaos } from './store';
import { playBonusLive } from './live';
import './chaos.css';

// Der Chaos-Stapel im echten Spiel. Alles hier zeigt nur, was der Server sagt.

// Liegt im Kasten des Bretts, über dem Brett
export function ChaosOnBoard() {
  const hidden = useChaos((s) => s.hidden);
  const hiddenTraps = useChaos((s) => s.hiddenTraps);
  const riding = useGame((s) => s.view?.chaos?.riding);
  const keys = [...hidden, ...(riding ?? []).map((r) => `${r.seat}-${r.figure}`)];
  const rules = [
    ...keys.map((k) => `.chaos-board [data-piece="${k}"]{opacity:0;transition:opacity .2s}`),
    ...hiddenTraps.map((f) => `.chaos-board [data-trap="${f}"]{opacity:0}`),
  ];
  return (
    <>
      {rules.length > 0 && <style>{rules.join('')}</style>}
      <BoardFx />
      <Pile />
      <div className="game-chaos-banner" data-banner><Banner /></div>
      <Slam />
      <Note />
      <PickHint />
    </>
  );
}

// Was über dem ganzen Bildschirm fliegt
export function ChaosOverlays() {
  return (
    <>
      <Arrival />
      <DrawShow />
      <Flying />
      <NumberPicker />
    </>
  );
}

// Der Stapel liegt in der Mitte des Bretts, die Zeit bis zur nächsten Karte direkt darüber
function Pile() {
  const stack = useChaos((s) => s.stack);
  const count = useChaos((s) => s.pile.length);
  const gap = useChaos((s) => s.gap);
  if (stack === 'none') return null;
  return (
    <div className="game-chaos-deck">
      <div className="game-chaos-timer" title="Next chaos card">
        {gap && <NextTimer key={gap.until} until={gap.until} total={gap.total} />}
      </div>
      <div className="game-chaos-pile" data-pile title={`Chaos stack: ${count} cards left before it is shuffled again`}>
        {Array.from({ length: Math.min(count || 9, 4) }, (_, i) => (
          <ChaosBack key={i} className="chaos-pile-card" style={{ '--i': i } as CSSProperties} />
        ))}
      </div>
    </div>
  );
}

// Die Leiste läuft einmal durch. Wie weit sie schon ist, wird nur beim Erscheinen
// berechnet, sonst springt sie bei jedem Neuzeichnen nach vorn
function NextTimer({ until, total }: { until: number; total: number }) {
  const [delay] = useState(() => Math.min(0, until - gameDate() - total));
  return <i style={{ animationDuration: `${total}ms`, animationDelay: `${delay}ms` }} />;
}

// Die zwei Plätze für Bonuskarten neben der Hand
// Bonuskarten, die Figuren bewegen
const MOVES = new Set<BonusKind>(['goldenJoker', 'swap']);

export function BonusSlots({ play, onPick }: { play: (move: Move) => void; onPick: () => void }) {
  const bonus = useChaos((s) => s.bonus);
  const stack = useChaos((s) => s.stack);
  const storm = useChaos((s) => s.active?.kind === 'tornado'); // solange er tobt, zieht keiner
  if (stack === 'none' && !bonus.length) return null;
  const use = (b: { id: number; kind: BonusKind }) => {
    onPick();
    void playBonusLive(b, play);
  };
  return (
    <div className="chaos-bonus-slots game-bonus-slots" data-bonus>
      {[0].map((i) => {
        const b = bonus[i];
        return b ? (
          <button key={b.id} type="button" className="chaos-hand-card chaos-bonus-card" disabled={storm && MOVES.has(b.kind)} onClick={() => use(b)} title={`${CHAOS[b.kind].name}: ${CHAOS[b.kind].text}`}>
            <ChaosCard kind={b.kind} />
          </button>
        ) : <span key={`empty${i}`} className="chaos-bonus-empty">bonus</span>;
      })}
    </div>
  );
}
