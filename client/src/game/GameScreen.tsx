import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { DoorOpen, Eye, EyeOff, Maximize, MessageCircle, Minimize, Smile, X } from 'lucide-react';
import { LobbyChat, type LobbyChatProps } from '@/components/LobbyChat';
import { Button } from '@/components/ui/button';
import { useT, type TranslationKey } from '@/i18n';
import { Board, type Aim } from './Board';
import { CardShow } from './CardShow';
import { FEED_LIFE, gameNow, useGame } from './gameStore';
import { Hand } from './Hand';
import { JokerPicker } from './JokerPicker';
import { Result } from './Result';
import { fieldOf } from './geometry';
import { isWalking, targetOf, threatsOf, usableFigures } from './rules';
import { SeatCorner } from './SeatCorner';
import { emoteText, EMOTES, type Emote } from './emotes';
import { Sticker } from './Stickers';
import { effectOf, HOME, numberOf, type CardKind, type GameView, type HandCard, type Move } from './types';
import { useTimeLeft } from './useTimeLeft';
import { BonusSlots, ChaosOnBoard, ChaosOverlays } from '@/game/chaos/LiveChaos';
import { useChaosBoard, useQuickdraw } from '@/game/chaos/live';
import { cancelPick } from '@/game/chaos/store';
import './game.css';

type GameScreenProps = LobbyChatProps & {
  playCard: (move: Move) => void;
  newHand: () => void;
  sendEmote: (emote: Emote) => void;
  leaveGame: () => void;
  noChat?: boolean; // allein gegen Bots (Playtest-exe)
};

const NOTHING: Aim = { figures: [], fields: false };

export function GameScreen({ playCard, newHand, sendEmote, leaveGame, noChat = false, ...chat }: GameScreenProps) {
  const t = useT();
  const view = useGame((state) => state.view);
  const players = useGame((state) => state.players);
  const rejected = useGame((state) => state.rejected);
  const watching = useGame((state) => state.watching !== null); // von außen, ohne Chat
  const chatless = watching || noChat;
  const messageCount = useGame((state) => state.chat.length); // nur der Spiel-Chat

  const [selectedID, setSelectedID] = useState<number | null>(null);
  const [jokerValue, setJokerValue] = useState(0);
  const [chatOpen, setChatOpen] = useState(false);
  const [seenMessages, setSeenMessages] = useState(messageCount);
  const [screen, tight] = useTightMenu();
  const chaos = useChaosBoard();
  const quick = useQuickdraw();
  const frozen = !!view?.freeze;
  useFrozen(screen, frozen);

  const selectCard = useCallback((card: HandCard) => {
    if (card.lockedUntil > gameNow() || useGame.getState().view?.freeze) return; // steht das Spiel, wartet auch die Hand
    cancelPick();
    setJokerValue(0);
    setSelectedID((current) => (current === card.id ? null : card.id));
  }, []);

  useEffect(() => {
    const cancel = (e: KeyboardEvent) => { if (e.key === 'Escape') { setSelectedID(null); cancelPick(); } };
    window.addEventListener('keydown', cancel);
    return () => window.removeEventListener('keydown', cancel);
  }, []);

  if (!view) return null;

  // Gestohlen oder gerade gesperrt: dann ist auch nichts mehr gewählt
  const selected = view.hand.find((c) => c.id === selectedID && c.lockedUntil <= gameNow()) ?? null;
  const kind = selected && effectOf(view, selected.kind); // bei Echo die wiederholte Karte
  const steps = kind ? (kind === 'joker' ? jokerValue : numberOf(kind)) : 0;
  const aim = kind && view.winner < 0 ? aimOf(view, kind, steps) : NOTHING;
  const needsOpponent = kind === 'lock' || kind === 'thief';
  const unread = chatOpen ? 0 : Math.max(0, messageCount - seenMessages);

  const play = (move: Omit<Move, 'card'>) => {
    if (!selected) return;
    playCard({ card: selected.id, ...move });
    setSelectedID(null);
    setJokerValue(0);
  };
  const toggleChat = () => {
    setSeenMessages(messageCount);
    setChatOpen(!chatOpen);
  };

  return (
    <div ref={screen} className={`game-screen${tight ? ' game-screen-tight' : ''}${frozen ? ' game-frozen' : ''}`}>
      <div className={chaos.inPlay ? 'game-table game-table-chaos' : 'game-table'}>
        <div ref={chaos.board} className={`game-board-box ${chaos.className}`}>
          <Board
            view={view} aim={aim}
            onFigure={(seat, figure) => play({ seat, figure, value: jokerValue })}
            onField={(field) => play({ field })}
          />
          {view.seats.map((s, seat) => (
            <SeatCorner
              key={s.id} view={view} seat={seat} player={players[seat]}
              onPick={needsOpponent && seat !== view.you && s.cards > 0 ? () => play({ seat }) : undefined}
            />
          ))}
          <ChaosOnBoard />
          <Countdown startAt={view.startAt} />
        </div>
      </div>

      <div className="game-bottom">
        {view.you < 0 ? (
          <p className="py-4 text-center text-white/75">{watching ? t('ludo.watchingOutside') : t('ludo.watchingNextRound')}</p>
        ) : (
          <>
            <Hint key={rejected?.id ?? 0} error={rejected?.message} text={hintFor(view, selected, kind, jokerValue, aim, t)} />
            {kind === 'joker' ? (
              <JokerPicker view={view} value={jokerValue} onPick={setJokerValue} onCancel={() => setSelectedID(null)} />
            ) : (
              <Hand
                view={view} players={players} selected={selected?.id ?? null} onSelect={selectCard} onNewHand={newHand} quick={quick}
                bonus={<BonusSlots play={playCard} onPick={() => setSelectedID(null)} />}
              />
            )}
          </>
        )}
      </div>

      <nav className="game-menu">
        {!chatless && (
          <MenuButton label={unread ? t('chat.chatUnread', { count: unread }) : t('chat.chat')} onClick={toggleChat}>
            <MessageCircle />
            {unread > 0 && <b className="game-menu-count">{unread}</b>}
          </MenuButton>
        )}
        {!noChat && <Spectators />}
        <EmoteMenu onEmote={sendEmote} keys={kind !== 'joker'} />
        <FullscreenButton />
        <MenuButton label={watching ? t('ludo.stopWatching') : t('ludo.leaveGame')} onClick={leaveGame}><DoorOpen /></MenuButton>
      </nav>

      <CardShow dimOwn={selected !== null} />
      <ChaosOverlays />

      {chatOpen && !chatless && (
        <aside className="game-chat">
          <div className="flex items-center justify-between border-b py-2 pr-2 pl-4 font-bold">
            {t('chat.gameChat')}
            <Button variant="ghost" size="icon" onClick={toggleChat} aria-label={t('chat.closeChat')}><X /></Button>
          </div>
          <LobbyChat {...chat} compact />
        </aside>
      )}

      {view.winner >= 0 && <Result view={view} players={players} />}
    </div>
  );
}

