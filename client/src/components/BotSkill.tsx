import { useT } from '@/i18n';
import { cn } from '@/lib/utils';
import { skillName, skillNames } from './skills';

type PickerProps = { value: number; onChange: (skill: number) => void; dark?: boolean; className?: string };

// Fünf Stufen nebeneinander, die gewählte mit Namen darunter
export function SkillPicker({ value, onChange, dark, className }: PickerProps) {
  const t = useT();
  const names = skillNames(t);
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <div className="grid grid-cols-5 gap-1" role="radiogroup" aria-label={t('bot.skill')}>
        {names.map((name, i) => {
          const skill = i + 1;
          const on = skill === value;
          return (
            <button
              key={skill} type="button" role="radio" aria-checked={on} title={`${skill}: ${name}`}
              onClick={() => onChange(skill)}
              className={cn(
                'rounded-md border py-1.5 text-sm font-bold tabular-nums transition outline-none focus-visible:ring-2 focus-visible:ring-ring',
                dark
                  ? on ? 'border-white/60 bg-white/15 text-white' : 'border-white/10 bg-white/[0.03] text-white/70 hover:bg-white/10'
                  : on ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-input/40 text-muted-foreground hover:bg-input',
              )}
            >
              {skill}
            </button>
          );
        })}
      </div>
      <p className={cn('text-center text-xs', dark ? 'text-white/60' : 'text-muted-foreground')}>{skillName(value, t)}</p>
    </div>
  );
}
