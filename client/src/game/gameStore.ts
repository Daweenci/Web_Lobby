import { create } from 'zustand';
import type { Emote } from './emotes';
import type { GameEvent, GamePlayer, GameView, LoggedEvent } from './types';

// Absichtlich getrennt vom großen Store: Während eines Spiels ändert sich hier
// mehrmals pro Sekunde etwas, die Lobby muss dafür nicht neu gezeichnet werden.

const MAX_EVENTS = 80;

type GameStore = {
  view: GameView | null; // null: gerade kein Spiel
  players: GamePlayer[]; // in der Reihenfolge der Plätze
  events: LoggedEvent[];
  rejected: { id: number; message: string } | null; // letzter abgelehnter Zug
  emotes: Record<number, { id: number; emote: Emote }>; // letztes Emote je Platz

  update: (view: GameView, events: GameEvent[], players?: GamePlayer[]) => void;
  reject: (message: string) => void;
  emote: (seat: number, emote: Emote) => void;
  reset: () => void;
};

// Abstand der eigenen Uhr zu der des Servers. Jede Nachricht war etwas unterwegs, die
// schnellste bisher kommt der Wahrheit am nächsten.
let clockOffset = Infinity;
let nextID = 1;

export const serverNow = () => Date.now() - (Number.isFinite(clockOffset) ? clockOffset : 0);

const EMPTY = { view: null, players: [], events: [], rejected: null, emotes: {} };

export const useGame = create<GameStore>((set) => ({
  ...EMPTY,

  update: (view, events, players) => {
    if (players) clockOffset = Infinity; // neues Spiel oder neue Verbindung
    clockOffset = Math.min(clockOffset, Date.now() - view.now);
    set((state) => ({
      view,
      players: players ?? state.players,
      events: events.length
        ? [...state.events, ...events.map((e) => ({ ...e, id: nextID++ }))].slice(-MAX_EVENTS)
        : state.events,
    }));
  },
  reject: (message) => set({ rejected: { id: nextID++, message } }),
  emote: (seat, emote) => set((state) => ({ emotes: { ...state.emotes, [seat]: { id: nextID++, emote } } })),
  reset: () => set(EMPTY),
}));
