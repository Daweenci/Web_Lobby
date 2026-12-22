import { Trophy } from 'lucide-react';
import { Avatar } from '@/components/Avatar';
import { Button } from '@/components/ui/button';
import { resolveAvatar } from '@/avatars';
import { useT } from '@/i18n';
import { cn } from '@/lib/utils';
import { SEAT_COLORS } from './colors';
import { useGame } from './gameStore';
import type { GamePlayer, GameView } from './types';

const HEAD = 'pb-1 pl-3 text-right font-medium whitespace-nowrap';

export function Result({ view, players }: { view: GameView; players: GamePlayer[] }) {
  const t = useT();
  const reset = useGame((state) => state.reset);
  const watching = useGame((state) => state.watching !== null);
  const inGoal = (seat: number) => view.seats[seat].figures.filter((f) => f.pos >= view.lap).length;

  return (
    <div className="game-result" role="dialog" aria-modal="true" aria-label={t('ludo.resultAria')}>
      <div className="game-confetti" aria-hidden>
        {Array.from({ length: 36 }, (_, i) => (
          <i
            key={i}
            style={{
              left: `${(i * 37) % 100}%`, background: SEAT_COLORS[i % 4].main,
              animationDelay: `${(i % 12) * 0.16}s`, animationDuration: `${2.4 + (i % 5) * 0.35}s`,
            }}
          />
        ))}
      </div>
      <div className="game-result-box">
        <Trophy className="mx-auto size-12 text-[#f3c65a]" />
        <h2 className="mt-2 text-center text-2xl font-extrabold break-words text-balance">
          {view.winner === view.you ? t('common.youWon') : t('common.playerWon', { name: players[view.winner]?.name ?? t('common.someone') })}
        </h2>
        <table className="mt-5 w-full text-sm">
          <thead className="text-xs text-muted-foreground">
            <tr>
              <th className="pb-1 text-left font-medium" colSpan={2}>{t('common.player')}</th>
              <th className={HEAD}>{t('ludo.inGoal')}</th><th className={HEAD}>{t('ludo.captures')}</th><th className={HEAD}>{t('ludo.cards')}</th>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {view.ranking.map((seat, i) => {
              const player = players[seat];
              if (!player) return null;
              return (
                <tr key={seat} className={cn('border-t', seat === view.you && 'font-bold')}>
                  <td className="w-6 py-2 text-muted-foreground">{i + 1}</td>
                  <td className="max-w-36 py-2">
                    <span className="flex items-center gap-2">
                      <Avatar
                        avatar={player.isBot ? player.avatar : resolveAvatar(player.id, player.avatar)}
                        name={player.name} className="size-7"
                      />
                      <span className="truncate">{player.name}</span>
                    </span>
                  </td>
                  <td className="text-right">{inGoal(seat)}</td>
                  <td className="text-right">{view.seats[seat].captures}</td>
                  <td className="text-right">{view.seats[seat].played}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <Button size="lg" className="mt-6 w-full" autoFocus onClick={reset}>{watching ? t('common.backToLobbies') : t('common.backToLobby')}</Button>
      </div>
    </div>
  );
}
