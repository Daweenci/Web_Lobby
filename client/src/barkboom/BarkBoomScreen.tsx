import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Ban,
  Bomb,
  ChevronDown,
  ChevronUp,
  Crosshair,
  DoorOpen,
  Eye,
  Flame,
  Hand,
  History,
  MessageCircle,
  PawPrint,
  ShieldCheck,
  Shuffle,
  Skull,
  Sparkles,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import { toast } from 'sonner';
import { Avatar } from '@/components/Avatar';
import { LobbyChat, type LobbyChatProps } from '@/components/LobbyChat';
import { Button } from '@/components/ui/button';
import { resolveAvatar } from '@/avatars';
import { useT } from '@/i18n';
import { cn } from '@/lib/utils';
import { EmoteMenu, FullscreenButton, MenuButton, Spectators } from '@/game/GameScreen';
import { serverNow, useGame } from '@/game/gameStore';
import { Sticker } from '@/game/Stickers';
import type { Emote } from '@/game/emotes';
import type { GamePlayer } from '@/game/types';
import { BarkCardBack, BarkCardView } from './BarkCard';
import { BARK_CARDS, barkCardInfo, isBreedKind, REQUESTABLE_KINDS } from './cards';
import { TableShow } from './TableShow';
import { pileTilt, useTable } from './tableEngine';
import type { BarkCard, BarkCardKind, BarkFeedEntry, BarkNopeMode, BarkView } from './types';
import '@/game/game.css';
import './barkboom.css';

type Props = LobbyChatProps & {
  playCards: (cards: number[], target: number, wanted: string) => void;
  drawCard: () => void;
  playNope: () => void;
  passNope: () => void;
  giveFavor: (cardID: number) => void;
  insertBoom: (index: number) => void;
  dismissPeek: () => void;
  setNopeMode: (mode: BarkNopeMode) => void;
  sendEmote: (emote: Emote) => void;
  leaveGame: () => void;
};

type DragState = {
  cards: BarkCard[];
  mode: 'play' | 'target' | 'favor';
  startX: number;
  startY: number;
  x: number;
  y: number;
  dx: number;
  active: boolean;
  hoverPlay: boolean;
  hoverSeat: number;
};

function CountdownBar({ until, totalMs, nope = false }: { until: number; totalMs?: number; nope?: boolean }) {
  const bar = useRef<HTMLDivElement>(null);
  const [secLeft, setSecLeft] = useState(() => Math.max(0, Math.ceil((until - serverNow()) / 1000)));

  useEffect(() => {
    const left = Math.max(0, until - serverNow());
    setSecLeft(Math.max(0, Math.ceil(left / 1000)));
    const run = bar.current?.animate(
      [{ transform: `scaleX(${Math.min(1, left / Math.max(1, totalMs ?? left))})` }, { transform: 'scaleX(0)' }],
      { duration: left, fill: 'forwards' },
    );
    const tick = setInterval(() => {
      setSecLeft(Math.max(0, Math.ceil((until - serverNow()) / 1000)));
    }, 200);
    return () => {
      run?.cancel();
      clearInterval(tick);
    };
  }, [until, totalMs]);

  const urgent = !nope && secLeft > 0 && secLeft <= 6;
  return (
    <div className="bb-timer-row">
      <div className="bb-timer-track">
        <div ref={bar} className="bb-timer-fill" data-nope={nope || undefined} data-urgent={urgent || undefined} />
      </div>
      <span className={cn('bb-timer-sec', urgent && 'bb-timer-sec-urgent')}>{secLeft}s</span>
    </div>
  );
}

const TURN_MS = 30000; // voller Balken im Zug, jede andere Frist beginnt immer voll
const HELD_MS = 1500; // so lange wartet eine abgelegte Karte auf die Antwort des Servers

