import { useEffect, useRef, useState } from 'react';
import { Check, Crown, DoorOpen, MessageCircle, RefreshCw, Send, Trophy, X } from 'lucide-react';
import { toast } from 'sonner';
import { LobbyChat, type LobbyChatProps } from '@/components/LobbyChat';
import { Avatar } from '@/components/Avatar';
import { Button } from '@/components/ui/button';
import { resolveAvatar } from '@/avatars';
import { cn } from '@/lib/utils';
import { EmoteMenu, FullscreenButton, MenuButton, Spectators } from '@/game/GameScreen';
import { serverNow, useGame } from '@/game/gameStore';
import { Sticker } from '@/game/Stickers';
import type { Emote } from '@/game/emotes';
import type { GamePlayer } from '@/game/types';
import type { BlackCard, BlankedView, WhiteCard } from './types';
import '@/game/game.css';
import './blanked.css';

type Props = LobbyChatProps & {
  submitCards: (cards: number[]) => void;
  pickWinner: (entry: number) => void;
  voteRedraw: (yes: boolean) => void;
  sendEmote: (emote: Emote) => void;
  leaveGame: () => void;
};

// Setzt weiße Karten optisch sauber in die ___ Lücken einer schwarzen Karte ein
function formatInline(text: string, atSentenceStart: boolean) {
  let clean = text.trim().replace(/\.$/, '');
  if (!atSentenceStart && /^(A |An |The |My |Your |[A-Z][a-z]+ing\b)/.test(clean)) {
    clean = clean[0].toLowerCase() + clean.slice(1);
  }
  return clean;
}

function renderFilledPrompt(black: BlackCard, cards: (WhiteCard | undefined)[]) {
  const parts = black.text.split('___');
  return parts.map((part, i) => {
    const card = cards[i];
    const trimmed = part.trimEnd();
    const atStart = i === 0
      ? trimmed === '' || /[.!?:"]$/.test(trimmed)
      : /[.!?:"]$/.test(trimmed);
    const clean = card ? formatInline(card.text, atStart) : '';
    return (
      <span key={i}>
        {part}
        {i < parts.length - 1 && (
          <span className={cn('bo-blank', card && 'bo-blank-filled')}>
            {card ? clean : black.pick > 1 ? `#${i + 1}` : '______'}
          </span>
        )}
      </span>
    );
  });
}

function useTimeLeft(until: number) {
  const [, redraw] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => redraw((n) => n + 1), 150);
    return () => clearInterval(timer);
  }, [until]);
  return Math.max(0, until - serverNow());
}

function TimeBar({ until, phase }: { until: number; phase: string }) {
  const bar = useRef<HTMLDivElement>(null);
  const totalMs = phase === 'pick' ? 45_000 : phase === 'judge' ? 35_000 : 8_000;
  useEffect(() => {
    const left = Math.max(0, until - serverNow());
    const run = bar.current?.animate(
      [{ transform: `scaleX(${Math.min(1, left / totalMs)})` }, { transform: 'scaleX(0)' }],
      { duration: left, fill: 'forwards' },
    );
    return () => run?.cancel();
  }, [until, totalMs]);
  const left = useTimeLeft(until);
  return (
    <div className="bo-time-wrap">
      <div className="bo-time" data-urgent={(left < 8000 && phase !== 'reveal') || undefined}>
        <div ref={bar} className="bo-time-fill" />
      </div>
    </div>
  );
}

