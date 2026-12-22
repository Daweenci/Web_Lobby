import { Lock } from 'lucide-react';
import { Avatar } from '@/components/Avatar';
import { resolveAvatar } from '@/avatars';
import { useT } from '@/i18n';
import { cn } from '@/lib/utils';
import { SEAT_COLORS } from './colors';
import { useGame } from './gameStore';
import { Sticker } from './Stickers';
import { armOf } from './geometry';
import type { GamePlayer, GameView } from './types';
import { useTimeLeft } from './useTimeLeft';

type SeatCornerProps = {
  view: GameView;
  seat: number;
  player: GamePlayer | undefined;
  onPick?: () => void; // gesetzt, wenn die gewählte Karte einen Gegner braucht
};

// Die Ecke eines Spielers. Auf breiten Bildschirmen liegt sie neben dem Brett, sonst darauf
export function SeatCorner({ view, seat, player, onPick }: SeatCornerProps) {
  const t = useT();
  const s = view.seats[seat];
  const arm = armOf(view, seat);
  const bottom = arm >= 2;
  const right = arm === 1 || arm === 2;
  const refill = useTimeLeft(s.refillAt);
  const locked = useTimeLeft(s.lockedUntil);
  if (!player) return null;

  return (
    <div
      className={cn('game-corner', right ? 'game-corner-right' : 'game-corner-left', bottom ? 'game-corner-bottom' : 'game-corner-top')}
      style={{ '--seat': SEAT_COLORS[seat].main } as React.CSSProperties}
    >
      {onPick && (
        <button className="game-corner-pick" onClick={onPick} aria-label={t('ludo.choosePlayer', { name: player.name })} data-pick-seat={seat} />
      )}
      <div className={cn('game-nameplate', seat === view.you && 'game-nameplate-own')} data-plate={seat}>
        <Avatar
          avatar={player.isBot ? player.avatar : resolveAvatar(player.id, player.avatar)}
          name={player.name} className="size-[2.7em]"
        />
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block truncate font-bold">{seat === view.you ? t('common.you') : player.name}</span>
          <span className="flex h-[1.5em] items-center gap-[0.4em] text-[0.85em] whitespace-nowrap text-white/75">
            {/* Bonuskarte vom Chaos-Stapel: vorne, damit sie nicht wandert, wenn die Hand sich ändert */}
            {s.bonus > 0 && <i className="game-mini-bonus" title={t('ludo.hasBonus')} aria-label={t('ludo.hasBonus')} />}
            {refill > 0 ? (
              <span>{t('ludo.newCardsIn', { n: Math.ceil(refill / 1000) })}</span>
            ) : (
              <>
                <span className="flex" title={s.cards === 1 ? t('ludo.cardsCountOne') : t('ludo.cardsCount', { count: s.cards })}>
                  {Array.from({ length: Math.min(s.cards, 8) }, (_, i) => (
                    <i key={i} className={cn('game-mini-back', locked > 0 && i === 0 && 'game-mini-back-locked')} />
                  ))}
                </span>
                {locked > 0 && <Lock className="size-[1em] text-[#ffd166]" aria-label={t('ludo.cardLocked')} />}
              </>
            )}
          </span>
        </span>
        {s.auto && !player.isBot && <span className="rounded bg-black/40 px-1 text-[0.7em] font-semibold">{t('ludo.away')}</span>}
      </div>
      <SeatEmote seat={seat} />
      {/* Hier deckt sich eine ausgespielte Karte auf, siehe CardShow */}
      <div className="game-stage"><i data-stage={seat} /></div>
    </div>
  );
}

// Das letzte Emote des Platzes ploppt als Sprechblase am Namensschild auf und
// verschwindet von selbst wieder. Ein neues ersetzt das alte sofort. Die Blase hat
// ihren eigenen Streifen, die Bühne darunter bleibt frei.
function SeatEmote({ seat }: { seat: number }) {
  const last = useGame((state) => state.emotes[seat]);
  if (!last) return null;
  return (
    <div key={last.id} className="game-emote">
      <Sticker emote={last.emote} />
    </div>
  );
}
