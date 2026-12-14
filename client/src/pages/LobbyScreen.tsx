import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Bot, Check, Crown, DoorOpen, LoaderCircle, Lock, MessageCircle, Play, SendHorizontal, Settings, SlidersHorizontal, X,
} from 'lucide-react';
import type { ChatMessage, CustomBotConfig, LobbyPlayer, LobbySettings } from '@/structs';
import { resolveAvatar } from '@/avatars';
import { Avatar } from '@/components/Avatar';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { useStore, type Store } from '@/store';
import { useShallow } from 'zustand/react/shallow';
import { CustomBotModal } from '@/components/CustomBotModal';
import { LobbyForm } from '@/components/LobbyForm';
import { Modal } from '@/components/ui/modal';

type LobbyScreenProps = {
  startGame: () => void;
  cancelGame: () => void;
  leaveLobby: () => void;
  addBotToLobby: () => void;
  removeBotFromLobby: (botID: string) => void;
  sendLobbyChatMessage: (content: string) => void;
  startedTyping: () => void;
  stoppedTyping: () => void;
  createCustomBot: (cfg: CustomBotConfig) => void;
  shareApiKey: (enabled: boolean) => void;
  updateLobby: (settings: LobbySettings) => boolean;
  kickPlayer: (playerID: string) => void;
  transferAdmin: (playerID: string) => void;
};

