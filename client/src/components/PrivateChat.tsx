import { Fragment, useCallback, useState, useRef, useEffect } from 'react';
import { LoaderCircle, SendHorizontal, X } from 'lucide-react';
import { resolveAvatar } from '@/avatars';
import { Avatar } from '@/components/Avatar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useLanguage, useT } from '@/i18n';
import { cn } from '@/lib/utils';
import { useStore } from '@/store';
import type { Friend } from '@/structs';
import { useClickOutside } from '@/useClickOutside';

const MAX_MESSAGE_LENGTH = 2000; // wie auf dem Server
const TYPING_INTERVAL = 2000;

type PrivateChatProps = {
  friend: Friend;
  onClose: () => void;
  onLoad: (friendID: string) => void;
  onRead: (friendID: string) => void;
  onSend: (friendID: string, content: string) => boolean;
  onTyping: (friendID: string, isTyping: boolean) => void;
};

// Trennlinie vor einem neuen Tag, vor den ungelesenen Nachrichten oder beides in einem
function Divider({ day, isNew, newLabel }: { day?: string; isNew: boolean; newLabel: string }) {
  const line = cn('flex-1 border-t', isNew && 'border-primary');
  return (
    <div role="separator" className="flex items-center gap-2 py-1.5 text-xs font-semibold">
      <span className={line} />
      {day && <span className={isNew ? 'text-highlight' : 'text-muted-foreground'}>{day}</span>}
      {day && isNew && <span className={line} />}
      {isNew ? (
        <span className="rounded bg-primary px-1.5 py-0.5 text-[10px] leading-none font-bold text-primary-foreground uppercase">{newLabel}</span>
      ) : <span className={line} />}
    </div>
  );
}

function TypingDots({ name }: { name: string }) {
  const t = useT();
  return (
    <div role="status" aria-label={t('chat.typingAria', { name })} className="flex items-center gap-1 self-start rounded-lg bg-accent px-3 py-3">
      {[0, 150, 300].map((delay) => (
        <span
          key={delay}
          style={{ animationDelay: `${delay}ms` }}
          className="size-1.5 animate-bounce rounded-full bg-muted-foreground motion-reduce:animate-none"
        />
      ))}
    </div>
  );
}

