// MainMenu.tsx
import { Button } from '@/components/ui/button';
import { useState } from 'react';
import { Dices, Eye, Lock, Plus, Users } from 'lucide-react';
import { CreateLobbyModal } from './CreateLobbyModal';
import { JoinPasswordModal } from './JoinPasswordModal';
import { toast } from 'sonner';
import { resolveAvatar } from '@/avatars';
import { Avatar } from '@/components/Avatar';
import { useT } from '@/i18n';
import { cn } from '@/lib/utils';
import { useStore } from '@/store';
import { gameName } from '@/games';
import type { broadcastedLobby, LobbySettings } from '@/structs';

type MainMenuProps = {
  createLobby: (settings: LobbySettings) => void;
  joinLobby: (id: string, joinPassword: string) => void;
  watchGame: (id: string, password: string) => void;
};

const occupiedSeats = (lobby: broadcastedLobby) => (lobby.players?.length ?? 0) + (lobby.bots?.length ?? 0);

export function MainMenu({ createLobby, joinLobby, watchGame }: MainMenuProps) {
  const t = useT();
  const lobbies = useStore((state) => (state.broadcastedLobbies));
  const [showCreateModal, setShowCreateModal] = useState(false);
  // Private Lobbys fragen erst nach dem Passwort, zum Beitreten wie zum Zuschauen
  const [asking, setAsking] = useState<{ id: string; watch: boolean } | null>(null);

  const handleSelect = (lobby: broadcastedLobby) => {
    if (occupiedSeats(lobby) >= lobby.maxPlayers) toast(t('menu.lobbyFull'));
    else if (lobby.isPrivate) setAsking({ id: lobby.id, watch: false });
    else joinLobby(lobby.id, '');
  };
  const handleWatch = (lobby: broadcastedLobby) => {
    if (lobby.isPrivate) setAsking({ id: lobby.id, watch: true });
    else watchGame(lobby.id, '');
  };

  return (
    <>
      <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b px-4 md:px-6">
        <h1 className="text-lg font-bold">{t('menu.lobbies')}</h1>
        <Button onClick={() => setShowCreateModal(true)}><Plus /> {t('menu.createLobby')}</Button>
      </header>

      <div className="flex-1 overflow-y-auto p-4 md:p-6">
        {lobbies.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
            <Dices className="size-14 text-muted-foreground" strokeWidth={1.5} />
            <p className="text-xl font-bold">{t('menu.emptyTitle')}</p>
            <p className="text-muted-foreground">{t('menu.emptySub')}</p>
          </div>
        ) : (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(min(19rem,100%),1fr))] gap-4">
            {lobbies.map((lobby) => (
              <LobbyCard key={lobby.id} lobby={lobby} onJoin={() => handleSelect(lobby)} onWatch={() => handleWatch(lobby)} />
            ))}
          </div>
        )}
      </div>

      {showCreateModal && (
        <CreateLobbyModal onClose={() => setShowCreateModal(false)} onCreateLobby={createLobby} />
      )}
      {asking && (
        <JoinPasswordModal
          onClose={() => setAsking(null)}
          submitLabel={asking.watch ? t('common.watch') : t('common.join')}
          onJoinLobby={(password) => (asking.watch ? watchGame : joinLobby)(asking.id, password)}
        />
      )}
    </>
  );
}