export function LobbyScreen({
  startGame,
  cancelGame,
  leaveLobby,
  addBotToLobby,
  removeBotFromLobby,
  sendLobbyChatMessage,
  startedTyping,
  stoppedTyping,
  createCustomBot,
  shareApiKey,
  updateLobby,
  kickPlayer,
  transferAdmin,
}: LobbyScreenProps) {
  const { lobby, currentPlayer, chatMessages, typingPlayers, botCreating, memberAvatars, hasApiKey } = useStore(
    useShallow((state: Store) => ({
      lobby: state.lobby,
      currentPlayer: state.player,
      chatMessages: state.chatMessages,
      typingPlayers: state.typingPlayers,
      botCreating: state.botCreating,
      memberAvatars: state.memberAvatars,
      hasApiKey: state.hasApiKey,
    }))
  );
  // Der Server kennt den Bereit-Status, ein eigener State würde nach einem Lobby-Wechsel falsch sein
  const isReady = (id: string) => lobby.gameStart?.some((p) => p.playerID === id) ?? false;
  const gameStarting = isReady(currentPlayer.id);
  const isAdmin = lobby.adminID === currentPlayer.id;
  const adminName = lobby.players?.find((p) => p.id === lobby.adminID)?.name;
  // Auch für Mitglieder, die schon gegangen sind. Nach einem Reload sind die nicht mehr bekannt
  const senderAvatar = (msg: ChatMessage) => memberAvatars[msg.senderID] ?? null;
  const [chatInput, setChatInput] = useState('');
  const chatBottomRef = useRef<HTMLDivElement>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isTypingRef = useRef(false);
  const [showCustomBot, setShowCustomBot] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  // Scroll to bottom when new messages arrive, not sure wether to keep
  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages]);

  const handleToggleGameStart = () => {
    if (gameStarting) {
      cancelGame();
    } else {
      startGame();
    }
  };

  const handleSendMessage = () => {
    const trimmed = chatInput.trim();
    if (!trimmed) return;
    sendLobbyChatMessage(trimmed);
    setChatInput('');
    // Clear typing state immediately on send
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    if (isTypingRef.current) {
      stoppedTyping();
      isTypingRef.current = false;
    }
  };

  const handleChatKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') handleSendMessage();
  };

  const handleChatInput = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setChatInput(e.target.value);

    // Send startedTyping if not already typing
    if (!isTypingRef.current) {
      startedTyping();
      isTypingRef.current = true;
    }

    // Reset the debounce timer
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      stoppedTyping();
      isTypingRef.current = false;
    }, 3000);
  }, [startedTyping, stoppedTyping]);

  // Clean up typing timer on unmount
  useEffect(() => {
    return () => {
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    };
  }, []);

  const totalOccupied = (lobby.players?.length ?? 0) + (lobby.bots?.length ?? 0);

  const typingText = typingPlayers.length === 0
    ? null
    : typingPlayers.length === 1
      ? `${typingPlayers[0].playerName} is typing...`
      : typingPlayers.length === 2
        ? `${typingPlayers[0].playerName} and ${typingPlayers[1].playerName} are typing...`
        : 'Several people are typing...';

  return (
    <>
      <header className="flex min-h-14 shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-b px-4 py-2 md:px-6">
        <div className="min-w-0 flex-1">
          <h1 className="flex items-center gap-2 text-lg font-bold">
            <span className="truncate">{lobby.name}</span>
            {lobby.isPrivate && <Lock className="size-4 shrink-0 text-highlight" aria-label="Private" />}
          </h1>
        </div>
        {isAdmin && (
          <Button variant="ghost" onClick={() => setShowSettings(true)} aria-label="Lobby settings" title="Lobby settings">
            <Settings /> <span className="max-sm:hidden">Lobby settings</span>
          </Button>
        )}
        <Button variant="ghost" onClick={leaveLobby}><DoorOpen /> Leave</Button>
        <Button variant={gameStarting ? 'soft' : 'default'} onClick={handleToggleGameStart}>
          {gameStarting ? <X /> : <Play />}
          {gameStarting ? 'Cancel start' : 'Start game'} ({lobby.gameStart?.length ?? 0}/{lobby.maxPlayers})
        </Button>
      </header>

      <div className="flex min-h-0 flex-1 flex-col-reverse lg:flex-row">
        {/* Chat */}
        <section className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pt-4 md:px-6">
            {chatMessages.length === 0 && (
              <div className="m-auto flex flex-col items-center gap-2 text-center text-muted-foreground">
                <MessageCircle className="size-10" strokeWidth={1.5} />
                <p>No messages yet. Say hi!</p>
              </div>
            )}
            {chatMessages.map((msg, index) => {
              // Mehrere Nachrichten hintereinander stehen unter einem Namen
              const continued = index > 0 && chatMessages[index - 1].senderID === msg.senderID;
              const own = msg.senderID === currentPlayer.id;
              return (
                <div key={index} className={cn('flex gap-3.5', index > 0 && (continued ? 'mt-0.5' : 'mt-4'))}>
                  {continued ? (
                    <span className="w-10 shrink-0" />
                  ) : (
                    <Avatar avatar={senderAvatar(msg)} name={msg.senderName} className="size-10" />
                  )}
                  <div className="min-w-0 flex-1">
                    {!continued && (
                      <p className="flex items-center gap-1.5 leading-snug">
                        <span className={cn('truncate font-semibold', own && 'text-highlight')}>{msg.senderName}</span>
                        {msg.isBot && <BotTag />}
                      </p>
                    )}
                    <p className="leading-snug break-words text-foreground/90">{msg.content}</p>
                  </div>
                </div>
              );
            })}
            <div ref={chatBottomRef} />
          </div>

          <div className="shrink-0 px-4 pt-2 pb-4 md:px-6">
            <p className="h-5 truncate text-xs text-muted-foreground">{typingText}</p>
            <div className="flex gap-2">
              <Input
                type="text"
                value={chatInput}
                onChange={handleChatInput}
                onKeyDown={handleChatKeyDown}
                placeholder={`Message ${lobby.name}`}
                aria-label="Message"
                className="h-11"
              />
              <Button size="icon" className="size-11" onClick={handleSendMessage} aria-label="Send">
                <SendHorizontal className="size-5" />
              </Button>
            </div>
          </div>
        </section>

        {/* Mitspieler */}
        <aside className="flex max-h-[45%] shrink-0 flex-col gap-5 overflow-y-auto bg-sidebar p-3 lg:max-h-none lg:w-72">
          <div>
            <h2 className="mb-1.5 px-2 text-sm font-semibold text-muted-foreground">
              Players ({totalOccupied}/{lobby.maxPlayers})
            </h2>
            <ul className="flex flex-col gap-0.5">
              {lobby.players?.map((player) => (
                <PlayerRow
                  key={player.id}
                  player={player}
                  isAdmin={player.id === lobby.adminID}
                  ready={isReady(player.id)}
                  canManage={isAdmin && player.id !== currentPlayer.id}
                  onMakeAdmin={() => transferAdmin(player.id)}
                  onKick={() => kickPlayer(player.id)}
                />
              ))}
              {lobby.bots?.map((bot) => (
                <li key={bot.id} className="flex items-center gap-3 rounded-md px-2 py-1.5">
                  <Avatar avatar={bot.avatar} name={bot.name} />
                  <div className="min-w-0 flex-1 leading-tight">
                    <p className="truncate font-medium">{bot.name}</p>
                    <MemberStatus ready={isReady(bot.id)} prefix="Bot · " />
                  </div>
                  <button
                    onClick={() => removeBotFromLobby(bot.id)}
                    className={cn(rowButton, 'hover:text-destructive')}
                    title="Remove bot"
                    aria-label={`Remove ${bot.name}`}
                  >
                    <X className="size-4" />
                  </button>
                </li>
              ))}
              {Array.from({ length: Math.max(0, lobby.maxPlayers - totalOccupied) }, (_, i) => (
                <li key={`free-${i}`} className="flex items-center gap-3 px-2 py-1.5 text-muted-foreground">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full border-2 border-dashed border-muted-foreground/40">
                    {botCreating && i === 0 && <LoaderCircle className="size-5 animate-spin" />}
                  </span>
                  {botCreating && i === 0 ? 'Adding bot...' : 'Free seat'}
                </li>
              ))}
            </ul>
          </div>

          {totalOccupied < lobby.maxPlayers && (
            <div className="flex gap-2 px-2">
              <Button size="sm" variant="secondary" className="flex-1" disabled={botCreating} onClick={addBotToLobby}>
                <Bot /> Random bot
              </Button>
              <Button size="sm" variant="secondary" className="flex-1" disabled={botCreating} onClick={() => setShowCustomBot(true)}>
                <SlidersHorizontal /> Custom bot
              </Button>
            </div>
          )}

          {/* Wessen Gemini-Key die Bots bezahlt */}
          <div className="flex flex-col gap-2 px-2 text-sm text-muted-foreground">
            {isAdmin && (
              <Label className="cursor-pointer leading-snug text-foreground">
                <Checkbox
                  checked={lobby.shareAdminKey}
                  disabled={!hasApiKey && !lobby.shareAdminKey}
                title={hasApiKey ? undefined : 'Add your Gemini API key in the settings first'}
                  onCheckedChange={(checked) => shareApiKey(checked === true)}
                />
                Let everyone use my API key
              </Label>
            )}
            {lobby.shareAdminKey ? (
              <p>Bot replies use {isAdmin ? 'your' : `${adminName}'s`} API key for everyone.</p>
            ) : hasApiKey ? (
              <p>Bots answer your messages with your API key.</p>
            ) : (
              <p className="text-highlight">
                Bots won't answer you yet. Add your Gemini API key in the settings
                {isAdmin ? ', then you can also share it with everyone here.' : `, or ask ${adminName} to share theirs.`}
              </p>
            )}
          </div>
        </aside>
      </div>

      {showCustomBot && (
        <CustomBotModal onClose={() => setShowCustomBot(false)} onCreate={createCustomBot} />
      )}
      {showSettings && isAdmin && (
        <Modal title="Lobby settings" onClose={() => setShowSettings(false)}>
          <LobbyForm
            initial={lobby}
            occupiedSeats={totalOccupied}
            hasPassword={lobby.isPrivate}
            submitLabel="Save"
            onCancel={() => setShowSettings(false)}
            onSubmit={(settings) => { if (updateLobby(settings)) setShowSettings(false); }}
          />
        </Modal>
      )}
    </>
  );
}

