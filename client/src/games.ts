// Alle Spiele, die der Admin in der Lobby auswählen kann. Die IDs müssen zu games.go passen.
export type GameInfo = {
  id: string;
  name: string;
  description: string;
  minPlayers: number;
  maxPlayers: number;
  keyForBots?: boolean; // braucht Gemini-Key, wenn Bots mitspielen
  soon?: boolean; // Platzhalter, nur zum Anschauen, der Server kennt es nicht
};

export const GAMES: GameInfo[] = [
  {
    id: 'card-ludo',
    name: 'Card Ludo',
    description: 'Ludo in real time. Cards instead of dice, everyone plays at once.',
    minPlayers: 2,
    maxPlayers: 4,
  },
  {
    id: 'sense-check',
    name: 'Sense Check',
    description: 'Ten quick tests of your senses. Colors, tones, rhythm, shapes and time.',
    minPlayers: 2,
    maxPlayers: 8,
  },
  {
    id: 'blanked',
    name: 'Blackout',
    description: '18+ fill-in-the-blank party cards. Submit your filthiest answer and let the judge pick anonymously.',
    minPlayers: 3,
    maxPlayers: 4,
    keyForBots: true,
  },
  // Platzhalter, damit man sieht, wie eine längere Liste wirkt. Später löschen.
  { id: 'word-rush', name: 'Word Rush', description: 'Build words from shared letters before the others do.', minPlayers: 2, maxPlayers: 8, soon: true },
  { id: 'tank-arena', name: 'Tank Arena', description: 'Small tanks, bouncing shots, last one standing wins.', minPlayers: 2, maxPlayers: 4, soon: true },
  { id: 'pixel-draw', name: 'Pixel Draw', description: 'One draws, everyone else guesses as fast as they can.', minPlayers: 3, maxPlayers: 8, soon: true },
  { id: 'mine-duel', name: 'Mine Duel', description: 'Minesweeper head to head on the same field.', minPlayers: 2, maxPlayers: 2, soon: true },
];

export const gameInfo = (id: string) => GAMES.find((g) => g.id === id) ?? GAMES[0];