function aimOf(view: GameView, kind: CardKind, steps: number): Aim {
  switch (kind) {
    case 'stop':
      return {
        fields: false,
        figures: view.seats.flatMap((s, seat) =>
          s.figures.flatMap((f, figure) => {
            // Laufende Figuren immer, stehende nur auf der Rundstrecke
            const on = f.walkAt > 0 || fieldOf(view, seat, f.pos) >= 0;
            return on && !f.stopUntil ? [{ seat, figure, to: null }] : [];
          })),
      };
    case 'trap':
      return { figures: [], fields: true };
    default:
      return {
        fields: false,
        figures: usableFigures(view, kind, steps).map((figure) => ({
          seat: view.you, figure, to: steps ? targetOf(view, figure, steps) : null,
        })),
      };
  }
}

function hintFor(
  view: GameView,
  card: HandCard | null,
  kind: CardKind | null,
  jokerValue: number,
  aim: Aim,
  t: (key: TranslationKey) => string,
): string {
  if (view.hand.length === 0) return '';
  if (!card) return threatsOf(view).some((th) => th.seat === view.you) ? t('ludo.hintCapture') : t('ludo.hintPickCard');
  if (!kind) return t('ludo.hintEchoFirst');
  switch (kind) {
    case 'stop': return aim.figures.length ? t('ludo.hintStop') : t('ludo.hintStopNone');
    case 'trap': return t('ludo.hintTrap');
    case 'lock': return t('ludo.hintLock');
    case 'thief': return t('ludo.hintThief');
    case 'shield': return aim.figures.length ? t('ludo.hintShield') : t('ludo.hintShieldNone');
    case 'joker': if (jokerValue === 0) return t('ludo.hintJokerNumber');
  }
  const own = view.seats[view.you].figures;
  const leaving = aim.figures.some((f) => own[f.figure].pos === HOME);
  if (leaving) return aim.figures.some((f) => own[f.figure].pos !== HOME) ? t('ludo.hintMoveOrBase') : t('ludo.hintClickBase');
  if (aim.figures.length) return t('ludo.hintWhichFigure');
  if (isWalking(view, view.you)) return t('ludo.hintStillMoving');
  if (own.every((f) => f.pos === HOME || f.pos >= view.lap)) return t('ludo.hintNeedSix');
  return t('ludo.hintCannotUse');
}

