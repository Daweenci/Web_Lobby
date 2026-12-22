import { create } from 'zustand';
import type { ChatMessage } from '@/structs';
import type { Emote } from './emotes';
import type { GameEvent, GamePlayer, GameView, LoggedEvent } from './types';
import type { SensesView } from '@/senses/types';
import type { BlankedView } from '@/blanked/types';
import type { BarkView } from '@/barkboom/types';

// Absichtlich getrennt vom großen Store: Während eines Spiels ändert sich hier
// mehrmals pro Sekunde etwas, die Lobby muss dafür nicht neu gezeichnet werden.

const MAX_EVENTS = 80;
export const MAX_FEED = 6; // so viele Zuschauer-Emotes stehen höchstens untereinander

export const FEED_LIFE = 2600; // wie lange ein Emote steht, wie .game-emote in game.css

export type FeedEmote = { id: number; name: string; emote: Emote; at: number };

type GameStore = {
  view: GameView | null; // null: gerade kein Card Ludo
  senses: SensesView | null; // null: gerade kein Sense Check
  blanked: BlankedView | null; // null: gerade kein Blackout
  bark: BarkView | null; // null: gerade kein Bark & Boom
  players: GamePlayer[]; // in der Reihenfolge der Plätze
  events: LoggedEvent[];
  rejected: { id: number; message: string } | null; // letzter abgelehnter Zug
  emotes: Record<number, { id: number; emote: Emote }>; // letztes Emote je Platz
  feed: FeedEmote[]; // Emotes der Zuschauer, das neueste zuletzt
  spectators: number;
  watching: string | null; // Lobby, in der man von außen zuschaut
  chat: ChatMessage[]; // eigener Chat des Spiels, endet mit ihm

  update: (view: GameView, events: GameEvent[], players?: GamePlayer[], chat?: ChatMessage[]) => void;
  updateSenses: (view: SensesView, players?: GamePlayer[], chat?: ChatMessage[]) => void;
  updateBlanked: (view: BlankedView, players?: GamePlayer[], chat?: ChatMessage[]) => void;
  updateBark: (view: BarkView, players?: GamePlayer[], chat?: ChatMessage[]) => void;
  addChat: (msg: ChatMessage) => void;
  reject: (message: string) => void;
  emote: (seat: number, emote: Emote) => void;
  spectatorEmote: (name: string, emote: Emote) => void;
  dropFeed: (id: number) => void;
  setSpectators: (count: number) => void;
  watch: (lobbyID: string | null) => void;
  reset: () => void;
};

// Abstand der eigenen Uhr zu der des Servers. Jede Nachricht war etwas unterwegs, die
// schnellste bisher kommt der Wahrheit am nächsten.
let clockOffset = Infinity;
let nextID = 1;

export const serverNow = () => Date.now() - (Number.isFinite(clockOffset) ? clockOffset : 0);

// Die Uhr des Spiels: Steht das Spiel (eine Chaoskarte wird gezeigt), steht sie bei
// freeze.at. Danach schickt der Server alle Zeiten um die Pause verschoben, die Uhr
// läuft dann einfach wieder mit. Bleibt diese Nachricht aus, läuft sie trotzdem weiter.
const FREEZE_GRACE = 2000;
export const gameNow = () => {
  const freeze = useGame.getState().view?.freeze;
  const now = serverNow();
  return freeze && now < freeze.until + FREEZE_GRACE ? Math.min(now, freeze.at) : now;
};
// Dasselbe auf der eigenen Uhr, für alles, was mit Date.now() rechnet
export const gameDate = () => Date.now() - (serverNow() - gameNow());

const EMPTY = { view: null, senses: null, blanked: null, bark: null, players: [], events: [], rejected: null, emotes: {}, feed: [], spectators: 0, watching: null, chat: [] };

export const useGame = create<GameStore>((set) => ({
  ...EMPTY,

  update: (view, events, players, chat) => {
    if (players) clockOffset = Infinity; // neues Spiel oder neue Verbindung
    clockOffset = Math.min(clockOffset, Date.now() - view.now);
    set((state) => ({
      view,
      players: players ?? state.players,
      chat: players ? (chat ?? []) : state.chat, // der ganze Stand kommt mit dem Chat
      events: events.length
        ? [...state.events, ...events.map((e) => ({ ...e, id: nextID++ }))].slice(-MAX_EVENTS)
        : state.events,
    }));
  },
  updateSenses: (senses, players, chat) => {
    if (players) clockOffset = Infinity;
    clockOffset = Math.min(clockOffset, Date.now() - senses.now);
    set((state) => ({ senses, players: players ?? state.players, chat: players ? (chat ?? []) : state.chat }));
  },
  updateBlanked: (blanked, players, chat) => {
    if (players) clockOffset = Infinity;
    clockOffset = Math.min(clockOffset, Date.now() - blanked.now);
    set((state) => ({ blanked, players: players ?? state.players, chat: players ? (chat ?? []) : state.chat }));
  },
  updateBark: (bark, players, chat) => {
    if (players) clockOffset = Infinity;
    clockOffset = Math.min(clockOffset, Date.now() - bark.now);
    set((state) => ({ bark, players: players ?? state.players, chat: players ? (chat ?? []) : state.chat }));
  },
  addChat: (msg) => set((state) => ({ chat: [...state.chat, msg] })),
  reject: (message) => set({ rejected: { id: nextID++, message } }),
  emote: (seat, emote) => set((state) => ({ emotes: { ...state.emotes, [seat]: { id: nextID++, emote } } })),
  spectatorEmote: (name, emote) => set((state) => ({ feed: [...state.feed, { id: nextID++, name, emote, at: Date.now() }].slice(-MAX_FEED) })),
  dropFeed: (id) => set((state) => ({ feed: state.feed.filter((e) => e.id !== id) })),
  setSpectators: (spectators) => set({ spectators }),
  watch: (watching) => set({ watching }),
  reset: () => set(EMPTY),
}));