export function BarkBoomScreen({
  playCards,
  drawCard,
  playNope,
  passNope,
  giveFavor,
  insertBoom,
  dismissPeek,
  setNopeMode,
  sendEmote,
  leaveGame,
  ...chat
}: Props) {
  const t = useT();
  const view = useGame((s) => s.bark)!;
  const players = useGame((s) => s.players);
  const rejected = useGame((s) => s.rejected);
  const watching = useGame((s) => s.watching !== null);
  const messageCount = useGame((s) => s.chat.length);

  const [chatOpen, setChatOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [cardPreview, setCardPreview] = useState<{ kind: BarkCardKind; top: number; left: number } | null>(null);
  const [seen, setSeen] = useState(messageCount);
  const [selected, setSelected] = useState<number[]>([]);
  const [tripleTarget, setTripleTarget] = useState<{ cards: number[]; seat: number } | null>(null);
  const [fiveSpend, setFiveSpend] = useState<number[] | null>(null);
  const [insertPos, setInsertPos] = useState<number>(0);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [held, setHeld] = useState<DragState | null>(null); // abgelegt, der Server hat noch nicht geantwortet
  const [timeBonusPop, setTimeBonusPop] = useState(0);

  const prevRejected = useRef(rejected?.id ?? 0);
  const prevTurnUntil = useRef(0);
  const prevTurnSeat = useRef(-1);
  const lastClickRef = useRef<{ id: number; at: number }>({ id: -1, at: 0 });
  const dragRef = useRef<DragState | null>(null);
  const handRef = useRef<HTMLDivElement>(null);
  const historyListRef = useRef<HTMLDivElement>(null);
  const slotLefts = useRef(new Map<number, number>());

  const discard = useTable((s) => s.discard);
  const airborne = useTable((s) => s.hidden);
  const fuse = useTable((s) => s.fuse);
  const casting = useTable((s) => s.shows.some((x) => (x.type === 'cast' && !x.leaving) || x.type === 'boom' || x.type === 'defuse'));
  const defusing = useTable((s) => s.shows.some((x) => x.type === 'defuse'));
  const shuffling = useTable((s) => s.shows.some((x) => x.type === 'shuffle'));
  // Nur die Startkarten werden ausgeteilt, alle späteren kommen angeflogen
  const [dealt] = useState(() => new Map((view.hand ?? []).map((c, i) => [c.id, i])));

  const feed = view.feed ?? [];
  const unread = chatOpen ? 0 : Math.max(0, messageCount - seen);
  const toggleChat = () => { setSeen(messageCount); setChatOpen(!chatOpen); };

  const isSeated = view.you >= 0 && !watching;
  const mySeat = isSeated ? view.seats[view.you] : undefined;
  const iAmAlive = mySeat?.alive ?? false;
  const isMyTurn = isSeated && iAmAlive && view.phase === 'turn' && view.turn === view.you;
  const myRound = isSeated && iAmAlive && view.turn === view.you && view.phase !== 'done'; // auch während eine Karte aufgelöst wird
  const outOfGame = isSeated && !iAmAlive && fuse !== view.you;
  const isMyFavor = isSeated && iAmAlive && view.phase === 'favor' && view.favorFrom === view.you;
  // Das Fenster zum Verstecken wartet, bis die Belly Rub fertig gezeigt ist
  const isMyInsert = !defusing && isSeated && iAmAlive && view.phase === 'insert' && view.insertSeat === view.you;

  const sortedHand = useMemo(() => {
    const raw = view.hand ?? [];
    return [...raw].sort((a, b) => BARK_CARDS[a.kind].order - BARK_CARDS[b.kind].order || a.id - b.id);
  }, [view.hand]);

  // Häufigkeit jeder Kartenart in der Hand (für Paar-/Drilling-Hinweise)
  const handCounts = useMemo(() => {
    const m = new Map<BarkCardKind, BarkCard[]>();
    for (const c of sortedHand) {
      const list = m.get(c.kind) ?? [];
      list.push(c);
      m.set(c.kind, list);
    }
    return m;
  }, [sortedHand]);

  const nameOf = (seat: number) =>
    seat === view.you ? t('common.you') : (players[seat]?.name ?? t('common.someone'));

  // Auswahl bereinigen
  useEffect(() => {
    setSelected((cur) => {
      const valid = cur.filter((id) => sortedHand.some((c) => c.id === id));
      return valid.length === cur.length ? cur : valid;
    });
  }, [sortedHand]);

  useEffect(() => {
    setSelected([]);
    setTripleTarget(null);
    setFiveSpend(null);
    setDrag(null);
    dragRef.current = null;
  }, [view.phase, view.turn]);

  useEffect(() => {
    if (isMyInsert) setInsertPos(0);
  }, [isMyInsert, view.deckCount]);

  // "+10s"-Popup, wenn der eigene Zug durch Ausspielen einer Karte verlängert wurde
  useEffect(() => {
    if (view.phase === 'turn' && view.turn === view.you) {
      if (prevTurnSeat.current === view.you && prevTurnUntil.current > 0 && view.until > prevTurnUntil.current + 2500) {
        setTimeBonusPop((n) => n + 1);
      }
      prevTurnUntil.current = view.until;
      prevTurnSeat.current = view.turn;
    } else if (view.phase === 'turn') {
      setTimeBonusPop(0); // sonst springt es beim nächsten eigenen Zug noch einmal auf
      prevTurnSeat.current = view.turn;
      prevTurnUntil.current = view.until;
    }
  }, [view.phase, view.turn, view.until, view.you]);

  // Kommt oder geht eine Karte, rutschen die übrigen weich an ihren neuen Platz
  useLayoutEffect(() => {
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const lefts = new Map<number, number>();
    for (const slot of handRef.current?.children ?? []) {
      const el = slot as HTMLElement;
      const id = Number(el.dataset.slot);
      lefts.set(id, el.offsetLeft);
      const old = slotLefts.current.get(id);
      if (calm || old === undefined || Math.abs(old - el.offsetLeft) < 2) continue;
      el.animate([{ translate: `${old - el.offsetLeft}px 0` }, { translate: '0 0' }], { duration: 380, easing: 'cubic-bezier(.3,1.25,.4,1)' });
    }
    slotLefts.current = lefts;
  }, [sortedHand]);

  useEffect(() => {
    if (!held) return;
    const timer = setTimeout(() => setHeld(null), HELD_MS);
    return () => clearTimeout(timer);
  }, [held]);

  useEffect(() => {
    setCardPreview(null);
    const list = historyListRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [historyOpen, feed.length]);

  useEffect(() => {
    if (rejected && rejected.id !== prevRejected.current) {
      prevRejected.current = rejected.id;
      setHeld(null);
      toast(rejected.message, { position: 'top-center', duration: 2400 });
    }
  }, [rejected]);

  const validTargets = useMemo(() => (
    view.seats
      .map((s, idx) => ({ idx, seat: s, player: players[idx] }))
      .filter((x) => x.idx !== view.you && x.seat.alive && x.seat.cards > 0)
  ), [view.seats, view.you, players]);

  const selectedCards: BarkCard[] = selected
    .map((id) => sortedHand.find((c) => c.id === id))
    .filter((c): c is BarkCard => c !== undefined);

  const selectedKind = selectedCards[0]?.kind;

  // Für die 5er-Kombo: 1 Karte pro unterschiedlicher Art (Bildkarten zuerst, Defuse ganz zuletzt)
  const distinctHandCards = useMemo(() => {
    const out: BarkCard[] = [];
    for (const [kind, list] of handCounts.entries()) {
      if (kind === 'boom' || list.length === 0) continue;
      out.push(list[0]);
    }
    const prio = (k: BarkCardKind) => {
      if (isBreedKind(k)) return 0;
      if (k === 'defuse') return 99;
      return 10 + BARK_CARDS[k].order;
    };
    return out.sort((a, b) => prio(a.kind) - prio(b.kind));
  }, [handCounts]);

  // Alle in der Ablage verfügbaren Kartenarten (für 5er-Kombo zum Aufheben)
  const salvageableDiscard = useMemo(() => {
    const byKind = new Map<BarkCardKind, { card: BarkCard; count: number }>();
    for (const c of view.discard ?? []) {
      if (c.kind === 'boom') continue;
      const cur = byKind.get(c.kind);
      if (cur) {
        cur.count++;
        cur.card = c; // neuestes Exemplar zeigen
      } else {
        byKind.set(c.kind, { card: c, count: 1 });
      }
    }
    return [...byKind.values()].sort((a, b) => BARK_CARDS[a.card.kind].order - BARK_CARDS[b.card.kind].order);
  }, [view.discard]);

  const canFiveCombo = isMyTurn && distinctHandCards.length >= 5 && salvageableDiscard.length > 0;

  const openFivePicker = () => {
    setSelected([]);
    setTripleTarget(null);
    setFiveSpend(distinctHandCards.slice(0, 5).map((c) => c.id));
  };

  const toggleFiveCard = (cardId: number) => {
    setFiveSpend((cur) => {
      if (!cur) return null;
      if (cur.includes(cardId)) return cur.filter((id) => id !== cardId);
      if (cur.length >= 5) return cur;
      return [...cur, cardId];
    });
  };

  // Ist die aktuelle Auswahl eine Ziel-Aktion (Favor / Pärchen / Drilling)?
  const selectedNeedsTarget = useMemo(() => {
    if (!isMyTurn || selectedCards.length === 0) return false;
    if (selectedCards.length >= 2) return true;
    return selectedCards[0].kind === 'favor';
  }, [isMyTurn, selectedCards]);

  // Was passiert, wenn eine Karte (oder Auswahl) direkt auf Ziel `targetSeat` oder den Tisch gespielt wird?
  const fireCardsOnTarget = (cards: BarkCard[], seatIdx: number) => {
    if (!isMyTurn || cards.length === 0) return;
    if (cards.length === 3) {
      setTripleTarget({ cards: cards.map((c) => c.id), seat: seatIdx });
      setSelected([]);
      return;
    }
    playCards(cards.map((c) => c.id), seatIdx, '');
    setSelected([]);
  };

  const fireCardOnTable = (card: BarkCard) => {
    if (isMyFavor) {
      giveFavor(card.id);
      setSelected([]);
      return;
    }
    if (!isMyTurn) return;
    if (card.kind === 'attack' || card.kind === 'skip' || card.kind === 'shuffle' || card.kind === 'future') {
      playCards([card.id], -1, '');
      setSelected([]);
    }
  };

  // Drag-and-Drop per Pointer-Events (funktioniert mit Maus & Touch, inkl. Doppelklick!)
  const startCardPointer = (card: BarkCard, e: React.PointerEvent) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (canINope && card.kind === 'nope') {
      playNope();
      return;
    }
    if (!isMyTurn && !isMyFavor) return;

    // Welche Karten ziehen wir? Wenn wir Teil einer 2x/3x-Auswahl sind, ziehen wir den ganzen Stapel!
    let dragCards: BarkCard[] = [card];
    let mode: DragState['mode'] = 'play';

    if (isMyFavor) {
      mode = 'favor';
    } else if (selected.includes(card.id) && selectedCards.length >= 2) {
      dragCards = selectedCards;
      mode = 'target';
    } else if (card.kind === 'favor') {
      mode = 'target';
    } else if (isBreedKind(card.kind)) {
      const same = handCounts.get(card.kind) ?? [];
      if (same.length >= 2) {
        // Beim Ziehen einer Rassekarte automatisch das Pärchen mitnehmen, wenn man >=2 hat!
        dragCards = same.slice(0, 2);
        mode = 'target';
      } else {
        mode = 'play'; // nicht allein spielbar, nur Klick-Hinweis
      }
    } else if (card.kind === 'defuse' || card.kind === 'nope') {
      mode = 'play';
    }

    const canDragThis =
      isMyFavor ||
      mode === 'target' ||
      card.kind === 'attack' ||
      card.kind === 'skip' ||
      card.kind === 'shuffle' ||
      card.kind === 'future';

    const state: DragState = {
      cards: dragCards,
      mode,
      startX: e.clientX,
      startY: e.clientY,
      x: e.clientX,
      y: e.clientY,
      dx: 0,
      active: false,
      hoverPlay: false,
      hoverSeat: -1,
    };
    dragRef.current = state;

    const onMove = (ev: PointerEvent) => {
      const cur = dragRef.current;
      if (!cur || !canDragThis) return;
      const dist = Math.hypot(ev.clientX - cur.startX, ev.clientY - cur.startY);
      if (!cur.active && dist < 10) return;

      const el = document.elementFromPoint(ev.clientX, ev.clientY);
      const seatAttr = el?.closest<HTMLElement>('[data-drop-seat]')?.dataset.dropSeat;
      const hoverSeat = seatAttr !== undefined ? Number(seatAttr) : -1;
      const hoverPlay = !!el?.closest('[data-drop="play"]');

      const next: DragState = {
        ...cur,
        active: true,
        dx: Math.max(-18, Math.min(18, (ev.clientX - cur.x) * 0.9)),
        x: ev.clientX,
        y: ev.clientY,
        hoverPlay: cur.mode !== 'target' && hoverPlay,
        hoverSeat: cur.mode === 'target' ? hoverSeat : -1,
      };
      dragRef.current = next;
      setDrag(next);
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);

      const cur = dragRef.current;
      dragRef.current = null;
      setDrag(null);
      if (!cur) return;

      if (cur.active) {
        // Die Karte bleibt liegen, wo man sie loslässt, und fliegt von dort weiter
        if (cur.mode !== 'target' && cur.hoverPlay) {
          setHeld(cur);
          fireCardOnTable(cur.cards[0]);
        } else if (cur.mode === 'target' && cur.hoverSeat >= 0) {
          if (cur.cards.length < 3) setHeld(cur);
          fireCardsOnTarget(cur.cards, cur.hoverSeat);
        }
        return;
      }

      // Kein Drag -> Klick oder Doppelklick!
      const now = Date.now();
      const isDouble = lastClickRef.current.id === card.id && now - lastClickRef.current.at < 360;
      lastClickRef.current = { id: card.id, at: isDouble ? 0 : now };

      if (isDouble) {
        handleDoubleClickCard(card);
      } else {
        handleSingleClickCard(card);
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const handleSingleClickCard = (card: BarkCard) => {
    if (isMyFavor) {
      setSelected((cur) => (cur[0] === card.id ? [] : [card.id]));
      return;
    }
    if (!isMyTurn) return;
    setTripleTarget(null);
    setSelected((cur) => {
      if (cur.includes(card.id)) return cur.filter((id) => id !== card.id);
      if (cur.length === 0) return [card.id];
      const first = sortedHand.find((c) => c.id === cur[0]);
      if (first && first.kind === card.kind && cur.length < 3) {
        return [...cur, card.id];
      }
      return [card.id];
    });
  };

  const handleDoubleClickCard = (card: BarkCard) => {
    if (isMyFavor) {
      giveFavor(card.id);
      setSelected([]);
      return;
    }
    if (!isMyTurn) return;
    if (card.kind === 'attack' || card.kind === 'skip' || card.kind === 'shuffle' || card.kind === 'future') {
      playCards([card.id], -1, '');
      setSelected([]);
      return;
    }
    if (card.kind === 'favor') {
      if (validTargets.length === 1) {
        playCards([card.id], validTargets[0].idx, '');
        setSelected([]);
      } else {
        setSelected([card.id]);
      }
      return;
    }
    if (isBreedKind(card.kind)) {
      const same = handCounts.get(card.kind) ?? [];
      if (same.length >= 2) {
        if (validTargets.length === 1) {
          playCards([same[0].id, same[1].id], validTargets[0].idx, '');
          setSelected([]);
        } else {
          setSelected([same[0].id, same[1].id]);
        }
      }
    }
  };

  const handleClickOpponent = (seatIdx: number) => {
    if (!selectedNeedsTarget) return;
    fireCardsOnTarget(selectedCards, seatIdx);
  };

  // Nope-Reaktionsfenster nur anzeigen, wenn man selbst laut Toggle reagieren darf (oder als Zuschauer/für alle der Stapel sichtbar ist)
  const iPassedNope = view.pending?.passedSeats?.includes(view.you) ?? false;
  const canINope = view.canNope && !iPassedNope;

  const bombPct = view.deckCount > 0 ? Math.round((view.bombsLeft / view.deckCount) * 100) : 0;

  // Gegner in echter Zugreihenfolge nach einem selbst (Links -> Mitte -> Rechts -> Du),
  // damit "DRAN" und Pfoten-Spur sauber der Reihe nach laufen statt zu springen.
  const topSeats = (() => {
    const n = view.seats.length;
    if (!isSeated) {
      return view.seats.map((s, idx) => ({ idx, seat: s, player: players[idx] }));
    }
    const ordered: { idx: number; seat: BarkView['seats'][number]; player: GamePlayer | undefined }[] = [];
    for (let step = 1; step < n; step++) {
      const idx = (view.you + step) % n;
      ordered.push({ idx, seat: view.seats[idx], player: players[idx] });
    }
    return ordered;
  })();

  const cardToken = (kind?: BarkCardKind, label?: string) =>
    kind ? `«@${kind}${label ? `|${label}` : ''}@»` : '';

  const showCardPreview = (kind: BarkCardKind, el: HTMLElement) => {
    const rect = el.getBoundingClientRect();
    const drawer = el.closest('.bb-history-list')?.getBoundingClientRect();
    const cardW = 148;
    const cardH = 205;
    // Links neben der Verlaufs-Box anzeigen; auf ganz schmalen Fenstern darunter/darüber
    let left = (drawer ? drawer.left : rect.left) - cardW - 14;
    let top = rect.top + rect.height / 2 - cardH / 2;
    if (left < 12) {
      left = Math.max(12, Math.min(window.innerWidth - cardW - 12, rect.left));
      top = rect.bottom + 10;
      if (top + cardH > window.innerHeight - 12) {
        top = Math.max(12, rect.top - cardH - 10);
      }
    } else {
      top = Math.max(12, Math.min(window.innerHeight - cardH - 12, top));
    }
    setCardPreview({ kind, top, left });
  };

  const renderFeedEntry = (entry: BarkFeedEntry) => {
    const isMe = entry.actor === view.you;
    const actor = nameOf(entry.actor);
    const target = entry.target !== undefined && entry.target >= 0 ? nameOf(entry.target) : t('common.someone');
    const card = cardToken(entry.card);
    const wanted = cardToken(entry.wanted);
    const boom = cardToken('boom');
    const defuse = cardToken('defuse');
    const nope = cardToken('nope');
    const yup = cardToken('nope', t('bark.fx.yup'));

    let text = '';
    switch (entry.type) {
      case 'play':
        text = isMe
          ? t('bark.feed.playYou', { card })
          : t('bark.feed.play', { name: actor, card });
        break;
      case 'combo2':
        text = isMe
          ? t('bark.feed.combo2You', { card, target })
          : t('bark.feed.combo2', { name: actor, card, target });
        break;
      case 'combo3':
        text = isMe
          ? t('bark.feed.combo3You', { target, wanted })
          : t('bark.feed.combo3', { name: actor, target, wanted });
        break;
      case 'combo5':
        text = isMe
          ? t('bark.feed.combo5You', { wanted })
          : t('bark.feed.combo5', { name: actor, wanted });
        break;
      case 'salvage':
        text = isMe
          ? t('bark.feed.salvageYou', { wanted })
          : t('bark.feed.salvage', { name: actor, wanted });
        break;
      case 'nope':
        text = isMe ? t('bark.feed.nopeYou', { card: nope }) : t('bark.feed.nope', { name: actor, card: nope });
        break;
      case 'yup':
        text = isMe ? t('bark.feed.yupYou', { yup }) : t('bark.feed.yup', { name: actor, yup });
        break;
      case 'cancelled':
        text = t('bark.feed.cancelled', { card });
        break;
      case 'draw':
        text = isMe ? t('bark.feed.drawYou') : t('bark.feed.draw', { name: actor });
        break;
      case 'future':
        text = isMe
          ? t('bark.feed.futureYou', { card: cardToken('future') })
          : t('bark.feed.future', { name: actor, card: cardToken('future') });
        break;
      case 'shuffle':
        text = isMe
          ? t('bark.feed.shuffleYou', { card: cardToken('shuffle') })
          : t('bark.feed.shuffle', { name: actor, card: cardToken('shuffle') });
        break;
      case 'favor':
        text = entry.target === view.you
          ? t('bark.feed.favorGaveYou', { name: actor })
          : t('bark.feed.favor', { target, name: actor });
        break;
      case 'steal':
        text = isMe
          ? t('bark.feed.stealYou', { target })
          : t('bark.feed.steal', { name: actor, target });
        break;
      case 'demandHit':
        text = isMe
          ? t('bark.feed.demandHitYou', { target, wanted })
          : t('bark.feed.demandHit', { name: actor, target, wanted });
        break;
      case 'demandMiss':
        text = isMe
          ? t('bark.feed.demandMissYou', { target, wanted })
          : t('bark.feed.demandMiss', { name: actor, target, wanted });
        break;
      case 'defuse':
        text = isMe
          ? t('bark.feed.defuseYou', { boom, defuse })
          : t('bark.feed.defuse', { name: actor, boom, defuse });
        break;
      case 'insert':
        text = isMe
          ? t('bark.feed.insertYou', { boom })
          : t('bark.feed.insert', { name: actor, boom });
        break;
      case 'insertShuffle':
        text = isMe
          ? t('bark.feed.insertShuffleYou', { boom })
          : t('bark.feed.insertShuffle', { name: actor, boom });
        break;
      case 'boom':
        text = isMe
          ? t('bark.feed.boomYou', { boom })
          : t('bark.feed.boom', { name: actor, boom });
        break;
      case 'win':
        text = isMe ? t('common.youWon') : t('common.playerWon', { name: actor });
        break;
      default:
        return null;
    }

    const parts = text.split(/(«@[a-z]+(?:\|[^@]+)?@»)/g);
    return parts.map((part, i) => {
      if (!part.startsWith('«@') || !part.endsWith('@»')) return part;
      const body = part.slice(2, -2);
      const sep = body.indexOf('|');
      const kind = (sep >= 0 ? body.slice(0, sep) : body) as BarkCardKind;
      const customLabel = sep >= 0 ? body.slice(sep + 1) : undefined;
      const meta = BARK_CARDS[kind];
      if (!meta) return customLabel ?? kind;
      const info = barkCardInfo(kind, t);
      const accent = customLabel ? '#34c77b' : meta.color;
      return (
        <span
          key={i}
          tabIndex={0}
          className="bb-feed-card"
          style={{ '--card-color': accent } as React.CSSProperties}
          onMouseEnter={(e) => showCardPreview(kind, e.currentTarget)}
          onMouseLeave={() => setCardPreview(null)}
          onFocus={(e) => showCardPreview(kind, e.currentTarget)}
          onBlur={() => setCardPreview(null)}
        >
          {customLabel ?? info.name}
        </span>
      );
    });
  };

  const renderBanner = () => {
    if (view.phase === 'boom' && fuse < 0) {
      return (
        <div className="bb-banner bb-banner-alert">
          <Flame className="size-4" />
          {view.boomSeat === view.you ? t('bark.banner.boomYou') : t('bark.banner.boom', { name: nameOf(view.boomSeat) })}
        </div>
      );
    }
    if (view.phase === 'boom') { // noch vor dem Knall
      return (
        <div className="bb-banner bb-banner-alert"><Flame className="size-4" />{barkCardInfo('boom', t).name}!</div>
      );
    }
    if (view.phase === 'insert') {
      return (
        <div className="bb-banner bb-banner-defuse">
          <ShieldCheck className="size-4" />
          {isMyInsert ? t('bark.banner.insertYou') : t('bark.banner.insertOther', { name: nameOf(view.insertSeat) })}
        </div>
      );
    }
    if (view.phase === 'favor') {
      return (
        <div className={cn('bb-banner', isMyFavor && 'bb-banner-favor')}>
          <Hand className="size-4" />
          {isMyFavor
            ? t('bark.banner.favorYou', { name: nameOf(view.favorTo) })
            : t('bark.banner.favorOther', { from: nameOf(view.favorFrom), to: nameOf(view.favorTo) })}
        </div>
      );
    }
    if (view.phase === 'nope' && view.pending) {
      const cancelled = view.pending.nopes % 2 === 1;
      const cardName = view.pending.cards[0] ? barkCardInfo(view.pending.cards[0].kind, t).name : '';
      return (
        <div className={cn('bb-banner', cancelled ? 'bb-banner-alert' : 'bb-banner-you')}>
          <Ban className="size-4" />
          {cancelled
            ? t('bark.banner.noped', { name: nameOf(view.pending.lastActor) })
            : view.pending.nopes > 0
              ? t('bark.banner.yupped', { name: nameOf(view.pending.lastActor) })
              : view.pending.actor === view.you
                ? t('bark.banner.pendingYou', { card: cardName })
                : t('bark.banner.pendingOther', { name: nameOf(view.pending.actor), card: cardName })}
        </div>
      );
    }
    if (isMyTurn) {
      return (
        <div className="bb-banner bb-banner-you">
          <PawPrint className="size-4" />
          {view.turnsLeft > 1
            ? t('bark.banner.yourTurnMulti', { count: view.turnsLeft })
            : t('bark.banner.yourTurn')}
          {timeBonusPop > 0 && <span key={timeBonusPop} className="bb-time-bonus">+10s</span>}
        </div>
      );
    }
    return (
      <div className="bb-banner">
        <PawPrint className="size-4 text-[#f3c65a]" />
        {view.turnsLeft > 1
          ? t('bark.banner.otherTurnMulti', { name: nameOf(view.turn), count: view.turnsLeft })
          : t('bark.banner.otherTurn', { name: nameOf(view.turn) })}
      </div>
    );
  };

  // Dezenter Hinweis über der Hand (keine klobige Knopfleiste!)
  const renderSubtleHint = () => {
    if (outOfGame) {
      return <span className="bb-hint-pill bb-hint-red"><Skull className="size-3.5" /> {t('bark.banner.eliminated')}</span>;
    }
    if (isMyFavor) {
      if (selectedCards.length === 1) {
        const picked = selectedCards[0];
        return (
          <button
            type="button"
            className="bb-favor-confirm"
            onClick={() => { giveFavor(picked.id); setSelected([]); }}
          >
            <Hand className="size-3.5" />
            {t('bark.giveCardBtn', { card: barkCardInfo(picked.kind, t).name, name: nameOf(view.favorTo) })}
          </button>
        );
      }
      return <span className="bb-hint-pill bb-hint-pink">{t('bark.favorDragHint', { name: nameOf(view.favorTo) })}</span>;
    }
    if (!isMyTurn) return null;
    if (drag?.active && drag.mode === 'target') {
      return <span className="bb-hint-pill bb-hint-orange"><Crosshair className="size-3.5" /> {t('bark.dropOnTarget')}</span>;
    }
    if (selectedNeedsTarget) {
      return <span className="bb-hint-pill bb-hint-orange"><Crosshair className="size-3.5" /> {t('bark.dropOnTarget')}</span>;
    }
    if (selectedCards.length === 1 && selectedKind) {
      if (selectedKind === 'defuse') return <span className="bb-hint-pill bb-hint-green">{t('bark.hintDefuse')}</span>;
      if (selectedKind === 'nope') return <span className="bb-hint-pill bb-hint-red">{t('bark.hintNope')}</span>;
      if (isBreedKind(selectedKind)) return <span className="bb-hint-pill bb-hint-gold">{t('bark.hintCombo')}</span>;
    }
    return <span className="bb-hint-pill">{t('bark.dragOrDoubleHint')}</span>;
  };

  const draggingPlayZone = drag?.active && drag.mode !== 'target';
  const targetingActive = selectedNeedsTarget || (drag?.active && drag.mode === 'target');
  const waitingDock = !myRound && !isMyFavor && !canINope && !outOfGame;

  const ghost = drag?.active ? drag : held?.cards.every((c) => sortedHand.some((h) => h.id === c.id)) ? held : null;
  const peeking = !!view.peek?.length && view.phase !== 'boom';
  const modalOpen = peeking || isMyInsert || !!tripleTarget || !!fiveSpend;

  return (
    <div
      className={cn(
        'bb-screen',
        myRound && !isMyFavor && 'bb-screen-your-turn',
        isMyFavor && 'bb-screen-your-favor',
      )}
    >
      {/* Bei Treffern wackelt nur dieser Teil, siehe shakeTable */}
      <div className="bb-screen-inner">
        <header className="bb-head">
          <span className="bb-title">
            <PawPrint className="size-5 text-[#f28b30]" />
            {t('games.barkBoom.name')}
          </span>
          <span className="bb-chip">
            <Bomb className="size-3.5 text-[#ff6b57]" />
            {view.bombsLeft === 1 ? t('bark.bombsOne') : t('bark.bombsMany', { count: view.bombsLeft })}
          </span>
          <span className="bb-chip">
            {view.deckCount === 1 ? t('bark.deckOne') : t('bark.deckMany', { count: view.deckCount })}
          </span>
          {view.phase !== 'done' && (
            <span
              className={cn(
                'bb-chip',
                bombPct >= 35 ? 'bb-chip-danger-high' : bombPct >= 18 ? 'bb-chip-danger-mid' : undefined,
              )}
              title={t('bark.dangerHint')}
            >
              <Flame className="size-3.5" />
              {t('bark.dangerPct', { pct: bombPct })}
            </span>
          )}
        </header>

        {/* Gegnerleiste (gleichzeitig Drop-Ziele & Flug-Startpunkte für Karten!) */}
        {view.phase !== 'done' ? (
          <ul className="bb-opponents">
            {topSeats.map(({ idx, seat, player }) => {
              const alive = seat.alive || fuse === idx; // bis zum Knall sieht man ihm nichts an
              const isActive = view.turn === idx && alive;
              const isOtherTurn = view.turn !== idx && alive;
              const isTargetable = targetingActive && seat.alive && seat.cards > 0;
              const isDropHover = drag?.active && drag.mode === 'target' && drag.hoverSeat === idx && seat.alive && seat.cards > 0;
              const Tag = selectedNeedsTarget && seat.alive && seat.cards > 0 ? 'button' : 'div';
              return (
                <li key={seat.id} className="bb-seat-slot">
                  <Tag
                    data-seat={idx}
                    data-drop-seat={seat.alive && seat.cards > 0 ? idx : undefined}
                    {...(selectedNeedsTarget && seat.alive && seat.cards > 0
                      ? { type: 'button' as const, onClick: () => handleClickOpponent(idx) }
                      : {})}
                    className={cn(
                      'bb-seat',
                      isActive && 'bb-seat-turn',
                      isOtherTurn && !isTargetable && 'bb-seat-idle',
                      !alive && 'bb-seat-dead',
                      view.phase === 'favor' && view.favorFrom === idx && 'bb-seat-asked',
                      isTargetable && 'bb-seat-target',
                      isDropHover && 'bb-seat-hover',
                    )}
                  >
                    {isActive && (
                      <span className="bb-turn-flag">
                        {t('bark.turnBadge')}{view.turnsLeft > 1 ? ` ×${view.turnsLeft}` : ''}
                      </span>
                    )}
                    <span data-avatar className="bb-seat-avatar">
                      <Avatar
                        avatar={player?.isBot ? player.avatar : resolveAvatar(seat.id, player?.avatar ?? '')}
                        name={player?.name ?? ''}
                        className="bb-seat-avatar-img size-10 sm:size-12"
                      />
                    </span>
                    <span className="min-w-0 flex-1 text-left leading-tight">
                      <span className="block truncate text-sm font-extrabold sm:text-base">{player?.name}</span>
                      <span className="mt-0.5 block text-xs font-semibold text-white/75 tabular-nums">
                        {!alive
                          ? t('bark.exploded')
                          : seat.cards === 1
                            ? t('ludo.cardsCountOne')
                            : t('ludo.cardsCount', { count: seat.cards })}
                      </span>
                    </span>
                    {isDropHover && (
                      <span className="bb-drop-seat-badge">{t('bark.dropHereSeat')}</span>
                    )}
                    {isTargetable && <Crosshair className="size-5 shrink-0 text-[#f28b30]" />}
                    {!alive && <Skull className="size-5 shrink-0 text-[#ff6b57]" />}
                    {seat.auto && !player?.isBot && seat.alive && (
                      <span className="rounded bg-black/40 px-1.5 py-0.5 text-[10px] font-bold">{t('ludo.away')}</span>
                    )}
                  </Tag>
                  <SeatEmote seat={idx} />
                </li>
              );
            })}
          </ul>
        ) : (
          <div />
        )}

        {/* Spieltisch */}
        <main className="bb-stage">
          {view.phase === 'done' ? (
            <FinalScreen view={view} players={players} />
          ) : (
            <>
              <div className="bb-stage-head">
                {renderBanner()}
                {view.until > 0 && (
                  <CountdownBar
                    key={`${view.phase}-${view.turn}-${view.until}`}
                    until={view.until}
                    totalMs={view.phase === 'turn' ? TURN_MS : undefined}
                    nope={view.phase === 'nope'}
                  />
                )}
              </div>

              {/* Feste Tischmitte: Stapel und Flugziele bleiben hier immer an derselben Stelle */}
              <div data-hub className="bb-hub">
                {modalOpen && (
                  <div className="bb-modal-layer">
                    {/* Sniff Ahead: oberste 3 Karten */}
                    {peeking && view.peek && (
                      <div className="bb-modal-panel">
                        <div className="flex items-center gap-2 text-sm font-black text-[#8cf2ea]">
                          <Eye className="size-4" />
                          {t('bark.peekTitle')}
                        </div>
                        <div className="bb-peek-row">
                          {view.peek.map((c, i) => (
                            <div key={c.id} className="bb-peek-item" style={{ '--i': i } as React.CSSProperties}>
                              <span className="bb-peek-pos">
                                {i === 0 ? t('bark.peekTop') : `#${i + 1}`}
                              </span>
                              <BarkCardView kind={c.kind} variant={c.id} />
                            </div>
                          ))}
                        </div>
                        <Button size="sm" onClick={dismissPeek}>{t('bark.peekGotIt')}</Button>
                      </div>
                    )}

                    {/* Belly Rub: Boom Pup zurück ins Deck stecken */}
                    {isMyInsert && (
                      <div className="bb-modal-panel">
                        <div data-insert-card className="bb-insert-pup"><BarkCardView kind="boom" /></div>
                        <div className="flex items-center gap-2 text-base font-black text-[#82f0b5]">
                          <ShieldCheck className="size-5" />
                          {t('bark.insertTitle')}
                        </div>
                        <p className="text-center text-xs text-white/75">{t('bark.insertHint')}</p>
                        <div className="bb-insert-quick">
                          <Button size="sm" variant={insertPos === 0 ? 'default' : 'secondary'} onClick={() => setInsertPos(0)}>
                            {t('bark.posTop')}
                          </Button>
                          {view.deckCount >= 1 && (
                            <Button size="sm" variant={insertPos === 1 ? 'default' : 'secondary'} onClick={() => setInsertPos(1)}>
                              {t('bark.posSecond')}
                            </Button>
                          )}
                          {view.deckCount >= 2 && (
                            <Button size="sm" variant={insertPos === 2 ? 'default' : 'secondary'} onClick={() => setInsertPos(2)}>
                              {t('bark.posThird')}
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant={insertPos === view.deckCount ? 'default' : 'secondary'}
                            onClick={() => setInsertPos(view.deckCount)}
                          >
                            {t('bark.posBottom')}
                          </Button>
                        </div>
                        {view.deckCount > 0 && (
                          <div className="flex w-full max-w-xs items-center gap-3">
                            <span className="text-xs font-bold text-white/70">{t('bark.posTopShort')}</span>
                            <input
                              type="range"
                              min={0}
                              max={view.deckCount}
                              step={1}
                              value={insertPos}
                              onChange={(e) => setInsertPos(Number(e.target.value))}
                              className="flex-1 accent-[#34c77b]"
                              aria-label={t('bark.insertSliderAria')}
                            />
                            <span className="text-xs font-bold text-white/70">{t('bark.posBottomShort')}</span>
                          </div>
                        )}
                        <p className="text-xs font-bold text-[#ffe399]">
                          {t('bark.posLabel', { pos: insertPos + 1, total: view.deckCount + 1 })}
                        </p>
                        <div className="flex flex-wrap justify-center gap-2">
                          <Button size="lg" onClick={() => insertBoom(insertPos)}>
                            <Bomb className="size-4" /> {t('bark.insertConfirm')}
                          </Button>
                          <Button size="lg" variant="secondary" onClick={() => insertBoom(-1)}>
                            <Shuffle className="size-4" /> {t('bark.posRandom')}
                          </Button>
                        </div>
                      </div>
                    )}

                    {/* Drilling-Wunschkarten-Picker nach Drag/Klick auf einen Gegner */}
                    {tripleTarget && (
                      <div className="bb-modal-panel">
                        <div className="flex w-full items-center justify-between gap-4">
                          <span className="flex items-center gap-2 text-sm font-black text-[#ffe399]">
                            <Sparkles className="size-4" />
                            {t('bark.tripleFor', { name: nameOf(tripleTarget.seat) })}
                          </span>
                          <button
                            type="button"
                            onClick={() => setTripleTarget(null)}
                            className="rounded p-1 text-white/60 hover:bg-white/10 hover:text-white"
                            aria-label={t('common.cancel')}
                          >
                            <X className="size-4" />
                          </button>
                        </div>
                        <div className="bb-kind-grid">
                          {REQUESTABLE_KINDS.map((k) => (
                            <button
                              key={k}
                              type="button"
                              onClick={() => {
                                playCards(tripleTarget.cards, tripleTarget.seat, k);
                                setTripleTarget(null);
                              }}
                              className="bb-kind-chip"
                            >
                              {barkCardInfo(k, t).name}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* 5er-Kombo: 5 verschiedene Karten gegen beliebige Karte aus der Ablage tauschen */}
                    {fiveSpend && (
                      <div className="bb-modal-panel bb-modal-five">
                        <div className="flex w-full items-center justify-between gap-4">
                          <span className="flex items-center gap-2 text-sm font-black text-[#ffe399]">
                            <Sparkles className="size-4" />
                            {t('bark.fiveTitle')}
                          </span>
                          <button
                            type="button"
                            onClick={() => setFiveSpend(null)}
                            className="rounded p-1 text-white/60 hover:bg-white/10 hover:text-white"
                            aria-label={t('common.cancel')}
                          >
                            <X className="size-4" />
                          </button>
                        </div>

                        <p className="text-xs font-bold text-white/75">
                          {t('bark.fiveSpendLabel')} ({fiveSpend.length}/5)
                        </p>
                        <div className="bb-kind-grid">
                          {distinctHandCards.map((c) => {
                            const picked = fiveSpend.includes(c.id);
                            const info = barkCardInfo(c.kind, t);
                            return (
                              <button
                                key={c.id}
                                type="button"
                                onClick={() => toggleFiveCard(c.id)}
                                className={cn('bb-kind-chip', picked && 'bb-kind-chip-active')}
                                style={{ '--chip-color': info.color } as React.CSSProperties}
                              >
                                {info.name}
                              </button>
                            );
                          })}
                        </div>

                        <p className="text-xs font-bold text-[#ffe399]">{t('bark.fivePickDiscard')}</p>
                        <div className="bb-salvage-grid">
                          {salvageableDiscard.map(({ card, count }) => (
                            <button
                              key={card.kind}
                              type="button"
                              disabled={fiveSpend.length !== 5}
                              onClick={() => {
                                playCards(fiveSpend, -1, card.kind);
                                setFiveSpend(null);
                              }}
                              className="bb-salvage-btn"
                            >
                              <BarkCardView kind={card.kind} variant={card.id}>
                                {count > 1 && <span className="bb-salvage-count">×{count}</span>}
                              </BarkCardView>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div className={cn('bb-piles-row', casting && 'bb-piles-dimmed', modalOpen && 'bb-piles-away')}>
                  <div className="bb-pile-col">
                    <span className="bb-pile-label">{t('bark.drawPile')}</span>
                    <button
                      type="button"
                      data-draw-pile
                      disabled={!isMyTurn}
                      onClick={drawCard}
                      className={cn(
                        'bb-deck-btn',
                        isMyTurn && 'bb-deck-btn-active',
                        shuffling && 'bb-deck-shuffling',
                      )}
                      aria-label={t('bark.drawBtn')}
                    >
                      <span className="bb-deck-stack" style={{ '--deep': Math.min(6, Math.ceil(view.deckCount / 6)) } as React.CSSProperties}>
                        {view.deckCount > 0 && <BarkCardBack />}
                      </span>
                      <span className="bb-deck-count">{view.deckCount}</span>
                      {isMyTurn && <span className="bb-draw-cta">{t('bark.drawTap')}</span>}
                    </button>
                  </div>

                  {/* Ablagestapel = interaktive Drop-Zone zum Ausspielen! */}
                  <div className="bb-pile-col">
                    <span className="bb-pile-label">{t('bark.discardPile')}</span>
                    <div
                      data-drop="play"
                      className={cn(
                        'bb-play-zone',
                        isMyFavor && 'bb-play-zone-favor',
                        draggingPlayZone && 'bb-play-zone-armed',
                        drag?.hoverPlay && 'bb-play-zone-hover',
                      )}
                    >
                      <div data-discard-pile className="bb-discard-pile">
                        <PawPrint className="size-7 opacity-40" />
                        {discard.map((card) => (
                          <div key={card.id} className="bb-discard-card" style={{ rotate: `${pileTilt(card.id)}deg` }}>
                            <BarkCardView kind={card.kind} variant={card.id} />
                          </div>
                        ))}
                      </div>
                      {(draggingPlayZone || isMyFavor) && (
                        <span className={cn('bb-drop-label', isMyFavor && 'bb-drop-label-favor')}>
                          {draggingPlayZone
                            ? (isMyFavor ? t('bark.dropToGive') : t('bark.dropToPlay'))
                            : t('bark.dropHereFor', { name: nameOf(view.favorTo) })}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Verlauf rechts neben dem Ablagestapel: immer kompakt sichtbar, ausklappbar & scrollbar */}
                <aside className={cn('bb-history', historyOpen && 'bb-history-open', modalOpen && 'bb-piles-away')}>
                  <button
                    type="button"
                    className="bb-history-toggle"
                    aria-expanded={historyOpen}
                    aria-label={t('bark.historyToggleAria')}
                    onClick={() => setHistoryOpen((o) => !o)}
                  >
                    <History className="size-3.5 text-[#f3c65a]" />
                    <span>{t('bark.history')}</span>
                    {feed.length > 0 && <span className="bb-history-count">{feed.length}</span>}
                    <span className="ml-auto opacity-75">
                      {historyOpen ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
                    </span>
                  </button>

                  <div ref={historyListRef} className="bb-history-list" aria-live="polite">
                    {feed.length === 0 ? (
                      <div className="bb-history-empty">{t('bark.historyEmpty')}</div>
                    ) : (
                      (historyOpen ? feed : feed.slice(-3)).map((entry) => (
                        <div key={entry.id} className="bb-feed-item">
                          {renderFeedEntry(entry)}
                        </div>
                      ))
                    )}
                  </div>
                </aside>
              </div>
            </>
          )}
        </main>

        {/* Eigene Hand + Master-Duel-Nope-Toggle (data-seat für Flugbahn!) */}
        {view.phase !== 'done' && isSeated && (
          <section
            data-seat={view.you}
            className={cn(
              'bb-dock',
              myRound && !isMyFavor && 'bb-dock-turn',
              isMyFavor && 'bb-dock-favor',
              waitingDock && 'bb-dock-wait',
              outOfGame && 'bb-dock-out',
            )}
            aria-label={t('bark.yourHand')}
          >
            <SeatEmote seat={view.you} own />
            <div className="bb-dock-top">
              {canFiveCombo && !fiveSpend && (
                <button type="button" className="bb-five-btn" onClick={openFivePicker}>
                  <Sparkles className="size-3.5" />
                  {t('bark.fiveBtn')}
                </button>
              )}
              {renderSubtleHint()}
            </div>

            <div ref={handRef} className="bb-hand">
              {sortedHand.map((card, i) => {
                const order = selected.indexOf(card.id);
                const tilt = i - (sortedHand.length - 1) / 2;
                const canInteract = isMyTurn || isMyFavor || (canINope && card.kind === 'nope');
                const isBeingDragged = ghost?.cards.some((c) => c.id === card.id);
                const matchesSelected = isMyTurn && selected.length > 0 && selectedKind === card.kind && order < 0 && selected.length < 3;
                const nopeGlow = canINope && card.kind === 'nope';
                const dim = isMyTurn && selected.length > 0 && selectedKind !== card.kind;
                return (
                  <div
                    key={card.id}
                    data-slot={card.id}
                    className={cn(
                      'bb-hand-slot',
                      dealt.has(card.id) && 'bb-hand-slot-dealt',
                      airborne.includes(card.id) && 'bb-hand-slot-airborne',
                      order >= 0 && 'bb-hand-slot-selected',
                      (matchesSelected || nopeGlow) && 'bb-hand-slot-match',
                      dim && 'bb-hand-slot-dim',
                      isBeingDragged && 'bb-hand-slot-dragging',
                    )}
                    style={{ '--tilt': tilt, '--deal': dealt.get(card.id) ?? 0 } as React.CSSProperties}
                  >
                    <button
                      type="button"
                      data-hand-card={card.id}
                      disabled={!canInteract}
                      onPointerDown={(e) => startCardPointer(card, e)}
                      onDragStart={(e) => e.preventDefault()}
                    >
                      <BarkCardView kind={card.kind} variant={card.id}>
                        {order >= 0 && (
                          <span className="bb-select-badge">{selected.length > 1 ? order + 1 : '✓'}</span>
                        )}
                      </BarkCardView>
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </div>

      {/* Karten-Vorschau beim Hovern über hervorgehobene Karten im Verlauf */}
      {cardPreview && (
        <div
          className="bb-history-preview"
          style={{ top: cardPreview.top, left: cardPreview.left }}
          aria-hidden
        >
          <BarkCardView kind={cardPreview.kind} />
        </div>
      )}

      {/* Master Duel 3-Zustands-Toggle für Nope-Reaktionen (links unten). Außerhalb des Docks,
          sonst verschiebt dessen Animation den fest verankerten Schalter */}
      {iAmAlive && view.phase !== 'done' && (
        <div className="bb-nope-toggle" role="radiogroup" aria-label={t('bark.nopeToggleLabel')}>
          <span className="bb-nope-toggle-head">
            <Zap className="size-3.5" />
            {t('bark.nopeToggleLabel')}
          </span>
          {(['off', 'auto', 'on'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              role="radio"
              aria-checked={view.nopeMode === mode}
              title={t(`bark.nopeModeTitle.${mode}`)}
              onClick={() => setNopeMode(mode)}
              className={cn(
                'bb-nope-seg',
                `bb-nope-seg-${mode}`,
                view.nopeMode === mode && 'bb-nope-seg-active',
              )}
            >
              {t(`bark.nopeMode.${mode}`)}
            </button>
          ))}
        </div>
      )}

      {/* Schwebende Drag-Karte(n) am Mauszeiger */}
      {ghost && (
        <div
          className={cn('bb-drag-ghost', !drag?.active && 'bb-drag-ghost-held')}
          style={{
            transform: `translate3d(${ghost.x}px, ${ghost.y}px, 0) rotate(${drag?.active ? drag.dx : 0}deg)`,
          }}
          aria-hidden
        >
          {ghost.cards.map((c, i) => (
            <div
              key={c.id}
              data-ghost-card={c.id}
              className="bb-drag-ghost-card"
              style={{
                transform: `translate(${(i - (ghost.cards.length - 1) / 2) * 14}px, ${Math.abs(i - (ghost.cards.length - 1) / 2) * 4}px) rotate(${(i - (ghost.cards.length - 1) / 2) * 7}deg)`,
              }}
            >
              <BarkCardView kind={c.kind} variant={c.id} />
            </div>
          ))}
        </div>
      )}

      <TableShow canNope={canINope} onNope={playNope} onPass={passNope} />

      {/* Spiel-Menü rechts unten */}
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

function SeatEmote({ seat, own = false }: { seat: number; own?: boolean }) {
  const last = useGame((state) => state.emotes[seat]);
  if (!last) return null;
  return (
    <div key={last.id} className={cn('bb-emote', own ? 'bb-emote-own' : 'bb-emote-opponent')}>
      <Sticker emote={last.emote} />
    </div>
  );
}

function FinalScreen({ view, players }: { view: BarkView; players: GamePlayer[] }) {
  const t = useT();
  const reset = useGame((s) => s.reset);
  const rows = view.seats
    .map((s, idx) => ({ idx, s }))
    .sort((a, b) => {
      if (a.s.alive !== b.s.alive) return a.s.alive ? -1 : 1;
      return b.s.elimOrder - a.s.elimOrder;
    });

  return (
    <div className="bb-final">
      <Trophy className="size-12 text-[#f3c65a]" />
      <h1 className="text-center text-3xl font-black">
        {view.winner === view.you
          ? t('common.youWon')
          : t('common.playerWon', { name: players[view.winner]?.name ?? t('common.someone') })}
      </h1>

      <div className="bb-final-table">
        {rows.map(({ idx, s }, place) => {
          const p = players[idx];
          return (
            <div key={s.id} className={cn('bb-final-row', idx === view.you && 'bb-final-row-me')}>
              <span className="w-6 font-bold text-white/60 tabular-nums">{place + 1}.</span>
              <Avatar
                avatar={p?.isBot ? p.avatar : resolveAvatar(s.id, p?.avatar ?? '')}
                name={p?.name ?? ''}
                className="size-7"
              />
              <span className="min-w-0 flex-1 truncate font-bold">
                {idx === view.you ? t('common.you') : p?.name}
              </span>
              <span className="flex items-center gap-2 text-xs text-white/70 tabular-nums">
                <span title={t('bark.statDefuses')}>🛡️ {s.defusesUsed}</span>
                <span title={t('bark.statNopes')}>🚫 {s.nopesPlayed}</span>
                <span title={t('bark.statCards')}>🃏 {s.cardsPlayed}</span>
              </span>
            </div>
          );
        })}
      </div>

      <Button size="lg" className="w-full" onClick={reset}>{t('common.backToLobby')}</Button>
    </div>
  );
}
