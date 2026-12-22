import { t, type TranslationKey } from '@/i18n';

// Spielstärke der Bots, 1 bis 5. 3 spielt wie die Bots bisher.
export const SKILL_KEYS: readonly TranslationKey[] = [
  'bot.skill.1',
  'bot.skill.2',
  'bot.skill.3',
  'bot.skill.4',
  'bot.skill.5',
] as const;

export const skillName = (skill: number, tr: (key: TranslationKey) => string = t) =>
  tr(SKILL_KEYS[Math.min(Math.max(skill, 1), 5) - 1]);

export const skillNames = (tr: (key: TranslationKey) => string = t) => SKILL_KEYS.map((k) => tr(k));
