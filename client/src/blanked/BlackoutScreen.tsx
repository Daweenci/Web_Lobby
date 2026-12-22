import { useEffect, useRef, useState } from 'react';
import { Check, Crown, DoorOpen, Eye, Hand, MessageCircle, RefreshCw, Send, Sparkles, Trophy, X } from 'lucide-react';
import { toast } from 'sonner';
import { LobbyChat, type LobbyChatProps } from '@/components/LobbyChat';
import { Avatar } from '@/components/Avatar';
import { Button } from '@/components/ui/button';
import { resolveAvatar } from '@/avatars';
import { useLanguage, useT, type Language } from '@/i18n';
import { blankedBlackText, blankedWhiteText, WHITE_DE_LOWER } from '@/i18n/blankedDe';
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

function formatInline(card: WhiteCard, atSentenceStart: boolean, lang: Language) {
  let clean = blankedWhiteText(card, lang).trim().replace(/\.$/, '');
  if (!atSentenceStart && clean) {
    const shouldLower = lang === 'de'
      ? WHITE_DE_LOWER.has(card.id)
      : /^(A |An |The |My |Your |[A-Z][a-z]+ing\b)/.test(clean);
    if (shouldLower) {
      clean = clean[0].toLowerCase() + clean.slice(1);
    }
  }
  return clean;
}

