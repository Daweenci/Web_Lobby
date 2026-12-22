import { toast } from 'sonner';
import { useGame } from '@/game/gameStore';
import type { Move } from '@/game/types';
import { tServer } from '@/i18n';
import { MessageTypes } from '@/structs';
import type { Handlers, Send } from './types';

// Das laufende Spiel: Stand, Emotes, Zuschauer. Ein weiteres Spiel bekäme eine eigene Datei.

export const gameHandlers: Handlers = {
  [MessageTypes.ResponseGameUpdate]: (data) => {
    if (data.state.kind === 'senses') useGame.getState().updateSenses(data.state, data.players, data.chat);
    else if (data.state.kind === 'blanked') useGame.getState().updateBlanked(data.state, data.players, data.chat);
    else if (data.state.kind === 'bark-boom') useGame.getState().updateBark(data.state, data.players, data.chat);
    else useGame.getState().update(data.state, data.events, data.players, data.chat);
  },

  [MessageTypes.ResponseGameEmote]: (data) => {
    if (data.seat < 0) useGame.getState().spectatorEmote(data.name, data.emote);
    else useGame.getState().emote(data.seat, data.emote);
  },

  [MessageTypes.ResponseGameSpectators]: (data) => {
    useGame.getState().setSpectators(data.count);
  },

  [MessageTypes.ResponseGameNotice]: (data) => {
    // Oben und kurz, damit es nicht über der Hand liegt
    toast(tServer(data.code, data.params, data.message), { position: 'top-center', duration: 3000 });
  },

  [MessageTypes.ResponseGameLeft]: () => {
    useGame.getState().reset();
  },

  [MessageTypes.ResponseGameRejected]: (data) => {
    useGame.getState().reject(tServer(data.code, data.params, data.message));
  },

  [MessageTypes.ResponseGameEnded]: (data) => {
    useGame.getState().reset();
    toast(tServer(data.code, data.params, data.message));
  },
};

export const gameRequests = (sendMessage: Send) => ({
  playCard: (lobbyID: string, move: Move) =>
    sendMessage({ type: MessageTypes.RequestPlayCard, lobbyID, ...move }),

  newHand: (lobbyID: string) =>
    sendMessage({ type: MessageTypes.RequestNewHand, lobbyID }),

  // Sense Check: die Farbe auf den Reglern, mit lock endgültig
  sendSensesGuess: (lobbyID: string, answer: { h: number; s: number; v: number; hz: number }, lock: boolean) =>
    sendMessage({ type: MessageTypes.RequestSensesGuess, lobbyID, answer, lock }),

  // Blackout: Karten abgeben, als Judge wählen, Handtausch abstimmen
  submitBlanked: (lobbyID: string, cards: number[]) =>
    sendMessage({ type: MessageTypes.RequestBlankedSubmit, lobbyID, cards }),

  judgeBlanked: (lobbyID: string, entry: number) =>
    sendMessage({ type: MessageTypes.RequestBlankedJudge, lobbyID, entry }),

  voteBlankedRedraw: (lobbyID: string, yes: boolean) =>
    sendMessage({ type: MessageTypes.RequestBlankedRedraw, lobbyID, yes }),

  // Bark & Boom: Karten spielen, ziehen, nopen, Favor abgeben, Boom Pup verstecken
  barkPlay: (lobbyID: string, cards: number[], target: number, wanted: string) =>
    sendMessage({ type: MessageTypes.RequestBarkPlay, lobbyID, cards, target, wanted }),

  barkDraw: (lobbyID: string) =>
    sendMessage({ type: MessageTypes.RequestBarkDraw, lobbyID }),

  barkNope: (lobbyID: string) =>
    sendMessage({ type: MessageTypes.RequestBarkNope, lobbyID }),

  barkPassNope: (lobbyID: string) =>
    sendMessage({ type: MessageTypes.RequestBarkPassNope, lobbyID }),

  barkFavorGive: (lobbyID: string, card: number) =>
    sendMessage({ type: MessageTypes.RequestBarkFavorGive, lobbyID, card }),

  barkInsert: (lobbyID: string, index: number) =>
    sendMessage({ type: MessageTypes.RequestBarkInsert, lobbyID, index }),

  barkDismissPeek: (lobbyID: string) =>
    sendMessage({ type: MessageTypes.RequestBarkDismissPeek, lobbyID }),

  barkSetNopeMode: (lobbyID: string, mode: 'off' | 'auto' | 'on') =>
    sendMessage({ type: MessageTypes.RequestBarkNopeMode, lobbyID, mode }),

  sendEmote: (lobbyID: string, emote: string) =>
    sendMessage({ type: MessageTypes.RequestEmote, lobbyID, emote }),

  leaveGame: (lobbyID: string) =>
    sendMessage({ type: MessageTypes.RequestLeaveGame, lobbyID }),

  returnToGame: (lobbyID: string) =>
    sendMessage({ type: MessageTypes.RequestReturnToGame, lobbyID }),

  // Zuschauen von außen, ohne der Lobby beizutreten
  watchGame: (lobbyID: string, password: string) => {
    useGame.getState().watch(lobbyID);
    sendMessage({ type: MessageTypes.RequestWatchGame, lobbyID, password });
  },

  stopWatching: () => {
    useGame.getState().reset();
    sendMessage({ type: MessageTypes.RequestStopWatching });
  },
});