function LobbyCard({ lobby, onJoin, onWatch }: { lobby: broadcastedLobby; onJoin: () => void; onWatch: () => void }) {
  const t = useT();
  const occupied = occupiedSeats(lobby);
  const isFull = occupied >= lobby.maxPlayers;
  const host = lobby.players?.find((p) => p.id === lobby.adminID)?.name;
  // Während eines Spiels zeigen die Plätze, wer gerade spielt
  const members = lobby.playing && lobby.matchPlayers ? lobby.matchPlayers : [
    ...(lobby.players ?? []),
    ...(lobby.bots ?? []),
  ];
  const seats = lobby.playing ? members.length : lobby.maxPlayers;
  const button = 'flex h-9 w-full items-center justify-center gap-1.5 rounded-md text-sm font-semibold transition outline-none focus-visible:ring-2 focus-visible:ring-ring';

  const content = (
    <>
      <span className="flex w-full items-start gap-3 px-4 pt-3.5 pb-3">
        <span className="min-w-0 flex-1 leading-snug">
          <span className="flex items-center gap-1.5 text-base font-bold">
            <span className="truncate">{lobby.name}</span>
            {lobby.isPrivate && <Lock className="size-3.5 shrink-0 text-highlight" aria-label={t('common.private')} />}
          </span>
          {lobby.playing ? (
            <span className="flex items-center gap-1.5 truncate text-sm font-semibold text-online">
              <span className="size-2 shrink-0 animate-pulse rounded-full bg-online" />
              {t('menu.playingGame', { game: gameName(lobby.game, t) })}
            </span>
          ) : host && <span className="block truncate text-sm text-muted-foreground">{t('menu.hostedBy', { host })}</span>}
        </span>
        <span className="flex shrink-0 items-center gap-1.5 text-sm font-semibold tabular-nums text-muted-foreground" title={t('menu.lobbyMembers')}>
          <Users className="size-4" /> {occupied}/{lobby.maxPlayers}
        </span>
      </span>

      <span className="grid w-full grow grid-cols-2 gap-1.5 px-4">
        {Array.from({ length: seats }, (_, i) => {
          const member = members[i];
          return member ? (
            <span key={member.id} className="flex min-w-0 items-center gap-2 rounded-md bg-accent px-2 py-1.5">
              <Avatar avatar={resolveAvatar(member.id, member.avatar)} name={member.name} className="size-7" />
              <span className="truncate text-sm font-medium">{member.name}</span>
            </span>
          ) : (
            <span key={i} className="flex items-center gap-2 rounded-md border border-dashed px-2 py-1.5 text-sm text-muted-foreground">
              <span className="flex size-7 shrink-0 items-center justify-center"><Plus className="size-4" /></span>
              {t('common.free')}
            </span>
          );
        })}
      </span>
    </>
  );

  // Läuft ein Spiel, kann man von außen zuschauen oder beitreten und als Mitglied zuschauen
  if (lobby.playing) {
    return (
      <div className="flex flex-col overflow-hidden rounded-xl border bg-card text-left">
        {content}
        <span className="flex w-full gap-2 p-4 pt-3">
          <button onClick={onWatch} className={cn(button, 'bg-primary/15 text-soft-foreground hover:bg-primary hover:text-primary-foreground')}>
            <Eye className="size-4" /> {t('common.view')}
          </button>
          <button
            onClick={onJoin}
            disabled={isFull}
            className={cn(button, isFull ? 'text-muted-foreground' : 'bg-accent hover:bg-primary hover:text-primary-foreground')}
            title={isFull ? undefined : t('menu.joinWatchHint')}
          >
            {isFull ? t('common.full') : t('common.join')}
          </button>
        </span>
      </div>
    );
  }

  return (
    <button
      onClick={onJoin}
      className="group flex flex-col overflow-hidden rounded-xl border bg-card text-left outline-none transition hover:border-primary/60 focus-visible:ring-2 focus-visible:ring-ring"
    >
      {content}
      <span className="w-full p-4 pt-3">
        <span
          className={cn(
            'flex h-9 w-full items-center justify-center rounded-md text-sm font-semibold transition',
            isFull
              ? 'text-muted-foreground'
              : 'bg-primary/15 text-soft-foreground group-hover:bg-primary group-hover:text-primary-foreground',
          )}
        >
          {isFull ? t('common.full') : lobby.isPrivate ? t('menu.joinWithPassword') : t('common.join')}
        </span>
      </span>
    </button>
  );
}
