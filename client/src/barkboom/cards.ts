import { t, type TranslationKey } from '@/i18n';
import type { BarkCardKind } from './types';

export type BarkCardMeta = {
  nameKey: TranslationKey;
  textKey: TranslationKey;
  color: string;
  dark: string;
  group: 'danger' | 'defuse' | 'action' | 'breed';
  order: number;
};

export const BARK_CARDS: Record<BarkCardKind, BarkCardMeta> = {
  boom: {
    nameKey: 'bark.card.boom.name',
    textKey: 'bark.card.boom.text',
    color: '#ff4b3e',
    dark: '#3d0909',
    group: 'danger',
    order: 0,
  },
  defuse: {
    nameKey: 'bark.card.defuse.name',
    textKey: 'bark.card.defuse.text',
    color: '#34c77b',
    dark: '#093822',
    group: 'defuse',
    order: 1,
  },
  nope: {
    nameKey: 'bark.card.nope.name',
    textKey: 'bark.card.nope.text',
    color: '#e54865',
    dark: '#4a0d1d',
    group: 'action',
    order: 2,
  },
  attack: {
    nameKey: 'bark.card.attack.name',
    textKey: 'bark.card.attack.text',
    color: '#f28b30',
    dark: '#4d1f07',
    group: 'action',
    order: 3,
  },
  skip: {
    nameKey: 'bark.card.skip.name',
    textKey: 'bark.card.skip.text',
    color: '#4ea7f5',
    dark: '#0d2b52',
    group: 'action',
    order: 4,
  },
  favor: {
    nameKey: 'bark.card.favor.name',
    textKey: 'bark.card.favor.text',
    color: '#d96bb8',
    dark: '#451238',
    group: 'action',
    order: 5,
  },
  shuffle: {
    nameKey: 'bark.card.shuffle.name',
    textKey: 'bark.card.shuffle.text',
    color: '#9b72f2',
    dark: '#281352',
    group: 'action',
    order: 6,
  },
  future: {
    nameKey: 'bark.card.future.name',
    textKey: 'bark.card.future.text',
    color: '#2dc7be',
    dark: '#0a3a3d',
    group: 'action',
    order: 7,
  },
  pug: {
    nameKey: 'bark.card.pug.name',
    textKey: 'bark.card.pug.text',
    color: '#c99b63',
    dark: '#3d2812',
    group: 'breed',
    order: 10,
  },
  corgi: {
    nameKey: 'bark.card.corgi.name',
    textKey: 'bark.card.corgi.text',
    color: '#e09348',
    dark: '#47250b',
    group: 'breed',
    order: 11,
  },
  shiba: {
    nameKey: 'bark.card.shiba.name',
    textKey: 'bark.card.shiba.text',
    color: '#d97a4a',
    dark: '#421d0c',
    group: 'breed',
    order: 12,
  },
  dachshund: {
    nameKey: 'bark.card.dachshund.name',
    textKey: 'bark.card.dachshund.text',
    color: '#a66b46',
    dark: '#331c10',
    group: 'breed',
    order: 13,
  },
  poodle: {
    nameKey: 'bark.card.poodle.name',
    textKey: 'bark.card.poodle.text',
    color: '#c475d9',
    dark: '#381547',
    group: 'breed',
    order: 14,
  },
};

export const REQUESTABLE_KINDS: BarkCardKind[] = [
  'defuse', 'nope', 'attack', 'skip', 'favor', 'shuffle', 'future',
  'pug', 'corgi', 'shiba', 'dachshund', 'poodle',
];

export const isBreedKind = (kind: BarkCardKind) => BARK_CARDS[kind].group === 'breed';

export function barkCardInfo(kind: BarkCardKind, tr: (key: TranslationKey) => string = t) {
  const meta = BARK_CARDS[kind];
  return { ...meta, name: tr(meta.nameKey), text: tr(meta.textKey) };
}
