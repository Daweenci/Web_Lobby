import React, { useState, useRef, useEffect, useCallback } from 'react';
import { MessageCircle, SendHorizontal } from 'lucide-react';
import type { ChatMessage } from '@/structs';
import { Avatar } from '@/components/Avatar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { useStore, type Store } from '@/store';
import { useShallow } from 'zustand/react/shallow';
import { useGame } from '@/game/gameStore';

export type LobbyChatProps = {
  sendLobbyChatMessage: (content: string) => void;
  startedTyping: () => void;
  stoppedTyping: () => void;
  compact?: boolean; // neben dem Spiel ist weniger Platz
  inGame?: boolean; // der eigene Chat des laufenden Spiels
};

export function LobbyChat({ sendLobbyChatMessage, startedTyping, stoppedTyping, compact = false, inGame = false }: LobbyChatProps) {
  const { lobby, currentPlayer, lobbyChat, allTyping, memberAvatars } = useStore(
    useShallow((state: Store) => ({
      lobby: state.lobby,
      currentPlayer: state.player,
      lobbyChat: state.chatMessages,
      allTyping: state.typingPlayers,
      memberAvatars: state.memberAvatars,
    }))
  );
  const gameChat = useGame((state) => state.chat);
  const chatMessages = inGame ? gameChat : lobbyChat;
  const typingPlayers = allTyping.filter((p) => !!p.inGame === inGame);
  // Auch für Mitglieder, die schon gegangen sind. Nach einem Reload sind die nicht mehr bekannt
  const senderAvatar = (msg: ChatMessage) => memberAvatars[msg.senderID] ?? null;
  const [chatInput, setChatInput] = useState('');
  const chatBottomRef = useRef<HTMLDivElement>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isTypingRef = useRef(false);

  // Scroll to bottom when new messages arrive, not sure wether to keep
  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages]);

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

  const typingText = typingPlayers.length === 0
    ? null
    : typingPlayers.length === 1
      ? `${typingPlayers[0].playerName} is typing...`
      : typingPlayers.length === 2
        ? `${typingPlayers[0].playerName} and ${typingPlayers[1].playerName} are typing...`
        : 'Several people are typing...';

  return (
    <section className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className={cn('flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pt-4', !compact && 'md:px-6')}>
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
            <div key={index} className={cn('flex', compact ? 'gap-2.5 text-sm' : 'gap-3.5', index > 0 && (continued ? 'mt-0.5' : 'mt-4'))}>
              {continued ? (
                <span className={cn('shrink-0', compact ? 'w-8' : 'w-10')} />
              ) : (
                <Avatar avatar={senderAvatar(msg)} name={msg.senderName} className={compact ? 'size-8' : 'size-10'} />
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

      <div className={cn('shrink-0 px-4 pt-2 pb-4', !compact && 'md:px-6')}>
        <p className="h-5 truncate text-xs text-muted-foreground">{typingText}</p>
        <div className="flex gap-2">
          <Input
            type="text"
            value={chatInput}
            onChange={handleChatInput}
            onKeyDown={handleChatKeyDown}
            placeholder={inGame ? 'Message the game' : `Message ${lobby.name}`}
            aria-label="Message"
            className="h-11"
          />
          <Button size="icon" className="size-11" onClick={handleSendMessage} aria-label="Send">
            <SendHorizontal className="size-5" />
          </Button>
        </div>
      </div>
    </section>
  );
}

const BotTag = () => (
  <span className="shrink-0 rounded bg-accent px-1.5 py-0.5 text-[11px] leading-none font-semibold text-muted-foreground">Bot</span>
);
