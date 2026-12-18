// Spielstärke der Bots, 1 bis 5. 3 spielt wie die Bots bisher.
export const SKILLS = ['Rookie', 'Casual', 'Solid', 'Sharp', 'Ruthless'] as const;

export const skillName = (skill: number) => SKILLS[Math.min(Math.max(skill, 1), 5) - 1];

export const SKILL_HINT = 'How well the bot plays. 1: slow and easy going. 5: fast, precise timing, plays combos.';
