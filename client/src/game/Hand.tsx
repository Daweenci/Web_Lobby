import { useEffect } from 'react';
import { Lock, RefreshCw } from 'lucide-react';
import { cn } from '@/lib/utils';
import { cardInfo } from './cards';
import { SEAT_COLORS } from './colors';
import { Card, CardBack, EchoOf } from './GameCard';
import type { CardKind, GamePlayer, GameView, HandCard } from './types';
import { useTimeLeft } from './useTimeLeft';

type HandProps = {
  view: GameView;
  players: GamePlayer[];
  selected: number | null;
  onSelect: (card: HandCard) => void;
  onNewHand: () => void;
};

const HAND_SIZE = 6;

export function Hand({ view, players, selected, onSelect, onNewHand }: HandProps) {
  const own = view.seats[view.you];
  const refill = useTimeLeft(own.refillAt);
  const waiting = own.refillAt > 0;

  // Karten auch mit 1 bis 9, in der Reihenfolge der Hand
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.ctrlKey || e.metaKey || e.altKey) return;
      const card = view.hand[Number(e.key) - 1];
      if (card) onSelect(card);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [view.hand, onSelect]);

  return (
    <div className="game-hand-row">
      <div className="game-hand">
        {waiting && view.hand.length === 0 ? (
          <>
            {Array.from({ length: HAND_SIZE }, (_, i) => (
              <span
                key={i} className="game-hand-slot"
                style={{ opacity: refill < (view.refillMs * (HAND_SIZE - i)) / HAND_SIZE ? 1 : 0.25 }}
              >
                <CardBack />
              </span>
            ))}
            <span className="game-hand-wait">New cards in {Math.max(1, Math.ceil(refill / 1000))}</span>
          </>
        ) : (
          view.hand.map((card, i) => (
            <HandSlot
              key={card.id} card={card} echo={card.kind === 'echo' ? view.last : ''} tilt={i - (view.hand.length - 1) / 2}
              selected={selected === card.id}
              owner={card.from === view.you ? undefined : { name: players[card.from]?.name ?? '', color: SEAT_COLORS[card.from].main }}
              onSelect={() => onSelect(card)}
            />
          ))
        )}
      </div>
      <div className="game-hand-side">
        <span className="game-draw" title="Cards left in your deck">
          <CardBack />
          <b>{view.draw}</b>
        </span>
        <button
          type="button" className="game-new-hand" disabled={waiting} onClick={onNewHand}
          title="Throw your whole hand away. New cards come after the usual pause"
        >
          <RefreshCw aria-hidden /> New hand
        </button>
      </div>
    </div>
  );
}

type HandSlotProps = {
  card: HandCard;
  tilt: number;
  selected: boolean;
  owner?: { name: string; color: string }; // nur bei gestohlenen Karten
  echo: CardKind | '';
  onSelect: () => void;
};

function HandSlot({ card, tilt, selected, owner, echo, onSelect }: HandSlotProps) {
  const locked = useTimeLeft(card.lockedUntil);
  const { name, text } = cardInfo(card.kind);
  return (
    <span
      className={cn('game-hand-slot', owner && 'game-hand-slot-stolen', selected && 'game-hand-slot-selected')}
      style={{ '--tilt': tilt } as React.CSSProperties}
    >
      <button
        onClick={onSelect} disabled={locked > 0} title={text || undefined}
        aria-label={name} aria-pressed={selected} data-card={card.kind} data-card-id={card.id}
      >
        <Card kind={card.kind}>
          {echo && <EchoOf kind={echo} />}
          {owner && <span className="game-card-owner" style={{ background: owner.color }}>from {owner.name}</span>}
          {locked > 0 && (
            <span className="game-card-lock">
              <Lock strokeWidth={2.5} />
              <b>{Math.ceil(locked / 1000)}</b>
            </span>
          )}
        </Card>
      </button>
    </span>
  );
}
