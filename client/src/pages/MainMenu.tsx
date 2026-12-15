// MainMenu.tsx
import { Button } from '@/components/ui/button';
import { useState } from 'react';
import { Dices, Lock, Plus, Users } from 'lucide-react';
import { CreateLobbyModal } from './CreateLobbyModal';
import { JoinPasswordModal } from './JoinPasswordModal';
import { toast } from 'sonner';
import { resolveAvatar } from '@/avatars';
import { Avatar } from '@/components/Avatar';
import { cn } from '@/lib/utils';
import { useStore } from '@/store';
import type { broadcastedLobby, LobbySettings } from '@/structs';

type MainMenuProps = {
  createLobby: (settings: LobbySettings) => void;
  joinLobby: (id: string, joinPassword: string) => void;
};

const occupiedSeats = (lobby: broadcastedLobby) => (lobby.players?.length ?? 0) + (lobby.bots?.length ?? 0);

export function MainMenu({ createLobby, joinLobby }: MainMenuProps) {
  const lobbies = useStore((state) => (state.broadcastedLobbies));
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [selectedLobbyId, setSelectedLobbyId] = useState<string | null>(null);

  const handleSelect = (lobby: broadcastedLobby) => {
    if (occupiedSeats(lobby) >= lobby.maxPlayers) toast('This lobby is full!');
    else if (lobby.isPrivate) setSelectedLobbyId(lobby.id);
    else joinLobby(lobby.id, '');
  };

  return (
    <>
      <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b px-4 md:px-6">
        <h1 className="text-lg font-bold">Lobbies</h1>
        <Button onClick={() => setShowCreateModal(true)}><Plus /> Create lobby</Button>
      </header>

      <div className="flex-1 overflow-y-auto p-4 md:p-6">
        {lobbies.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
            <Dices className="size-14 text-muted-foreground" strokeWidth={1.5} />
            <p className="text-xl font-bold">Nobody is playing yet</p>
            <p className="text-muted-foreground">Open a lobby, then invite friends or fill the seats with bots.</p>
          </div>
        ) : (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(min(19rem,100%),1fr))] gap-4">
            {lobbies.map((lobby) => (
              <LobbyCard key={lobby.id} lobby={lobby} onSelect={() => handleSelect(lobby)} />
            ))}
          </div>
        )}
      </div>

      {showCreateModal && (
        <CreateLobbyModal onClose={() => setShowCreateModal(false)} onCreateLobby={createLobby} />
      )}
      {selectedLobbyId && (
        <JoinPasswordModal
          onClose={() => setSelectedLobbyId(null)}
          onJoinLobby={(password) => joinLobby(selectedLobbyId, password)}
        />
      )}
    </>
  );
}

function LobbyCard({ lobby, onSelect }: { lobby: broadcastedLobby; onSelect: () => void }) {
  const occupied = occupiedSeats(lobby);
  const isFull = occupied >= lobby.maxPlayers;
  const host = lobby.players?.find((p) => p.id === lobby.adminID)?.name;
  const members = [
    ...(lobby.players ?? []).map((p) => ({ ...p, avatar: resolveAvatar(p.id, p.avatar) })),
    ...(lobby.bots ?? []),
  ];

  return (
    <button
      onClick={onSelect}
      className="group flex flex-col overflow-hidden rounded-xl border bg-card text-left outline-none transition hover:border-primary/60 focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span className="flex w-full items-start gap-3 px-4 pt-3.5 pb-3">
        <span className="min-w-0 flex-1 leading-snug">
          <span className="flex items-center gap-1.5 text-base font-bold">
            <span className="truncate">{lobby.name}</span>
            {lobby.isPrivate && <Lock className="size-3.5 shrink-0 text-highlight" aria-label="Private" />}
          </span>
          {host && <span className="block truncate text-sm text-muted-foreground">Hosted by {host}</span>}
        </span>
        <span className="flex shrink-0 items-center gap-1.5 text-sm font-semibold tabular-nums text-muted-foreground">
          <Users className="size-4" /> {occupied}/{lobby.maxPlayers}
        </span>
      </span>

      <span className="grid w-full grow grid-cols-2 gap-1.5 px-4">
        {Array.from({ length: lobby.maxPlayers }, (_, i) => {
          const member = members[i];
          return member ? (
            <span key={member.id} className="flex min-w-0 items-center gap-2 rounded-md bg-accent px-2 py-1.5">
              <Avatar avatar={member.avatar} name={member.name} className="size-7" />
              <span className="truncate text-sm font-medium">{member.name}</span>
            </span>
          ) : (
            <span key={i} className="flex items-center gap-2 rounded-md border border-dashed px-2 py-1.5 text-sm text-muted-foreground">
              <span className="flex size-7 shrink-0 items-center justify-center"><Plus className="size-4" /></span>
              Free
            </span>
          );
        })}
      </span>

      <span className="w-full p-4 pt-3">
        <span
          className={cn(
            'flex h-9 w-full items-center justify-center rounded-md text-sm font-semibold transition',
            isFull
              ? 'text-muted-foreground'
              : 'bg-primary/15 text-soft-foreground group-hover:bg-primary group-hover:text-primary-foreground',
          )}
        >
          {isFull ? 'Full' : lobby.playing ? 'Join and watch' : lobby.isPrivate ? 'Join with password' : 'Join'}
        </span>
      </span>
    </button>
  );
}