// Ein abgelehnter Zug steht kurz dort, wo man ohnehin hinschaut
function Hint({ error, text }: { error?: string; text: string }) {
  const [showError, setShowError] = useState(Boolean(error));
  useEffect(() => {
    if (!error) return;
    const timer = setTimeout(() => setShowError(false), 2000);
    return () => clearTimeout(timer);
  }, [error]);

  return (
    <div className="flex min-h-9 flex-wrap items-center justify-center gap-x-3 gap-y-1 text-sm" role="status">
      <span className={showError ? 'game-hint game-hint-error' : 'game-hint'}>{showError ? error : text}</span>
    </div>
  );
}

// Das Auge im Menü zeigt, wie viele zuschauen. Darüber laufen ihre Emotes durch wie
// in einem Stream-Chat: Neue kommen unten dazu, ältere rutschen hoch. Jedes bleibt so
// lange wie ein Emote der Spieler, bei viel Betrieb verschwindet es früher.
export function Spectators() {
  const t = useT();
  const count = useGame((state) => state.spectators);
  const feed = useGame((state) => state.feed);
  const dropFeed = useGame((state) => state.dropFeed);
  const [shown, setShown] = useState(true);

  // Auch zugeklappt laufen die Emotes ab, sonst stünden beim Aufklappen alte da
  const oldest = feed[0];
  useEffect(() => {
    if (!oldest) return;
    const timer = setTimeout(() => dropFeed(oldest.id), oldest.at + FEED_LIFE - Date.now());
    return () => clearTimeout(timer);
  }, [oldest, dropFeed]);

  if (count === 0 && feed.length === 0) return null;
  const label = t('ludo.spectatorLabel', {
    count,
    word: count === 1 ? t('ludo.spectatorOne') : t('ludo.spectatorMany'),
    state: shown ? t('ludo.emotesShown') : t('ludo.emotesHidden'),
  });
  return (
    <>
      <button
        className={shown ? 'game-menu-button game-watchers-eye game-watchers-on' : 'game-menu-button game-watchers-eye'}
        onClick={() => setShown(!shown)}
        title={t('ludo.spectatorTitle', { label, action: shown ? t('ludo.hide') : t('ludo.show') })}
        aria-label={label}
        aria-pressed={shown}
      >
        {shown ? <Eye /> : <EyeOff />} {Math.min(count, 99)}
      </button>
      {shown && (
        <ol className="game-feed" aria-label={t('ludo.spectatorFeedAria')}>
          {feed.map((e) => (
            <li key={e.id} className="game-feed-row" style={{ animationDelay: `0s, ${FEED_LIFE - 400}ms` }}>
              <Sticker emote={e.emote} />
              <span>{e.name}</span>
            </li>
          ))}
        </ol>
      )}
    </>
  );
}

export function MenuButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return <button className="game-menu-button" onClick={onClick} title={label} aria-label={label}>{children}</button>;
}

const EMOTE_COOLDOWN = 3000; // wie auf dem Server

