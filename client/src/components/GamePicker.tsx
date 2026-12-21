import { useState } from 'react';
import { Check, ChevronRight, KeyRound } from 'lucide-react';
import { cn } from '@/lib/utils';
import { GAMES, gameInfo, type GameInfo } from '@/games';
import { Modal } from '@/components/ui/modal';
import { GameThumb } from './GameThumb';

type GamePickerProps = {
  selected: string;
  canChoose: boolean; // nur der Admin wählt, alle anderen sehen die Auswahl
  onSelect: (game: string) => void;
};

// In der Lobby steht nur das gewählte Spiel. Der Admin öffnet mit einem Klick die Liste.
export function GamePicker({ selected, canChoose, onSelect }: GamePickerProps) {
  const [open, setOpen] = useState(false);
  const current = gameInfo(selected);
  return (
    <div>
      <h2 className="mb-1.5 px-2 text-sm font-semibold text-muted-foreground">Game</h2>
      <GameTile
        game={current}
        onClick={canChoose ? () => setOpen(true) : undefined}
        title={canChoose ? 'Choose a game' : undefined}
        trailing={canChoose && <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />}
      />
      {open && (
        <Modal title="Choose a game" onClose={() => setOpen(false)} className="max-w-lg">
          <div role="radiogroup" aria-label="Games" className="flex flex-col gap-2">
            {GAMES.map((game) => {
              const active = game.id === current.id;
              return (
                <GameTile
                  key={game.id} game={game} large role="radio" checked={active}
                  trailing={game.soon
                    ? <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">Coming soon</span>
                    : active && <Check className="size-5 shrink-0 text-primary" aria-hidden />}
                  disabled={game.soon}
                  onClick={() => {
                    if (!active) onSelect(game.id);
                    setOpen(false);
                  }}
                />
              );
            })}
            <p className="pt-1 text-center text-sm text-muted-foreground">More games are coming</p>
          </div>
        </Modal>
      )}
    </div>
  );
}

type GameTileProps = {
  game: GameInfo;
  large?: boolean;
  role?: 'radio';
  checked?: boolean;
  title?: string;
  trailing?: React.ReactNode;
  disabled?: boolean;
  onClick?: () => void;
};

function GameTile({ game, large, role, checked, title, trailing, disabled, onClick }: GameTileProps) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      {...(onClick ? { type: 'button' as const, onClick, disabled } : {})}
      role={role}
      aria-checked={role ? checked : undefined}
      title={title}
      data-game={game.id}
      className={cn(
        'flex w-full items-center gap-3 rounded-lg border bg-card p-2 text-left',
        checked && 'border-primary/70 ring-1 ring-primary/40',
        onClick && !disabled && 'cursor-pointer transition-colors hover:bg-accent',
        disabled && 'opacity-55',
        large && 'gap-4 p-3',
      )}
    >
      <GameThumb game={game.id} className={cn('shrink-0 drop-shadow-md', large ? 'size-24' : 'size-16')} />
      <span className="min-w-0 flex-1 leading-tight">
        <span className="flex flex-wrap items-center gap-1.5">
          <span className={cn('font-semibold', large && 'text-lg')}>{game.name}</span>
          {game.keyForBots && (
            <span className="inline-flex items-center gap-1 rounded-full bg-primary/15 px-2 py-0.5 text-[10.5px] font-semibold text-highlight">
              <KeyRound className="size-3 shrink-0" aria-hidden />
              Key required for bots
            </span>
          )}
        </span>
        <span className="block text-xs text-muted-foreground">{game.minPlayers === game.maxPlayers ? game.minPlayers : `${game.minPlayers} to ${game.maxPlayers}`} players</span>
        <span className={cn('mt-1 block text-xs text-muted-foreground', large && 'text-sm')}>{game.description}</span>
      </span>
      {trailing}
    </Tag>
  );
}
