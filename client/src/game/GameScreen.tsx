import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { DoorOpen, Flag, Maximize, MessageCircle, Minimize, Smile, X } from 'lucide-react';
import { LobbyChat, type LobbyChatProps } from '@/components/LobbyChat';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { useStore } from '@/store';
import { Board, type Aim } from './Board';
import { CardShow } from './CardShow';
import { serverNow, useGame } from './gameStore';
import { Hand } from './Hand';
import { JokerPicker } from './JokerPicker';
import { Result } from './Result';
import { isWalking, targetOf, threatsOf, usableFigures } from './rules';
import { SeatCorner } from './SeatCorner';
import { EMOTE_TEXT, EMOTES, type Emote } from './emotes';
import { Sticker } from './Stickers';
import { effectOf, HOME, numberOf, type CardKind, type GameView, type HandCard, type Move } from './types';
import { useTimeLeft } from './useTimeLeft';
import './game.css';

type GameScreenProps = LobbyChatProps & {
  playCard: (move: Move) => void;
  newHand: () => void;
  sendEmote: (emote: Emote) => void;
  endGame: () => void;
  leaveLobby: () => void;
};

const NOTHING: Aim = { figures: [], fields: false };

export function GameScreen({ playCard, newHand, sendEmote, endGame, leaveLobby, ...chat }: GameScreenProps) {
  const view = useGame((state) => state.view);
  const players = useGame((state) => state.players);
  const rejected = useGame((state) => state.rejected);
  const isAdmin = useStore((state) => state.lobby.adminID === state.player.id);
  const messageCount = useStore((state) => state.chatMessages.length);

  const [selectedID, setSelectedID] = useState<number | null>(null);
  const [jokerValue, setJokerValue] = useState(0);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [seenMessages, setSeenMessages] = useState(messageCount);

  const selectCard = useCallback((card: HandCard) => {
    if (card.lockedUntil > serverNow()) return;
    setJokerValue(0);
    setSelectedID((current) => (current === card.id ? null : card.id));
  }, []);

  useEffect(() => {
    const cancel = (e: KeyboardEvent) => { if (e.key === 'Escape') setSelectedID(null); };
    window.addEventListener('keydown', cancel);
    return () => window.removeEventListener('keydown', cancel);
  }, []);

  if (!view) return null;

  // Gestohlen oder gerade gesperrt: dann ist auch nichts mehr gewählt
  const selected = view.hand.find((c) => c.id === selectedID && c.lockedUntil <= serverNow()) ?? null;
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
    <div className="game-screen">
      <div className="game-table">
        <div className="game-board-box">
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
          <Countdown startAt={view.startAt} />
        </div>
      </div>

      <div className="game-bottom">
        {view.you < 0 ? (
          <p className="py-4 text-center text-white/75">You are watching. You can play in the next round.</p>
        ) : (
          <>
            <Hint key={rejected?.id ?? 0} error={rejected?.message} text={hintFor(view, selected, kind, jokerValue, aim)} />
            {kind === 'joker' ? (
              <JokerPicker view={view} value={jokerValue} onPick={setJokerValue} onCancel={() => setSelectedID(null)} />
            ) : (
              <Hand view={view} players={players} selected={selected?.id ?? null} onSelect={selectCard} onNewHand={newHand} />
            )}
          </>
        )}
      </div>

      <nav className="game-menu">
        <MenuButton label={unread ? `Chat, ${unread} new` : 'Chat'} onClick={toggleChat}>
          <MessageCircle />
          {unread > 0 && <b className="game-menu-count">{unread}</b>}
        </MenuButton>
        {view.you >= 0 && <EmoteMenu onEmote={sendEmote} />}
        <FullscreenButton />
        {isAdmin && view.winner < 0 && (
          <MenuButton label="End game" onClick={() => setConfirmEnd(true)}><Flag /></MenuButton>
        )}
        <MenuButton label="Leave" onClick={leaveLobby}><DoorOpen /></MenuButton>
      </nav>

      <CardShow dimOwn={selected !== null} />

      {chatOpen && (
        <aside className="game-chat">
          <div className="flex items-center justify-between border-b py-2 pr-2 pl-4 font-bold">
            Chat
            <Button variant="ghost" size="icon" onClick={toggleChat} aria-label="Close chat"><X /></Button>
          </div>
          <LobbyChat {...chat} compact />
        </aside>
      )}

      {view.winner >= 0 && <Result view={view} players={players} />}
      {confirmEnd && (
        <Modal title="End the game?" onClose={() => setConfirmEnd(false)}>
          <p className="text-muted-foreground">It ends for everyone and nobody wins. You all go back to the lobby.</p>
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="soft" onClick={() => setConfirmEnd(false)}>Keep playing</Button>
            <Button variant="destructive" onClick={() => { setConfirmEnd(false); endGame(); }}>End game</Button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function aimOf(view: GameView, kind: CardKind, steps: number): Aim {
  switch (kind) {
    case 'stop':
      return {
        fields: false,
        figures: view.seats.flatMap((s, seat) =>
          s.figures.flatMap((f, figure) => (f.walkAt ? [{ seat, figure, to: null }] : []))),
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

function hintFor(view: GameView, card: HandCard | null, kind: CardKind | null, jokerValue: number, aim: Aim): string {
  if (view.hand.length === 0) return '';
  if (!card) return threatsOf(view).some((t) => t.seat === view.you) ? 'Watch out, your figure is about to be captured!' : 'Pick a card';
  if (!kind) return 'Play another card first, Echo repeats your last one';
  switch (kind) {
    case 'stop': return aim.figures.length ? 'Click a moving figure to stop it' : 'Wait until a figure moves, then click it';
    case 'trap': return 'Choose a field. Best is where someone is about to land';
    case 'lock': return 'Whose card do you want to lock?';
    case 'thief': return 'Who do you want to steal from?';
    case 'shield': return aim.figures.length ? 'Which figure do you want to protect?' : 'None of your figures is on the way';
    case 'joker': if (jokerValue === 0) return 'Which number?';
  }
  const own = view.seats[view.you].figures;
  const leaving = aim.figures.some((f) => own[f.figure].pos === HOME);
  if (leaving) return aim.figures.some((f) => own[f.figure].pos !== HOME) ? 'Move a figure or click your base to bring one out' : 'Click your base to bring a figure out';
  if (aim.figures.length) return 'Which figure should move?';
  if (isWalking(view, view.you)) return 'Your figure is still moving';
  if (own.every((f) => f.pos === HOME || f.pos >= view.lap)) return 'You need a 6 to bring a figure out';
  return 'No figure can use this card right now';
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

function MenuButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return <button className="game-menu-button" onClick={onClick} title={label} aria-label={label}>{children}</button>;
}

const EMOTE_COOLDOWN = 3000; // wie auf dem Server

// Ein kleines Fach mit den Stickern. Danach ist kurz Pause, damit keiner nervt
function EmoteMenu({ onEmote }: { onEmote: (emote: Emote) => void }) {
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

  const send = (emote: Emote) => {
    onEmote(emote);
    setOpen(false);
    setResting(true);
  };

  return (
    <div className="relative">
      {open && (
        <div className="game-emote-menu" role="menu" aria-label="Emotes">
          {EMOTES.map((emote) => (
            <button key={emote} role="menuitem" onClick={() => send(emote)} disabled={resting} aria-label={EMOTE_TEXT[emote]}>
              <Sticker emote={emote} />
            </button>
          ))}
        </div>
      )}
      <MenuButton label="Emotes" onClick={() => setOpen(!open)}>
        <Smile />
        {resting && <i className="game-emote-rest" style={{ animationDuration: `${EMOTE_COOLDOWN}ms` }} />}
      </MenuButton>
    </div>
  );
}

// Auch die Leisten des Browsers weg. iPhones können das nicht, dort fehlt der Knopf
function FullscreenButton() {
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
  return <MenuButton label={on ? 'Exit full screen' : 'Full screen'} onClick={toggle}>{on ? <Minimize /> : <Maximize />}</MenuButton>;
}

function Countdown({ startAt }: { startAt: number }) {
  const seconds = Math.ceil(useTimeLeft(startAt) / 1000);
  if (seconds <= 0) return null;
  return <div className="game-countdown"><span key={seconds}>{seconds}</span></div>;
}
