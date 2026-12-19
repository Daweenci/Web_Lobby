// Alle Spiele, die der Admin in der Lobby auswählen kann. Die IDs müssen zu games.go passen.
export type GameInfo = {
  id: string;
  name: string;
  description: string;
  minPlayers: number;
  maxPlayers: number;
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
    description: 'Nine quick tests of your senses. First up: see a color for five seconds, then mix it from memory.',
    minPlayers: 2,
    maxPlayers: 8,
  },
  // Platzhalter, damit man sieht, wie eine längere Liste wirkt. Später löschen.
  { id: 'word-rush', name: 'Word Rush', description: 'Build words from shared letters before the others do.', minPlayers: 2, maxPlayers: 8, soon: true },
  { id: 'tank-arena', name: 'Tank Arena', description: 'Small tanks, bouncing shots, last one standing wins.', minPlayers: 2, maxPlayers: 4, soon: true },
  { id: 'pixel-draw', name: 'Pixel Draw', description: 'One draws, everyone else guesses as fast as they can.', minPlayers: 3, maxPlayers: 8, soon: true },
  { id: 'mine-duel', name: 'Mine Duel', description: 'Minesweeper head to head on the same field.', minPlayers: 2, maxPlayers: 2, soon: true },
];

export const gameInfo = (id: string) => GAMES.find((g) => g.id === id) ?? GAMES[0];