function renderFilledPrompt(black: BlackCard, cards: (WhiteCard | undefined)[], lang: Language) {
  const promptText = blankedBlackText(black, lang);
  const parts = promptText.split('___');
  return parts.map((part, i) => {
    const card = cards[i];
    const trimmed = part.trimEnd();
    const startsSentence = /(?:[.!?:"]|:\s*„)$/.test(trimmed);
    const atStart = i === 0 ? trimmed === '' || startsSentence : startsSentence;
    const clean = card ? formatInline(card, atStart, lang) : '';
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
  const t = useT();
  const lang = useLanguage();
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
  const judgeName = isJudge ? t('common.you') : (judgePlayer?.name ?? t('blackout.judge'));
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
      toast(t('blackout.redrawAll'), { position: 'top-center', duration: 2800 });
    }
    prevRedraw.current = view.redrawCount;
  }, [view.redrawCount, t]);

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
        return <div className="bo-banner bo-banner-wait"><Eye className="size-4" /> {t('blackout.watchingPick', { done: submittedCount, total: totalSubmitters })}</div>;
      }
      if (isJudge) {
        return (
          <div className="bo-banner bo-banner-judge-you">
            <Crown className="size-4" /> {t('blackout.judgeWait', { done: submittedCount, total: totalSubmitters })}
          </div>
        );
      }
      if (mySeat?.submitted) {
        return (
          <div className="bo-banner bo-banner-wait">
            <Check className="size-4 text-[#4fc27e]" /> {t('blackout.submittedWait', { done: submittedCount, total: totalSubmitters })}
          </div>
        );
      }
      return (
        <div className="bo-banner bo-banner-pick">
          <Hand className="size-4" /> {view.black.pick === 2 ? t('blackout.yourTurnTwo', { picked: selected.length }) : t('blackout.yourTurnOne')}
        </div>
      );
    }
    if (view.phase === 'judge') {
      if (isJudge && isSeated) {
        return (
          <div className="bo-banner bo-banner-judge-you">
            <Crown className="size-4" /> {t('blackout.judgePick')}
          </div>
        );
      }
      return (
        <div className="bo-banner bo-banner-wait">
          <Sparkles className="size-4 text-[#f2a93b]" />
          <span>{t('blackout.isJudging', { name: judgeName })}<span className="bo-dots" /></span>
        </div>
      );
    }
    const win = view.entries?.find((e) => e.winner);
    const isMyWin = win && win.seat === view.you;
    const wName = win && win.seat >= 0 ? (players[win.seat]?.name ?? t('common.someone')) : t('common.someone');
    return (
      <div className="bo-banner bo-banner-reveal">
        <Crown className="size-4" /> {isMyWin ? t('blackout.roundWinnerYou') : t('blackout.roundWinner', { name: wName })}
      </div>
    );
  };

  return (
    <div className="bo-screen">
      <header className="bo-head">
        <span className="bo-title">
          {t('blackout.title')} <span className="bo-title-tag">18+</span>
        </span>
        <span className="bo-chip">{t('common.round', { n: view.round + 1 })}</span>
        <span className="bo-chip">{t('blackout.firstTo', { score: view.winScore })}</span>
        {view.phase !== 'done' && (
          <span className="bo-chip bo-chip-judge">
            <Crown className="size-3.5" /> {t('blackout.judgeLabel', { name: judgeName })}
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
            title={view.redrawUsed ? t('blackout.redrawUsedTitle') : t('blackout.redrawVoteTitle')}
          >
            <RefreshCw className="size-3.5" />
            {view.redrawUsed
              ? t('blackout.redrawUsed')
              : iVotedRedraw
                ? t('blackout.redrawYesCancel', { yes: votesYes, total: view.seats.length })
                : voteActive
                  ? t('blackout.redrawVoteYes', { yes: votesYes, total: view.seats.length })
                  : t('blackout.redrawButton')}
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
              <section key={view.round} className="bo-black-card" aria-label={t('blackout.promptCardAria')}>
                <div>
                  <div className="bo-black-top">
                    <span className="bo-black-kicker">{t('blackout.prompt')}</span>
                    {view.black.pick > 1 && <span className="bo-pick-badge">{t('blackout.pickN', { n: view.black.pick })}</span>}
                  </div>
                  <p className="bo-black-text">{renderFilledPrompt(view.black, previewCards, lang)}</p>
                </div>
                <div className="bo-black-foot">
                  <span>{t('blackout.title')}</span>
                  <span>{view.black.pick === 2 ? t('blackout.doubleCard') : '18+'}</span>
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
                          {view.black.pick === 2 ? t('blackout.cardsLocked2') : t('blackout.cardLocked1')}
                        </span>
                      </div>
                    ))}
                    {Array.from({ length: Math.max(0, totalSubmitters - submittedCount) }, (_, i) => (
                      <div key={`wait-${i}`} className="bo-slot-empty">
                        <span>{view.black.pick > 1 ? t('blackout.waitingCards') : t('blackout.waitingCard')}<span className="bo-dots" /></span>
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
                            {t('blackout.reading')}<span className="bo-dots" />
                          </span>
                        )}

                        {view.phase === 'reveal' && entry.winner && (
                          <span className="bo-winner-stamp">
                            <Crown className="size-3.5" /> {t('blackout.winner')}
                          </span>
                        )}

                        <div className="bo-entry-texts">
                          {entry.cards.map((c, ci) => (
                            <div key={c.id} className="bo-entry-line">
                              {entry.cards.length > 1 && <span className="bo-step-num">{ci + 1}</span>}
                              {blankedWhiteText(c, lang)}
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
                            <span className="truncate">{entry.seat === view.you ? t('common.you') : author.name}</span>
                          </div>
                        ) : (
                          <div>
                            {pickable && (
                              <span className="bo-entry-pick-cta">
                                <Crown className="size-3.5" /> {t('blackout.pickWinner')}
                              </span>
                            )}
                            <div className="bo-entry-foot">
                              <span>{t('blackout.title')}</span>
                              <span>{t('blackout.anonymous')}</span>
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
              <section className="bo-hand-dock" aria-label={t('blackout.yourHand')}>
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
                        ? t('blackout.playTwo', { picked: selected.length })
                        : selected.length === 1 ? t('blackout.playSelected') : t('blackout.selectBelow')}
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
                        <span>{blankedWhiteText(card, lang)}</span>
                        <span className="bo-hand-card-foot"><span>{t('blackout.title')}</span></span>
                      </button>
                    );
                  })}
                </div>
              </section>
            ) : isSeated && (view.hand?.length ?? 0) > 0 ? (
              <section className="bo-peek-dock" aria-label={t('blackout.yourHand')}>
                <span className="bo-peek-label">
                  {view.hand!.length === 1 ? t('blackout.yourHandCountOne') : t('blackout.yourHandCount', { count: view.hand!.length })}
                </span>
                <div className="bo-peek-fan">
                  {view.hand!.map((c) => (
                    <div key={c.id} className="bo-peek-card">{blankedWhiteText(c, lang)}</div>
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
          <MenuButton label={unread ? t('chat.chatUnread', { count: unread }) : t('chat.chat')} onClick={toggleChat}>
            <MessageCircle />
            {unread > 0 && <b className="game-menu-count">{unread}</b>}
          </MenuButton>
        )}
        <Spectators />
        <EmoteMenu onEmote={sendEmote} keys />
        <FullscreenButton />
        <MenuButton label={watching ? t('ludo.stopWatching') : t('ludo.leaveGame')} onClick={leaveGame}>
          <DoorOpen />
        </MenuButton>
      </nav>

      {chatOpen && !watching && (
        <aside className="game-chat">
          <div className="flex items-center justify-between border-b py-2 pr-2 pl-4 font-bold">
            {t('chat.gameChat')}
            <Button variant="ghost" size="icon" onClick={toggleChat} aria-label={t('chat.closeChat')}><X /></Button>
          </div>
          <LobbyChat {...chat} compact />
        </aside>
      )}
    </div>
  );
}

