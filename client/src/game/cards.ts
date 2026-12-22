import { t, type TranslationKey } from '@/i18n';
import { numberOf, type AbilityKind, type CardKind } from './types';

type CardInfo = { name: string; text: string; color: string; dark: string };

// Von kühl nach heiß, damit man eine hohe Zahl schon an der Farbe erkennt
const NUMBER_COLORS = [
  ['#5f8fd9', '#1c2f57'], ['#3fa7b5', '#0f3a44'], ['#4fa56a', '#14402a'],
  ['#d1a032', '#4d370b'], ['#dd7a35', '#562509'], ['#d9484a', '#560f16'],
];

const ABILITY_META: Record<AbilityKind, { nameKey: TranslationKey; textKey: TranslationKey; color: string; dark: string }> = {
  stop: { nameKey: 'ludo.card.stop.name', textKey: 'ludo.card.stop.text', color: '#e0474c', dark: '#4a0d14' },
  shield: { nameKey: 'ludo.card.shield.name', textKey: 'ludo.card.shield.text', color: '#49b6f2', dark: '#0c2f52' },
  trap: { nameKey: 'ludo.card.trap.name', textKey: 'ludo.card.trap.text', color: '#9a6bdb', dark: '#2a1449' },
  lock: { nameKey: 'ludo.card.lock.name', textKey: 'ludo.card.lock.text', color: '#94a3b8', dark: '#222b3a' },
  joker: { nameKey: 'ludo.card.joker.name', textKey: 'ludo.card.joker.text', color: '#e667b1', dark: '#48133f' },
  echo: { nameKey: 'ludo.card.echo.name', textKey: 'ludo.card.echo.text', color: '#38c6c0', dark: '#0b3b3d' },
  thief: { nameKey: 'ludo.card.thief.name', textKey: 'ludo.card.thief.text', color: '#48b98a', dark: '#0c3a2b' },
};

export function cardInfo(kind: CardKind, tr: (key: TranslationKey, vars?: Record<string, string | number>) => string = t): CardInfo {
  const n = numberOf(kind);
  if (!n) {
    const a = ABILITY_META[kind as AbilityKind];
    return { name: tr(a.nameKey), text: tr(a.textKey), color: a.color, dark: a.dark };
  }
  const [color, dark] = NUMBER_COLORS[n - 1];
  return {
    name: n === 1 ? tr('ludo.card.stepOne') : tr('ludo.card.stepMany', { n }),
    text: n === 6 ? tr('ludo.card.sixHint') : '',
    color,
    dark,
  };
}
