// Die Emotes, wie der Server sie kennt (emote.go), samt Schriftzug
export const EMOTES = ['hi', 'oops', 'sorry', 'wow', 'well-played', 'revenge'] as const;
export type Emote = (typeof EMOTES)[number];

export const EMOTE_TEXT: Record<Emote, string> = {
  hi: 'Hi!',
  oops: 'Oops!',
  sorry: 'Sorry!',
  wow: 'Wow!',
  'well-played': 'Well played!',
  revenge: 'Revenge!',
};