function PlayerStrip({ view, players }: { view: BlankedView; players: GamePlayer[] }) {
  const t = useT();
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
                {seat === view.you ? t('common.you') : p?.name}
              </span>
              <span className="block text-xs text-white/60 tabular-nums">
                {s.score}/{view.winScore} {t('common.pts')}
              </span>
            </span>
            {judge ? (
              <Crown className="size-4 shrink-0 text-[#f2a93b]" aria-label={t('blackout.judge')} />
            ) : view.phase === 'pick' && s.submitted ? (
              <Check className="size-4 shrink-0 text-[#4fc27e]" aria-label={t('blackout.submittedAria')} />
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
  const t = useT();
  const lang = useLanguage();
  const reset = useGame((state) => state.reset);
  const rows = view.seats
    .map((s, seat) => ({ seat, score: s.score }))
    .sort((a, b) => b.score - a.score);
  const winnerName = view.winner === view.you
    ? t('common.youWon')
    : t('common.playerWon', { name: players[view.winner]?.name ?? t('common.someone') });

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
              <span className="flex-1 truncate font-semibold">{r.seat === view.you ? t('common.you') : p?.name}</span>
              <span className="font-black tabular-nums text-[#ffd88d]">{r.score} {t('common.pts')}</span>
            </div>
          );
        })}
      </div>

      {(view.highlights?.length ?? 0) > 0 && (
        <div>
          <h2 className="mb-2 text-xs font-bold tracking-wider uppercase text-white/55">{t('blackout.winningCombos')}</h2>
          <div className="bo-highlights">
            {view.highlights!.map((h) => (
              <div key={h.round} className="bo-highlight">
                <div>{renderFilledPrompt(h.black, h.cards, lang)}</div>
                <div className="bo-highlight-meta">
                  {t('blackout.comboMeta', {
                    round: h.round + 1,
                    winner: h.winner === view.you ? t('common.you') : players[h.winner]?.name ?? t('common.someone'),
                    judge: h.judge === view.you ? t('common.you') : players[h.judge]?.name ?? t('common.someone'),
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <Button className="bo-submit-btn w-full" onClick={reset}>{t('common.backToLobby')}</Button>
    </div>
  );
}
