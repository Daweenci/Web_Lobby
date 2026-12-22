import { useState, type ReactNode } from 'react';
import { Check, Dices, LogOut, Settings, UserPlus, X } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { resolveAvatar } from '@/avatars';
import { Avatar } from '@/components/Avatar';
import { CountBadge } from '@/components/CountBadge';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/field';
import { useT } from '@/i18n';
import { cn } from '@/lib/utils';
import { useStore, type Store } from '@/store';
import { Page, type Friend } from '@/structs';
import { useCheckedInput } from '@/useCheckedInput';

type SidebarProps = {
  open: boolean; // nur auf schmalen Bildschirmen, sonst immer sichtbar
  onClose: () => void;
  activeFriendID: string | null;
  onOpenChat: (friendID: string) => void;
  onOpenProfile: () => void;
  onOpenSettings: () => void;
  onLogout: () => void;
  onAddFriend: (friendName: string) => void;
  onAcceptFriendRequest: (friendID: string, accept: boolean) => void;
  onRemoveFriend: (friendID: string) => void;
  onInviteToLobby: (friendID: string) => void;
  onJoinLobby: (lobbyID: string) => void;
  onDeclineInvite: (lobbyID: string) => void;
};

const iconButton =
  'rounded-md p-1.5 text-muted-foreground transition hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring outline-none';

export function Sidebar({
  open,
  onClose,
  activeFriendID,
  onOpenChat,
  onOpenProfile,
  onOpenSettings,
  onLogout,
  onAddFriend,
  onAcceptFriendRequest,
  onRemoveFriend,
  onInviteToLobby,
  onJoinLobby,
  onDeclineInvite,
}: SidebarProps) {
  const t = useT();
  const { player, lobby, currentPage, pendingFriendRequests, friendsList, pendingInvites, unreadMessages } = useStore(
    useShallow((state: Store) => ({
      player: state.player,
      lobby: state.lobby,
      currentPage: state.currentPage,
      pendingFriendRequests: state.pendingFriendRequests,
      friendsList: state.friendsList,
      pendingInvites: state.pendingInvites,
      unreadMessages: state.unreadMessages,
    }))
  );
  const friendName = useCheckedInput('friendName');
  const inLobby = currentPage === Page.InLobby;

  const sortedFriends = [...friendsList].sort(
    (a, b) => Number(!!unreadMessages[b.id]) - Number(!!unreadMessages[a.id])
      || Number(b.isOnline) - Number(a.isOnline) || a.name.localeCompare(b.name),
  );
  const onlineCount = friendsList.filter((f) => f.isOnline).length;

  return (
    <>
      {open && <div className="fixed inset-0 z-30 bg-black/60 md:hidden" onClick={onClose} />}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 flex w-68 shrink-0 flex-col bg-sidebar transition-[translate,visibility] duration-200 md:visible md:static md:translate-x-0',
          !open && 'invisible -translate-x-full',
        )}
      >
        <div className="flex h-14 shrink-0 items-center gap-2.5 border-b px-4">
          <Dices className="size-6 text-highlight" />
          <span className="text-lg font-extrabold tracking-tight">Web Lobby</span>
        </div>

        <nav className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-3">
          {pendingInvites.length > 0 && (
            <Section title={t('sidebar.invites', { count: pendingInvites.length })}>
              {pendingInvites.map((invite) => (
                <li key={invite.lobbyID} className="flex flex-col gap-2 rounded-md bg-card p-3 text-sm">
                  <span className="break-words">
                    {t('sidebar.invitedYou', { inviter: invite.inviterName, lobby: invite.lobbyName })}
                  </span>
                  <div className="flex gap-2">
                    <Button size="sm" className="flex-1" onClick={() => onJoinLobby(invite.lobbyID)}>{t('common.join')}</Button>
                    <Button size="sm" variant="secondary" className="flex-1" onClick={() => onDeclineInvite(invite.lobbyID)}>
                      {t('common.dismiss')}
                    </Button>
                  </div>
                </li>
              ))}
            </Section>
          )}

          {pendingFriendRequests.length > 0 && (
            <Section title={t('sidebar.friendRequests', { count: pendingFriendRequests.length })}>
              {pendingFriendRequests.map((request) => (
                <li key={request.id} className="flex items-center gap-2.5 px-2 py-1">
                  <Avatar avatar={resolveAvatar(request.id, request.avatar)} name={request.name} className="size-8" />
                  <span className="min-w-0 flex-1 truncate">{request.name}</span>
                  <button
                    onClick={() => onAcceptFriendRequest(request.id, true)}
                    aria-label={t('sidebar.acceptFriend', { name: request.name })}
                    className={cn(iconButton, 'bg-accent hover:text-online')}
                  >
                    <Check className="size-4" />
                  </button>
                  <button
                    onClick={() => onAcceptFriendRequest(request.id, false)}
                    aria-label={t('sidebar.declineFriend', { name: request.name })}
                    className={cn(iconButton, 'bg-accent hover:text-destructive')}
                  >
                    <X className="size-4" />
                  </button>
                </li>
              ))}
            </Section>
          )}

          <Section title={t('sidebar.friends', { count: onlineCount })}>
            {/* Oben, damit das Feld auch bei vielen Freunden sichtbar bleibt */}
            <li className="pb-1.5">
              <form onSubmit={(e) => { e.preventDefault(); friendName.submit(onAddFriend); }} className="flex gap-2">
                <TextField
                  value={friendName.value}
                  error={friendName.error}
                  onChange={friendName.onChange}
                  placeholder={t('sidebar.addFriendPlaceholder')}
                  aria-label={t('sidebar.addFriendPlaceholder')}
                />
                <Button type="submit" size="icon" variant="secondary" aria-label={t('sidebar.sendFriendRequest')}>
                  <UserPlus />
                </Button>
              </form>
            </li>
            {sortedFriends.map((friend) => (
              <FriendRow
                key={friend.id}
                friend={friend}
                active={friend.id === activeFriendID}
                unread={unreadMessages[friend.id] ?? 0}
                canInvite={inLobby && friend.isOnline && !lobby.players?.some((p) => p.id === friend.id)}
                onOpenChat={() => onOpenChat(friend.id)}
                onInvite={() => onInviteToLobby(friend.id)}
                onRemove={() => onRemoveFriend(friend.id)}
              />
            ))}
          </Section>
        </nav>

        <div className="flex shrink-0 items-center gap-1 bg-rail p-2">
          <button
            onClick={onOpenProfile}
            title={t('common.profile')}
            className="flex min-w-0 flex-1 items-center gap-2.5 rounded-md p-1.5 text-left outline-none transition hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Avatar avatar={resolveAvatar(player.id, player.avatar)} name={player.name} />
            <span className="truncate font-semibold">{player.name}</span>
          </button>
          <button onClick={onOpenSettings} aria-label={t('common.settings')} title={t('common.settings')} className={iconButton}>
            <Settings className="size-5" />
          </button>
          <button onClick={onLogout} aria-label={t('common.logout')} title={t('common.logout')} className={iconButton}>
            <LogOut className="size-5" />
          </button>
        </div>
      </aside>
    </>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-1.5 px-2 text-sm font-semibold text-muted-foreground">{title}</h2>
      <ul className="flex flex-col gap-0.5">{children}</ul>
    </section>
  );
}