export function BlackoutScreen({ submitCards, pickWinner, voteRedraw, sendEmote, leaveGame, ...chat }: Props) {
  const view = useGame((state) => state.blanked)!;
  const players = useGame((state) => state.players);
  const rejected = useGame((state) => state.rejected);
  const watching = useGame((state) => state.watching !== null);
  const messageCount = useGame((state) => state.chat.length);
  const [chatOpen, setChatOpen] = useState(false);
  const [seen, setSeen] = useState(messageCount);
  const [selected, setSelected] = useState<number[]>([]);
  const prevRedraw = useRef(view.redrawCount);
  const prevRejected = useRef(rejected?.id ?? 0);
  const unread = chatOpen ? 0 : Math.max(0, messageCount - seen);
  const toggleChat = () => { setSeen(messageCount); setChatOpen(!chatOpen); };

  // Auswahl zurücksetzen bei neuer Runde, Phasenwechsel oder Handtausch
  useEffect(() => {
    setSelected([]);
  }, [view.round, view.phase, view.redrawCount]);

  useEffect(() => {
    if (rejected && rejected.id !== prevRejected.current) {
      prevRejected.current = rejected.id;
      toast(rejected.message, { position: 'top-center', duration: 2500 });
    }
  }, [rejected]);

  useEffect(() => {
    if (view.redrawCount > prevRedraw.current) {
      toast('All hands redrawn — 5 fresh cards!', { position: 'top-center', duration: 2800 });
    }
    prevRedraw.current = view.redrawCount;
  }, [view.redrawCount]);

  const isSeated = view.you >= 0 && !watching;
  const isJudge = view.you === view.judge;
  const mySeat = isSeated ? view.seats[view.you] : undefined;
  const judgeName = view.you === view.judge ? 'You' : (players[view.judge]?.name ?? 'Judge');

  const votesYes = view.seats.filter((s) => s.redrawVote).length;
  const iVotedRedraw = mySeat?.redrawVote ?? false;
  const voteActive = votesYes > 0 && !view.redrawUsed;

  const toggleCard = (id: number) => {
    if (view.phase !== 'pick' || !isSeated || isJudge || mySeat?.submitted) return;
    setSelected((cur) => {
      if (cur.includes(id)) return cur.filter((x) => x !== id);
      if (view.black.pick === 1) return [id];
      if (cur.length >= view.black.pick) return [...cur.slice(1), id];
      return [...cur, id];
    });
  };

  const selectedCards = selected.map((id) => view.hand?.find((c) => c.id === id));
  const previewCards = view.phase === 'pick'
    ? (mySeat?.submitted ? (view.mySubmitted ?? []) : selectedCards)
    : view.phase === 'reveal'
      ? (view.entries?.find((e) => e.winner)?.cards ?? [])
      : [];

  return (
    <div className="bo-screen">
      <header className="bo-head">
        <span className="bo-title">Blackout</span>
        <span className="bo-chip">Round {view.round + 1}</span>
        <span className="bo-chip">First to {view.winScore}</span>
        {view.phase !== 'done' && (
          <span className="bo-chip bo-chip-judge">
            <Crown className="size-3.5" /> Judge: {judgeName}
          </span>
        )}

        {view.phase !== 'done' && isSeated && (
          <button
            type="button"
            disabled={view.redrawUsed}
            onClick={() => voteRedraw(!iVotedRedraw)}
            className={cn(
              'bo-redraw',
              voteActive && 'bo-redraw-active',
              iVotedRedraw && 'bo-redraw-voted',
            )}
            title={
              view.redrawUsed
                ? 'Hands were already redrawn once this round'
                : 'Unanimous vote: everyone discards their hand and draws 5 new cards (once per round)'
            }
          >
            <RefreshCw className="size-3.5" />
            {view.redrawUsed
              ? 'Redraw used'
              : iVotedRedraw
                ? `Redraw Yes (${votesYes}/${view.seats.length}) · Cancel`
                : voteActive
                  ? `Vote Yes: 5 new cards (${votesYes}/${view.seats.length})`
                  : 'Redraw all hands (5 new)'}
            {!view.redrawUsed && voteActive && (
              <span className="bo-vote-dots" aria-hidden>
                {view.seats.map((s) => (
                  <i key={s.id} className={cn('bo-vote-dot', s.redrawVote && 'bo-vote-dot-yes')} />
                ))}
              </span>
            )}
          </button>
        )}
      </header>

      <main className="bo-stage">
        {view.phase === 'done' ? (
          <FinalScreen view={view} players={players} />
        ) : (
          <>
            <TimeBar key={`${view.round}-${view.phase}-${view.until}`} until={view.until} phase={view.phase} />

            {/* Schwarze Fragekarte */}
            <section className="bo-black" aria-label="Black prompt card">
              <div className="bo-black-top">
                <span className="bo-black-brand">Blackout · 18+</span>
                {view.black.pick > 1 && <span className="bo-pick-badge">Pick {view.black.pick}</span>}
              </div>
              <p className="bo-black-text">{renderFilledPrompt(view.black, previewCards)}</p>
            </section>

            {/* Phase: Pick */}
            {view.phase === 'pick' && (
              <>
                {!isSeated ? (
                  <p className="bo-status">Everyone is picking their dirtiest card{view.black.pick > 1 ? 's' : ''}...</p>
                ) : isJudge ? (
                  <p className="bo-status">
                    You are the Judge this round. Sit back while everyone picks {view.black.pick === 2 ? '2 cards' : 'a card'}...
                  </p>
                ) : mySeat?.submitted ? (
                  <div className="bo-submitted-box">
                    <p className="bo-status">Submitted! Waiting for the others...</p>
                    <div className="bo-submitted-cards">
                      {(view.mySubmitted ?? []).map((c, idx) => (
                        <div key={c.id} className="bo-white bo-white-selected">
                          {view.black.pick > 1 && <span className="bo-order-badge">{idx + 1}</span>}
                          <span>{c.text}</span>
                          <span className="bo-white-foot"><span>Locked in</span></span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="bo-hand-section">
                    <p className="bo-status">
                      {view.black.pick === 2
                        ? `Pick 2 cards in order (${selected.length}/2 selected)`
                        : 'Pick your funniest white card'}
                    </p>
                    <div className="bo-hand">
                      {(view.hand ?? []).map((card, i) => {
                        const order = selected.indexOf(card.id);
                        return (
                          <button
                            key={card.id}
                            type="button"
                            className={cn('bo-white', order >= 0 && 'bo-white-selected')}
                            style={{ animationDelay: `${i * 40}ms` }}
                            onClick={() => toggleCard(card.id)}
                          >
                            {order >= 0 && view.black.pick > 1 && (
                              <span className="bo-order-badge">{order + 1}</span>
                            )}
                            <span>{card.text}</span>
                            <span className="bo-white-foot">
                              <span>Blackout</span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                    <div className="bo-submit-row">
                      <button
                        type="button"
                        className="bo-submit-btn"
                        disabled={selected.length !== view.black.pick}
                        onClick={() => submitCards(selected)}
                      >
                        <span className="inline-flex items-center gap-2">
                          <Send className="size-4" />
                          {view.black.pick === 2 ? 'Submit 2 cards' : 'Submit card'}
                        </span>
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}

            {/* Phase: Judge & Reveal */}
            {(view.phase === 'judge' || view.phase === 'reveal') && (
              <>
                <p className="bo-status">
                  {view.phase === 'judge'
                    ? isJudge && isSeated
                      ? 'All answers are anonymous — click the funniest one to crown the winner!'
                      : `All answers are in! ${judgeName} is choosing the funniest one...`
                    : (() => {
                        const win = view.entries?.find((e) => e.winner);
                        const wName = win && win.seat >= 0 ? (win.seat === view.you ? 'You' : players[win.seat]?.name) : 'Someone';
                        return `${wName} won this round! (+1 point)`;
                      })()}
                </p>

                <div className="bo-entries">
                  {(view.entries ?? []).map((entry, idx) => {
                    const pickable = view.phase === 'judge' && isJudge && isSeated;
                    const author = entry.seat >= 0 ? players[entry.seat] : undefined;
                    const Tag = pickable ? 'button' : 'div';
                    return (
                      <Tag
                        key={entry.index}
                        {...(pickable ? { type: 'button' as const, onClick: () => pickWinner(entry.index) } : {})}
                        style={{ animationDelay: `${idx * 65}ms` }}
                        className={cn(
                          'bo-entry',
                          pickable && 'bo-entry-pickable',
                          view.phase === 'reveal' && entry.winner && 'bo-entry-winner',
                          view.phase === 'reveal' && !entry.winner && 'bo-entry-loser',
                        )}
                      >
                        {entry.cards.map((c, ci) => (
                          <div key={c.id} className="bo-entry-card">
                            {entry.cards.length > 1 && <span className="bo-entry-step">{ci + 1}</span>}
                            {c.text}
                          </div>
                        ))}
                        {view.phase === 'reveal' && author && (
                          <div className="bo-entry-author">
                            <Avatar
                              avatar={author.isBot ? author.avatar : resolveAvatar(author.id, author.avatar)}
                              name={author.name}
                              className="size-6"
                            />
                            <span className="truncate">{entry.seat === view.you ? 'You' : author.name}</span>
                            {entry.winner && (
                              <span className="bo-winner-pill">
                                <Crown className="size-3" /> Winner
                              </span>
                            )}
                          </div>
                        )}
                      </Tag>
                    );
                  })}
                </div>
              </>
            )}

            {/* Eigene Hand immer sichtbar (z. B. für Judge oder beim Handtausch-Vote) */}
            {isSeated && (view.hand?.length ?? 0) > 0 && !(view.phase === 'pick' && !isJudge && !mySeat?.submitted) && (
              <section className="bo-peek" aria-label="Your hand">
                <span className="bo-peek-label">Your hand ({view.hand!.length})</span>
                <div className="bo-peek-row">
                  {view.hand!.map((c) => (
                    <div key={c.id} className="bo-peek-card">{c.text}</div>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </main>

      {view.phase !== 'done' && <PlayerStrip view={view} players={players} />}

      <nav className="game-menu">
        {!watching && (
          <MenuButton label={unread ? `Chat, ${unread} new` : 'Chat'} onClick={toggleChat}>
            <MessageCircle />
            {unread > 0 && <b className="game-menu-count">{unread}</b>}
          </MenuButton>
        )}
        <Spectators />
        <EmoteMenu onEmote={sendEmote} keys />
        <FullscreenButton />
        <MenuButton label={watching ? 'Stop watching' : 'Leave game'} onClick={leaveGame}>
          <DoorOpen />
        </MenuButton>
      </nav>

      {chatOpen && !watching && (
        <aside className="game-chat">
          <div className="flex items-center justify-between border-b py-2 pr-2 pl-4 font-bold">
            Game chat
            <Button variant="ghost" size="icon" onClick={toggleChat} aria-label="Close chat"><X /></Button>
          </div>
          <LobbyChat {...chat} compact />
        </aside>
      )}
    </div>
  );
}

function PlayerStrip({ view, players }: { view: BlankedView; players: GamePlayer[] }) {
  return (
    <ul className="bo-players">
      {view.seats.map((s, seat) => {
        const p = players[seat];
        const judge = seat === view.judge;
        return (
          <li
            key={s.id}
            className={cn(
              'bo-player',
              seat === view.you && 'bo-player-me',
              judge && 'bo-player-judge',
            )}
          >
            <Avatar
              avatar={p?.isBot ? p.avatar : resolveAvatar(s.id, p?.avatar ?? '')}
              name={p?.name ?? ''}
              className="size-8"
            />
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold">
                {seat === view.you ? 'You' : p?.name}
              </span>
              <span className="block text-xs text-white/60 tabular-nums">
                {s.score}/{view.winScore} pts
              </span>
            </span>
            {judge ? (
              <Crown className="size-4 shrink-0 text-[#f2a93b]" aria-label="Judge" />
            ) : view.phase === 'pick' && s.submitted ? (
              <Check className="size-4 shrink-0 text-[#4fc27e]" aria-label="Submitted" />
            ) : null}
            <PlayerEmote seat={seat} />
          </li>
        );
      })}
    </ul>
  );
}

function PlayerEmote({ seat }: { seat: number }) {
  const last = useGame((state) => state.emotes[seat]);
  if (!last) return null;
  return <div key={last.id} className="game-emote senses-emote"><Sticker emote={last.emote} /></div>;
}

function FinalScreen({ view, players }: { view: BlankedView; players: GamePlayer[] }) {
  const reset = useGame((state) => state.reset);
  const rows = view.seats
    .map((s, seat) => ({ seat, score: s.score }))
    .sort((a, b) => b.score - a.score);
  const winnerName = view.winner === view.you ? 'You won!' : `${players[view.winner]?.name ?? 'Someone'} won!`;

  return (
    <div className="bo-final">
      <div className="text-center">
        <Trophy className="mx-auto size-12 text-[#f2a93b]" />
        <h1 className="mt-2 text-3xl font-black">{winnerName}</h1>
      </div>

      <div className="bo-final-scores">
        {rows.map((r, place) => {
          const p = players[r.seat];
          return (
            <div key={r.seat} className={cn('bo-final-row', r.seat === view.you && 'bo-final-row-me')}>
              <span className="w-6 font-bold text-white/55 tabular-nums">{place + 1}.</span>
              <Avatar
                avatar={p?.isBot ? p.avatar : resolveAvatar(p?.id ?? '', p?.avatar ?? '')}
                name={p?.name ?? ''}
                className="size-7"
              />
              <span className="flex-1 truncate font-semibold">{r.seat === view.you ? 'You' : p?.name}</span>
              <span className="font-black tabular-nums text-[#ffd68a]">{r.score} pts</span>
            </div>
          );
        })}
      </div>

      {(view.highlights?.length ?? 0) > 0 && (
        <div>
          <h2 className="mb-2 text-xs font-bold tracking-wider uppercase text-white/55">Winning combos</h2>
          <div className="bo-highlights">
            {view.highlights!.map((h) => (
              <div key={h.round} className="bo-highlight">
                <div>{renderFilledPrompt(h.black, h.cards)}</div>
                <div className="bo-highlight-meta">
                  Round {h.round + 1} · Won by <b>{h.winner === view.you ? 'You' : players[h.winner]?.name}</b> (Judge: {h.judge === view.you ? 'You' : players[h.judge]?.name})
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <Button className="bo-submit-btn w-full" onClick={reset}>Back to the lobby</Button>
    </div>
  );
}
