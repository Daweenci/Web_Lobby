import { t, type TranslationKey } from '@/i18n';

// Die Emotes, wie der Server sie kennt (emote.go), samt Schriftzug
export const EMOTES = ['hi', 'oops', 'sorry', 'wow', 'well-played', 'revenge'] as const;
export type Emote = (typeof EMOTES)[number];

const EMOTE_KEYS: Record<Emote, TranslationKey> = {
  hi: 'ludo.emote.hi',
  oops: 'ludo.emote.oops',
  sorry: 'ludo.emote.sorry',
  wow: 'ludo.emote.wow',
  'well-played': 'ludo.emote.well-played',
  revenge: 'ludo.emote.revenge',
};

export const emoteText = (emote: Emote, tr: (key: TranslationKey) => string = t) => tr(EMOTE_KEYS[emote]);