type FriendRowProps = {
  friend: Friend;
  active: boolean;
  unread: number;
  canInvite: boolean;
  onOpenChat: () => void;
  onInvite: () => void;
  onRemove: () => void;
};

function FriendRow({ friend, active, unread, canInvite, onOpenChat, onInvite, onRemove }: FriendRowProps) {
  const t = useT();
  const [confirmRemove, setConfirmRemove] = useState(false);

  if (confirmRemove) {
    return (
      <li className="flex items-center gap-2 rounded-md bg-card p-2 text-sm">
        <span className="min-w-0 flex-1 break-words">{t('sidebar.removeFriendConfirm', { name: friend.name })}</span>
        <Button size="sm" variant="destructive" onClick={onRemove}>{t('common.remove')}</Button>
        <Button size="sm" variant="ghost" onClick={() => setConfirmRemove(false)}>{t('common.keep')}</Button>
      </li>
    );
  }

  return (
    <li
      className={cn(
        'group flex items-center gap-1 rounded-md pr-1.5 transition hover:bg-accent/60',
        active && 'bg-accent',
      )}
    >
      <button
        onClick={onOpenChat}
        title={t('sidebar.chatWith', { name: friend.name })}
        className="flex min-w-0 flex-1 items-center gap-2.5 rounded-md px-2 py-1.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Avatar avatar={resolveAvatar(friend.id, friend.avatar)} name={friend.name} online={friend.isOnline} className="size-8" />
        <span className={cn('truncate', unread > 0 ? 'font-bold' : !friend.isOnline && 'text-muted-foreground')}>
          {friend.name}
        </span>
        <CountBadge count={unread} label={t('sidebar.unreadMessages')} className="ml-auto" />
      </button>
      <button
        onClick={() => setConfirmRemove(true)}
        aria-label={t('sidebar.removeFriendAria', { name: friend.name })}
        title={t('sidebar.removeFriend')}
        className={cn(iconButton, 'p-1 opacity-0 hover:text-destructive group-hover:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100')}
      >
        <X className="size-4" />
      </button>
      {canInvite && (
        <Button size="sm" className="h-7 px-2.5" onClick={onInvite}>{t('common.invite')}</Button>
      )}
    </li>
  );
}
