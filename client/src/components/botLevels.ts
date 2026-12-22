import type { ComponentType, SVGProps } from 'react';
import { Dices, Zap } from 'lucide-react';
import type { TranslationKey } from '@/i18n';
import { Furious, Goofy } from './botIcons';

// Die vier Regler eines Bots, im Dialog zum Einstellen und in der Lobby zum Ansehen
export type LevelKey = 'energy' | 'tilt' | 'chaos' | 'humor';

type Icon = ComponentType<SVGProps<SVGSVGElement>>;

export const LEVELS: { key: LevelKey; labelKey: TranslationKey; hintKey: TranslationKey; icon: Icon }[] = [
  { key: 'energy', labelKey: 'bot.energy', hintKey: 'bot.energyHint', icon: Zap },
  { key: 'tilt', labelKey: 'bot.tilt', hintKey: 'bot.tiltHint', icon: Furious },
  { key: 'chaos', labelKey: 'bot.chaos', hintKey: 'bot.chaosHint', icon: Dices },
  { key: 'humor', labelKey: 'bot.humor', hintKey: 'bot.humorHint', icon: Goofy },
];
