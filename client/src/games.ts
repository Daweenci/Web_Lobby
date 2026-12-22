import type { TranslationKey } from '@/i18n';

// Alle Spiele, die man in der Lobby wählen kann. Die spielbaren stehen genauso in games.go.
export type GameInfo = {
  id: string;
  nameKey: TranslationKey;
  descKey: TranslationKey;
  minPlayers: number;
  maxPlayers: number;
  soon?: boolean; // Platzhalter, noch nicht wählbar
  keyForBots?: boolean; // braucht einen Gemini-Key, sobald Bots mitspielen
};

export const GAMES: GameInfo[] = [
  {
    id: 'card-ludo',
    nameKey: 'games.cardLudo.name',
    descKey: 'games.cardLudo.desc',
    minPlayers: 2,
    maxPlayers: 4,
  },
  {
    id: 'sense-check',
    nameKey: 'games.senseCheck.name',
    descKey: 'games.senseCheck.desc',
    minPlayers: 2,
    maxPlayers: 8,
  },
  {
    id: 'blanked',
    nameKey: 'games.blanked.name',
    descKey: 'games.blanked.desc',
    minPlayers: 3,
    maxPlayers: 4,
    keyForBots: true,
  },
  {
    id: 'bark-boom',
    nameKey: 'games.barkBoom.name',
    descKey: 'games.barkBoom.desc',
    minPlayers: 2,
    maxPlayers: 4,
  },
  // Platzhalter, damit man sieht, wie eine längere Liste wirkt. Später löschen.
  {
    id: 'placeholder-1',
    nameKey: 'games.placeholder.name',
    descKey: 'games.placeholder.desc',
    minPlayers: 2,
    maxPlayers: 4,
    soon: true,
  },
];

export const gameInfo = (id: string) => GAMES.find((g) => g.id === id) ?? GAMES[0];

export const gameName = (id: string, tr: (key: TranslationKey) => string) => tr(gameInfo(id).nameKey);
export const gameDesc = (id: string, tr: (key: TranslationKey) => string) => tr(gameInfo(id).descKey);
