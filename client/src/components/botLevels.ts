import type { ComponentType, SVGProps } from 'react';
import { Dices, Zap } from 'lucide-react';
import { Furious, Goofy } from './botIcons';

// Die vier Regler eines Bots, im Dialog zum Einstellen und in der Lobby zum Ansehen
export type LevelKey = 'energy' | 'tilt' | 'chaos' | 'humor';

type Icon = ComponentType<SVGProps<SVGSVGElement>>;

export const LEVELS: { key: LevelKey; label: string; icon: Icon; hint: string }[] = [
  { key: 'energy', label: 'Energy', icon: Zap, hint: 'How lively the bot is. 1: calm, short messages. 5: always hyped and a bit more talkative.' },
  { key: 'tilt', label: 'Tilt', icon: Furious, hint: 'How easily the bot gets annoyed. 1: almost never. 5: complains all the time.' },
  { key: 'chaos', label: 'Chaos', icon: Dices, hint: 'How unpredictable the bot is. 1: stays on topic. 5: derails every conversation.' },
  { key: 'humor', label: 'Humor', icon: Goofy, hint: 'How often the bot jokes. 1: rarely. 5: constantly.' },
];