// Ein kleines Fach mit den Stickern. Danach ist kurz Pause, damit keiner nervt
// Mit 1 bis 6 geht es auch ohne das Fach. Beim Joker wählen die Zahlen den Wert
export function EmoteMenu({ onEmote, keys }: { onEmote: (emote: Emote) => void; keys: boolean }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [resting, setResting] = useState(false);

  useEffect(() => {
    if (!resting) return;
    const timer = setTimeout(() => setResting(false), EMOTE_COOLDOWN);
    return () => clearTimeout(timer);
  }, [resting]);

  useEffect(() => {
    if (!open) return;
    const close = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [open]);

  const send = useCallback((emote: Emote) => {
    onEmote(emote);
    setOpen(false);
    setResting(true);
  }, [onEmote]);

  useEffect(() => {
    if (!keys || resting) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.ctrlKey || e.metaKey || e.altKey) return;
      const emote = EMOTES[Number(e.key) - 1];
      if (emote && e.key !== '0') send(emote);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [keys, resting, send]);

  return (
    <div className="relative">
      {open && (
        <div className="game-emote-menu" role="menu" aria-label={t('ludo.emotes')}>
          {EMOTES.map((emote, i) => (
            <button key={emote} role="menuitem" onClick={() => send(emote)} disabled={resting} aria-label={emoteText(emote, t)} title={t('ludo.keyN', { n: i + 1 })}>
              <Sticker emote={emote} />
              <kbd>{i + 1}</kbd>
            </button>
          ))}
        </div>
      )}
      <MenuButton label={t('ludo.emotes')} onClick={() => setOpen(!open)}>
        <Smile />
        {resting && <i className="game-emote-rest" style={{ animationDuration: `${EMOTE_COOLDOWN}ms` }} />}
      </MenuButton>
    </div>
  );
}

// Stößt das Menü unten rechts an die Hand, bekommt es oben eine eigene Zeile. Die
// Hand hängt nur von der Fensterhöhe ab, das kann also nicht hin- und herspringen.
function useTightMenu() {
  const screen = useRef<HTMLDivElement>(null);
  const [tight, setTight] = useState(false);
  useLayoutEffect(() => {
    const root = screen.current;
    if (!root) return;
    const check = () => {
      const menu = root.querySelector('.game-menu');
      const bottom = root.querySelector('.game-bottom');
      if (!menu || !bottom) return;
      // In der eigenen Zeile ist das Menü so breit wie der Bildschirm, es zählen die Knöpfe
      const buttons = [...menu.children].map((c) => c.getBoundingClientRect());
      const width = Math.max(...buttons.map((r) => r.right)) - Math.min(...buttons.map((r) => r.left));
      // Die Zeilen selbst sind so breit wie der Bildschirm, es zählt ihr Inhalt
      const right = Math.max(0, ...[...bottom.querySelectorAll(':scope > * > *')].map((c) => c.getBoundingClientRect().right));
      setTight(right > root.clientWidth - width - 32);
    };
    check();
    const observer = new ResizeObserver(check);
    observer.observe(root);
    root.querySelectorAll('.game-bottom > * > *').forEach((c) => observer.observe(c));
    return () => observer.disconnect();
  });
  return [screen, tight] as const;
}

// Auch die Leisten des Browsers weg. iPhones können das nicht, dort fehlt der Knopf
export function FullscreenButton() {
  const t = useT();
  const [on, setOn] = useState(document.fullscreenElement !== null);
  useEffect(() => {
    const update = () => setOn(document.fullscreenElement !== null);
    document.addEventListener('fullscreenchange', update);
    return () => document.removeEventListener('fullscreenchange', update);
  }, []);
  if (!document.fullscreenEnabled) return null;

  const toggle = () => {
    const change = on ? document.exitFullscreen() : document.documentElement.requestFullscreen();
    change.catch(() => {}); // vom Browser abgelehnt, dann bleibt es eben so
  };
  return <MenuButton label={on ? t('ludo.exitFullScreen') : t('ludo.fullScreen')} onClick={toggle}>{on ? <Minimize /> : <Maximize />}</MenuButton>;
}

function Countdown({ startAt }: { startAt: number }) {
  const seconds = Math.ceil(useTimeLeft(startAt) / 1000);
  if (seconds <= 0) return null;
  return <div className="game-countdown"><span key={seconds}>{seconds}</span></div>;
}

// Steht das Spiel, steht auch alles, was sich darauf bewegt: Schildringe, Timer,
// Effekte. Nur die gezeigte Chaoskarte läuft. Danach geht es genau dort weiter.
function useFrozen(root: React.RefObject<HTMLDivElement | null>, frozen: boolean) {
  useEffect(() => {
    const el = root.current;
    if (!frozen || !el) return;
    const paused = new Set<Animation>();
    const pause = () => {
      for (const a of el.getAnimations({ subtree: true })) {
        if (a.playState !== 'running') continue;
        const target = (a.effect as KeyframeEffect | null)?.target;
        if (target?.closest('.chaos-show')) continue;
        a.pause();
        paused.add(a);
      }
    };
    pause();
    const timer = setInterval(pause, 100); // was in der Pause neu dazukommt
    return () => {
      clearInterval(timer);
      paused.forEach((a) => { if (a.playState === 'paused') a.play(); });
    };
  }, [root, frozen]);
}
