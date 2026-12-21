import { useEffect, useRef, useState } from 'react';
import { Check, Crown, DoorOpen, Eye, Hand, MessageCircle, RefreshCw, Send, Sparkles, Trophy, X } from 'lucide-react';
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
    <div className="bo-time" data-urgent={(left < 8000 && phase !== 'reveal') || undefined}>
      <div ref={bar} className="bo-time-fill" />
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
  const [hoveredEntry, setHoveredEntry] = useState<number | null>(null);
  const [thinkingIdx, setThinkingIdx] = useState(0);
  const prevRedraw = useRef(view.redrawCount);
  const prevRejected = useRef(rejected?.id ?? 0);
  const unread = chatOpen ? 0 : Math.max(0, messageCount - seen);
  const toggleChat = () => { setSeen(messageCount); setChatOpen(!chatOpen); };

  const isSeated = view.you >= 0 && !watching;
  const isJudge = view.you === view.judge;
  const mySeat = isSeated ? view.seats[view.you] : undefined;
  const judgePlayer = players[view.judge];
  const judgeName = isJudge ? 'You' : (judgePlayer?.name ?? 'Judge');
  const entryCount = view.entries?.length ?? 0;

  useEffect(() => {
    setSelected([]);
    setHoveredEntry(null);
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

  // Lebendige „Judge überlegt“-Animation: der Blick wandert über die aufgedeckten Karten
  const otherJudging = view.phase === 'judge' && (!isJudge || !isSeated) && entryCount > 0;
  useEffect(() => {
    if (!otherJudging) return;
    setThinkingIdx(0);
    const timer = setInterval(() => {
      setThinkingIdx((cur) => (cur + 1) % entryCount);
    }, 1150);
    return () => clearInterval(timer);
  }, [otherJudging, entryCount, view.round]);

  const votesYes = view.seats.filter((s) => s.redrawVote).length;
  const iVotedRedraw = mySeat?.redrawVote ?? false;
  const voteActive = votesYes > 0 && !view.redrawUsed;

  const nonJudgeSeats = view.seats.filter((_, i) => i !== view.judge);
  const submittedCount = nonJudgeSeats.filter((s) => s.submitted).length;
  const totalSubmitters = nonJudgeSeats.length;

  const canPickNow = view.phase === 'pick' && isSeated && !isJudge && !mySeat?.submitted;

  const toggleCard = (id: number) => {
    if (!canPickNow) return;
    setSelected((cur) => {
      if (cur.includes(id)) return cur.filter((x) => x !== id);
      if (view.black.pick === 1) return [id];
      if (cur.length >= view.black.pick) return [...cur.slice(1), id];
      return [...cur, id];
    });
  };

  // Live-Vorschau in der schwarzen Karte: eigene Auswahl in Pick, Hover beim Judging, Sieger im Reveal
  const selectedCards = selected.map((id) => view.hand?.find((c) => c.id === id));
  const previewCards = view.phase === 'pick'
    ? (mySeat?.submitted ? (view.mySubmitted ?? []) : selectedCards)
    : view.phase === 'judge'
      ? (hoveredEntry !== null
        ? (view.entries?.find((e) => e.index === hoveredEntry)?.cards ?? [])
        : otherJudging
          ? (view.entries?.[thinkingIdx]?.cards ?? [])
          : [])
      : view.phase === 'reveal'
        ? (view.entries?.find((e) => e.winner)?.cards ?? [])
        : [];

  // Klare, unübersehbare Rollen- & Phasen-Ansage
  const renderPhaseBanner = () => {
    if (view.phase === 'pick') {
      if (!isSeated) {
        return <div className="bo-banner bo-banner-wait"><Eye className="size-4" /> Watching · {submittedCount}/{totalSubmitters} cards played</div>;
      }
      if (isJudge) {
        return (
          <div className="bo-banner bo-banner-judge-you">
            <Crown className="size-4" /> You are the Judge · Waiting for cards ({submittedCount}/{totalSubmitters})
          </div>
        );
      }
      if (mySeat?.submitted) {
        return (
          <div className="bo-banner bo-banner-wait">
            <Check className="size-4 text-[#4fc27e]" /> Card played · Waiting for others ({submittedCount}/{totalSubmitters})
          </div>
        );
      }
      return (
        <div className="bo-banner bo-banner-pick">
          <Hand className="size-4" /> Your turn · Pick {view.black.pick === 2 ? `2 cards in order (${selected.length}/2)` : '1 white card'}
        </div>
      );
    }
    if (view.phase === 'judge') {
      if (isJudge && isSeated) {
        return (
          <div className="bo-banner bo-banner-judge-you">
            <Crown className="size-4" /> You are the Judge · Click the funniest card!
          </div>
        );
      }
      return (
        <div className="bo-banner bo-banner-wait">
          <Sparkles className="size-4 text-[#f2a93b]" />
          <span>{judgeName} is judging<span className="bo-dots" /></span>
        </div>
      );
    }
    const win = view.entries?.find((e) => e.winner);
    const wName = win && win.seat >= 0 ? (win.seat === view.you ? 'You' : players[win.seat]?.name) : 'Someone';
    return (
      <div className="bo-banner bo-banner-reveal">
        <Crown className="size-4" /> {wName} won this round! (+1 pt)
      </div>
    );
  };

  return (
    <div className="bo-screen">
      <header className="bo-head">
        <span className="bo-title">
          Blackout <span className="bo-title-tag">18+</span>
        </span>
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

      {view.phase !== 'done' && (
        <div className="bo-banner-wrap">
          {renderPhaseBanner()}
          <TimeBar key={`${view.round}-${view.phase}-${view.until}`} until={view.until} phase={view.phase} />
        </div>
      )}

      <main className="bo-stage">
        {view.phase === 'done' ? (
          <FinalScreen view={view} players={players} />
        ) : (
          <>
            {/* Spieltisch: Schwarze Spielkarte + Auslage daneben */}
            <div className="bo-table">
              <section key={view.round} className="bo-black-card" aria-label="Black prompt card">
                <div>
                  <div className="bo-black-top">
                    <span className="bo-black-kicker">Prompt</span>
                    {view.black.pick > 1 && <span className="bo-pick-badge">Pick {view.black.pick}</span>}
                  </div>
                  <p className="bo-black-text">{renderFilledPrompt(view.black, previewCards)}</p>
                </div>
                <div className="bo-black-foot">
                  <span>Blackout</span>
                  <span>{view.black.pick === 2 ? 'Double Card' : '18+'}</span>
                </div>
              </section>

              {/* Auslage: in Pick verdeckte Karten auf dem Tisch, in Judge/Reveal aufgedeckte Spielkarten */}
              <div className="bo-pile-area">
                {view.phase === 'pick' ? (
                  <>
                    {Array.from({ length: submittedCount }, (_, i) => (
                      <div key={`sub-${i}`} className="bo-facedown" style={{ animationDelay: `${i * 70}ms` }}>
                        <span className="bo-facedown-emblem"><Sparkles className="size-5" /></span>
                        <span className="bo-facedown-label">
                          {view.black.pick === 2 ? '2 cards locked' : 'Card locked'}
                        </span>
                      </div>
                    ))}
                    {Array.from({ length: Math.max(0, totalSubmitters - submittedCount) }, (_, i) => (
                      <div key={`wait-${i}`} className="bo-slot-empty">
                        <span>Waiting for card{view.black.pick > 1 ? 's' : ''}<span className="bo-dots" /></span>
                      </div>
                    ))}
                  </>
                ) : (
                  (view.entries ?? []).map((entry, idx) => {
                    const pickable = view.phase === 'judge' && isJudge && isSeated;
                    const thinkingHere = otherJudging && thinkingIdx === idx;
                    const author = entry.seat >= 0 ? players[entry.seat] : undefined;
                    const Tag = pickable ? 'button' : 'div';
                    return (
                      <Tag
                        key={`${view.round}-${entry.index}`}
                        {...(pickable
                          ? {
                              type: 'button' as const,
                              onClick: () => pickWinner(entry.index),
                              onMouseEnter: () => setHoveredEntry(entry.index),
                              onMouseLeave: () => setHoveredEntry((cur) => (cur === entry.index ? null : cur)),
                            }
                          : {})}
                        style={{ animationDelay: `${idx * 110}ms` }}
                        className={cn(
                          'bo-entry-card-wrap',
                          pickable && 'bo-entry-pickable',
                          thinkingHere && 'bo-entry-thinking',
                          view.phase === 'reveal' && entry.winner && 'bo-entry-winner',
                          view.phase === 'reveal' && !entry.winner && 'bo-entry-loser',
                        )}
                      >
                        {thinkingHere && judgePlayer && (
                          <span className="bo-thinking-pill">
                            <Avatar
                              avatar={judgePlayer.isBot ? judgePlayer.avatar : resolveAvatar(judgePlayer.id, judgePlayer.avatar)}
                              name={judgePlayer.name}
                              className="size-4"
                            />
                            reading<span className="bo-dots" />
                          </span>
                        )}

                        {view.phase === 'reveal' && entry.winner && (
                          <span className="bo-winner-stamp">
                            <Crown className="size-3.5" /> Winner
                          </span>
                        )}

                        <div className="bo-entry-texts">
                          {entry.cards.map((c, ci) => (
                            <div key={c.id} className="bo-entry-line">
                              {entry.cards.length > 1 && <span className="bo-step-num">{ci + 1}</span>}
                              {c.text}
                            </div>
                          ))}
                        </div>

                        {view.phase === 'reveal' && author ? (
                          <div className="bo-entry-author">
                            <Avatar
                              avatar={author.isBot ? author.avatar : resolveAvatar(author.id, author.avatar)}
                              name={author.name}
                              className="size-6"
                            />
                            <span className="truncate">{entry.seat === view.you ? 'You' : author.name}</span>
                          </div>
                        ) : (
                          <div>
                            {pickable && (
                              <span className="bo-entry-pick-cta">
                                <Crown className="size-3.5" /> Pick Winner
                              </span>
                            )}
                            <div className="bo-entry-foot">
                              <span>Blackout</span>
                              <span>Anonymous</span>
                            </div>
                          </div>
                        )}
                      </Tag>
                    );
                  })
                )}
              </div>
            </div>

            {/* Eigene Fächerhand (aktiv zum Ausspielen in Pick, sonst als kompakte Vorschau für Redraw) */}
            {canPickNow ? (
              <section className="bo-hand-dock" aria-label="Your hand">
                <div className="bo-submit-bar">
                  <button
                    type="button"
                    className="bo-submit-btn"
                    disabled={selected.length !== view.black.pick}
                    onClick={() => submitCards(selected)}
                  >
                    <span className="inline-flex items-center gap-2">
                      <Send className="size-4" />
                      {view.black.pick === 2
                        ? `Play 2 cards (${selected.length}/2)`
                        : selected.length === 1 ? 'Play selected card' : 'Select a card below'}
                    </span>
                  </button>
                </div>
                <div className="bo-hand-fan">
                  {(view.hand ?? []).map((card, i) => {
                    const order = selected.indexOf(card.id);
                    const tilt = i - ((view.hand?.length ?? 5) - 1) / 2;
                    return (
                      <button
                        key={card.id}
                        type="button"
                        className={cn('bo-hand-card', order >= 0 && 'bo-hand-card-selected')}
                        style={{ '--tilt': tilt, animationDelay: `${i * 45}ms` } as React.CSSProperties}
                        onClick={() => toggleCard(card.id)}
                      >
                        {order >= 0 && (
                          <span className="bo-order-badge">{view.black.pick > 1 ? order + 1 : '✓'}</span>
                        )}
                        <span>{card.text}</span>
                        <span className="bo-hand-card-foot"><span>Blackout</span></span>
                      </button>
                    );
                  })}
                </div>
              </section>
            ) : isSeated && (view.hand?.length ?? 0) > 0 ? (
              <section className="bo-peek-dock" aria-label="Your hand">
                <span className="bo-peek-label">Your hand ({view.hand!.length} cards)</span>
                <div className="bo-peek-fan">
                  {view.hand!.map((c) => (
                    <div key={c.id} className="bo-peek-card">{c.text}</div>
                  ))}
                </div>
              </section>
            ) : null}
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
              <span className="font-black tabular-nums text-[#ffd88d]">{r.score} pts</span>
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