export function PrivateChat({ friend, onClose, onLoad, onRead, onSend, onTyping }: PrivateChatProps) {
  const t = useT();
  const lang = useLanguage();
  const locale = lang === 'de' ? 'de-DE' : 'en-US';
  const formatTime = (sentAt: string) => new Date(sentAt).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
  const formatDay = (sentAt: string) => new Date(sentAt).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' });

  const messages = useStore((state) => state.privateChats[friend.id]); // undefined: noch nicht geladen
  const unread = useStore((state) => state.unreadMessages[friend.id] ?? 0);
  const friendTyping = useStore((state) => state.typingFriends.includes(friend.id));
  const [inputValue, setInputValue] = useState('');
  const lastTypingSent = useRef(0); // 0: der Freund sieht keine Anzeige
  const listRef = useRef<HTMLDivElement>(null);
  const containerRef = useClickOutside<HTMLDivElement>(true, onClose);
  const bottomRef = useRef<HTMLDivElement>(null);
  const firstNewRef = useRef<HTMLDivElement>(null);
  const [firstNewID, setFirstNewID] = useState<number | null>(null);
  const justOpened = useRef(true);
  const scrolledToNew = useRef<number | null>(null);

  // Nach einem Reconnect ist der Chat wieder ungeladen und wird neu geholt
  useEffect(() => {
    if (!messages) {
      justOpened.current = true;
      onLoad(friend.id);
      return;
    }
    if (unread > 0) {
      // Was bei offenem Chat ankommt, ist gleich gelesen und braucht keine Linie
      if (justOpened.current) {
        setFirstNewID(messages.filter((m) => m.senderID === friend.id).at(-unread)?.id ?? messages[0]?.id ?? null);
      }
      onRead(friend.id);
    }
    justOpened.current = false;
  }, [messages, unread, friend.id, onLoad, onRead]);

  // Beim Öffnen zur ersten neuen Nachricht, danach immer ans Ende
  useEffect(() => {
    if (firstNewID !== null && scrolledToNew.current !== firstNewID) {
      scrolledToNew.current = firstNewID;
      firstNewRef.current?.scrollIntoView({ block: 'start' });
    } else {
      bottomRef.current?.scrollIntoView({ block: 'nearest' });
    }
  }, [messages, firstNewID]);

  // Wer gerade weiter oben liest, bleibt dort
  useEffect(() => {
    const list = listRef.current;
    if (friendTyping && list && list.scrollHeight - list.scrollTop - list.clientHeight < 80) {
      bottomRef.current?.scrollIntoView({ block: 'nearest' });
    }
  }, [friendTyping]);

  const stopTyping = useCallback(() => {
    if (lastTypingSent.current === 0) return;
    lastTypingSent.current = 0;
    onTyping(friend.id, false);
  }, [friend.id, onTyping]);

  useEffect(() => stopTyping, [stopTyping]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setInputValue(e.target.value);
    if (!e.target.value.trim()) {
      stopTyping();
    } else if (Date.now() - lastTypingSent.current >= TYPING_INTERVAL) {
      lastTypingSent.current = Date.now();
      onTyping(friend.id, true);
    }
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    const content = inputValue.trim();
    if (content && onSend(friend.id, content)) {
      setInputValue('');
      stopTyping();
    }
  };

  return (
    <div
      ref={containerRef}
      className="fixed inset-x-3 bottom-3 z-40 flex h-105 max-h-[calc(100dvh-1.5rem)] flex-col overflow-hidden rounded-xl border bg-card shadow-2xl md:right-auto md:left-71 md:w-90"
    >
      <div className="flex items-center gap-3 border-b px-4 py-3">
        <Avatar avatar={resolveAvatar(friend.id, friend.avatar)} name={friend.name} className="size-8" />
        <div className="min-w-0 flex-1 leading-tight">
          <p className="truncate font-semibold">{friend.name}</p>
          <p className="text-xs text-muted-foreground">{friend.isOnline ? t('common.online') : t('common.offline')}</p>
        </div>
        <button
          onClick={onClose}
          aria-label={t('chat.closeChat')}
          className="rounded-md p-1 text-muted-foreground transition hover:bg-accent hover:text-foreground"
        >
          <X className="size-5" />
        </button>
      </div>

      <div ref={listRef} className="flex flex-1 flex-col gap-1.5 overflow-y-auto p-4">
        {!messages && <LoaderCircle className="m-auto size-5 animate-spin text-muted-foreground" />}
        {messages?.length === 0 && (
          <p className="m-auto text-sm text-muted-foreground">{t('chat.sayHiFriend', { name: friend.name })}</p>
        )}
        {messages?.map((msg, i) => {
          const fromFriend = msg.senderID === friend.id;
          const day = formatDay(msg.sentAt);
          const isNewDay = i === 0 || day !== formatDay(messages[i - 1].sentAt);
          const isFirstNew = msg.id === firstNewID;
          return (
            <Fragment key={msg.id}>
              {(isNewDay || isFirstNew) && (
                <div ref={isFirstNew ? firstNewRef : undefined}>
                  <Divider day={isNewDay ? day : undefined} isNew={isFirstNew} newLabel={t('common.new')} />
                </div>
              )}
              <div
                className={cn('max-w-[80%] rounded-lg px-3 py-1.5 text-sm', fromFriend ? 'self-start bg-accent' : 'self-end bg-primary/20')}
              >
                <p className="break-words">{msg.content}</p>
                <p className="text-right text-[11px] text-muted-foreground">{formatTime(msg.sentAt)}</p>
              </div>
            </Fragment>
          );
        })}
        {friendTyping && messages && <TypingDots name={friend.name} />}
        <div ref={bottomRef} />
      </div>

      <form onSubmit={handleSend} className="flex gap-2 p-3 pt-0">
        <Input
          autoFocus
          maxLength={MAX_MESSAGE_LENGTH}
          value={inputValue}
          onChange={handleChange}
          placeholder={t('chat.placeholderFriend', { name: friend.name })}
          aria-label={t('chat.placeholderFriend', { name: friend.name })}
        />
        <Button type="submit" size="icon" aria-label={t('common.send')}><SendHorizontal /></Button>
      </form>
    </div>
  );
}
