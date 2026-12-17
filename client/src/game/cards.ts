import { numberOf, type AbilityKind, type CardKind } from './types';

type CardInfo = { name: string; text: string; color: string; dark: string };

// Von kühl nach heiß, damit man eine hohe Zahl schon an der Farbe erkennt
const NUMBER_COLORS = [
  ['#5f8fd9', '#1c2f57'], ['#3fa7b5', '#0f3a44'], ['#4fa56a', '#14402a'],
  ['#d1a032', '#4d370b'], ['#dd7a35', '#562509'], ['#d9484a', '#560f16'],
];

const ABILITIES: Record<AbilityKind, CardInfo> = {
  stop: { name: 'Stop', text: 'A figure stops where it is and can\'t move for 5 seconds', color: '#e0474c', dark: '#4a0d14' },
  shield: { name: 'Shield', text: 'One of your figures is safe for 5 seconds', color: '#49b6f2', dark: '#0c2f52' },
  trap: { name: 'Trap', text: 'Whoever lands on it is launched 5 fields back', color: '#9a6bdb', dark: '#2a1449' },
  lock: { name: 'Lock', text: 'A random card of an opponent is blocked for 6 seconds', color: '#94a3b8', dark: '#222b3a' },
  joker: { name: 'Joker', text: 'Be any number from 1 to 6', color: '#e667b1', dark: '#48133f' },
  echo: { name: 'Echo', text: 'Play your last card again', color: '#38c6c0', dark: '#0b3b3d' },
  thief: { name: 'Thief', text: 'Steal a random card from an opponent', color: '#48b98a', dark: '#0c3a2b' },
};

export function cardInfo(kind: CardKind): CardInfo {
  const n = numberOf(kind);
  if (!n) return ABILITIES[kind as AbilityKind];
  const [color, dark] = NUMBER_COLORS[n - 1];
  return { name: n === 1 ? '1 step' : `${n} steps`, text: n === 6 ? 'Or bring a figure out' : '', color, dark };
}
