import type { ClientMessage } from '@/structs';

// Jeder Bereich hat seine eigene Tabelle: Typ der Nachricht → was der Client damit macht.
// useWebSocket.tsx schlägt nur nach.

// Die Nachrichten kommen als JSON und werden hier nicht weiter geprüft
export type Data = ReturnType<typeof JSON.parse>;
export type Handlers = Record<string, (data: Data) => void>;
export type Send = (msg: ClientMessage) => boolean;

// Führt die Tabellen zusammen. Zwei Handler für denselben Typ wären ein Fehler.
export function merge(...tables: Handlers[]): Handlers {
  const all: Handlers = {};
  for (const table of tables) {
    for (const [type, handle] of Object.entries(table)) {
      if (all[type]) throw new Error(`two handlers for ${type}`);
      all[type] = handle;
    }
  }
  return all;
}