const BotTag = () => (
  <span className="shrink-0 rounded bg-accent px-1.5 py-0.5 text-[11px] leading-none font-semibold text-muted-foreground">Bot</span>
);

const rowButton = 'rounded-md p-1 text-muted-foreground transition hover:bg-accent';

function MemberStatus({ ready, prefix = '' }: { ready: boolean; prefix?: string }) {
  return (
    <p className="flex items-center text-xs whitespace-pre text-muted-foreground">
      {prefix}
      {ready ? (
        <span className="flex items-center gap-1 font-semibold text-online"><Check className="size-3.5" strokeWidth={3} /> Ready</span>
      ) : 'Not ready'}
    </p>
  );
}

type PlayerRowProps = {
  player: LobbyPlayer;
  isAdmin: boolean;
  ready: boolean;
  canManage: boolean; // der eigene Spieler ist Admin und das ist jemand anderes
  onMakeAdmin: () => void;
  onKick: () => void;
};

function PlayerRow({ player, isAdmin, ready, canManage, onMakeAdmin, onKick }: PlayerRowProps) {
  const [confirm, setConfirm] = useState<'admin' | 'kick' | null>(null);

  if (canManage && confirm) {
    return (
      <li className="flex flex-col gap-2 rounded-md bg-card p-2.5 text-sm">
        <span className="break-words">
          {confirm === 'kick' ? `Kick ${player.name}?` : `Make ${player.name} the admin? You lose the role.`}
        </span>
        <div className="flex gap-2">
          {confirm === 'kick' ? (
            <Button size="sm" variant="destructive" className="flex-1" onClick={onKick}>Kick</Button>
          ) : (
            <Button size="sm" className="flex-1" onClick={() => { onMakeAdmin(); setConfirm(null); }}>Make admin</Button>
          )}
          <Button size="sm" variant="soft" className="flex-1" onClick={() => setConfirm(null)}>Cancel</Button>
        </div>
      </li>
    );
  }

  return (
    <li className="flex items-center gap-3 rounded-md px-2 py-1.5">
      <Avatar avatar={resolveAvatar(player.id, player.avatar)} name={player.name} online={player.connected} />
      <div className="min-w-0 flex-1 leading-tight">
        <p className="flex items-center gap-1.5">
          <span className="truncate font-medium">{player.name}</span>
          {isAdmin && <Crown className="size-4 shrink-0 text-highlight" aria-label="Admin" />}
        </p>
        {player.connected ? <MemberStatus ready={ready} /> : <p className="text-xs text-highlight">Reconnecting...</p>}
      </div>
      {canManage && (
        <div className="flex">
          <button
            onClick={() => setConfirm('admin')}
            className={cn(rowButton, 'hover:text-highlight')}
            title="Make admin"
            aria-label={`Make ${player.name} admin`}
          >
            <Crown className="size-4" />
          </button>
          <button
            onClick={() => setConfirm('kick')}
            className={cn(rowButton, 'hover:text-destructive')}
            title="Kick player"
            aria-label={`Kick ${player.name}`}
          >
            <X className="size-4" />
          </button>
        </div>
      )}
    </li>
  );
}
