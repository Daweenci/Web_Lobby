import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Hint } from '@/components/ui/hint';
import { Label } from '@/components/ui/label';
import { Modal } from '@/components/ui/modal';
import { useStore } from '@/store';
import type { BotPreset, CustomBotConfig } from '@/structs';
import { LEVELS } from './botLevels';
import { LevelBar } from './LevelBar';
import { SKILL_HINT, SKILLS, skillName } from './skills';
import { Trophy } from 'lucide-react';

type TraitKey = 'usesEmojis' | 'usesGamingSlang' | 'usesMemes' | 'asksQuestions';

const TRAITS: { key: TraitKey; label: string; hint: string }[] = [
  { key: 'usesEmojis', label: 'Uses emojis', hint: 'Adds an emoji now and then.' },
  { key: 'usesGamingSlang', label: 'Gaming slang', hint: 'Talks like a gamer: gg, nerf, carry...' },
  { key: 'usesMemes', label: 'Memes', hint: 'Drops memes and internet jokes.' },
  { key: 'asksQuestions', label: 'Asks questions', hint: 'Asks back to keep the chat going.' },
];

// Die Spielstärke gehört nicht zur Vorlage und bleibt beim Wechsel der Vorlage, wie sie ist
const toConfig = ({ id, energy, tilt, chaos, humor, usesEmojis, usesGamingSlang, usesMemes, asksQuestions }: BotPreset, skill = 3): CustomBotConfig =>
  ({ archetypeId: id, energy, tilt, chaos, humor, usesEmojis, usesGamingSlang, usesMemes, asksQuestions, skill });

const row = 'grid grid-cols-[1.25rem_4rem_1fr_4.5rem] items-center gap-2 text-sm';

type CustomBotModalProps = {
  onClose: () => void;
  onCreate: (config: CustomBotConfig) => void;
};

export function CustomBotModal({ onClose, onCreate }: CustomBotModalProps) {
  const presets = useStore((state) => state.botPresets);
  const [config, setConfig] = useState<CustomBotConfig>(() => toConfig(presets[0]));
  const id = useId();

  const preset = presets.find((p) => p.id === config.archetypeId) ?? presets[0];
  const presetConfig = toConfig(preset, config.skill);
  const changed = [...LEVELS, ...TRAITS].some(({ key }) => config[key] !== presetConfig[key]);

  return (
    <Modal title="Create custom bot" onClose={onClose}>
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <Label htmlFor={`${id}-preset`}>Preset</Label>
            {changed && (
              <button onClick={() => setConfig(presetConfig)} className="text-sm leading-none text-highlight hover:underline">
                Reset to {preset.name}
              </button>
            )}
          </div>
          <select
            id={`${id}-preset`}
            value={config.archetypeId}
            onChange={(e) => setConfig(toConfig(presets.find((p) => p.id === e.target.value)!, config.skill))}
            className="h-9 w-full rounded-md bg-input px-2.5 text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            {presets.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <p className="text-sm text-muted-foreground">{preset.summary}</p>
        </div>

        <div className="flex flex-col gap-1">
          {/* Wie gut er spielt, abgesetzt von den Reglern für seine Art zu reden */}
          <Hint id={`${id}-skill`} text={SKILL_HINT}>
            <div className={row}>
              <Trophy className="size-4 text-muted-foreground" />
              <span className="font-semibold">Skill</span>
              <LevelBar value={config.skill} onChange={(skill) => setConfig({ ...config, skill })} label="Skill" describedBy={`${id}-skill`} names={SKILLS} />
              <span className="text-right font-semibold">{skillName(config.skill)}</span>
            </div>
          </Hint>
          <div className="my-2 border-t" />
          {LEVELS.map(({ key, label, icon: Icon, hint }) => (
            <Hint key={key} id={`${id}-${key}`} text={hint}>
              <div className={row}>
                <Icon className="size-4 text-muted-foreground" />
                {label}
                <LevelBar value={config[key]} onChange={(v) => setConfig({ ...config, [key]: v })} label={label} describedBy={`${id}-${key}`} />
                <span className="text-right font-semibold tabular-nums">{config[key]}</span>
              </div>
            </Hint>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-3">
          {TRAITS.map(({ key, label, hint }) => (
            <Hint key={key} id={`${id}-${key}`} text={hint}>
              <Label className="cursor-pointer">
                <Checkbox
                  checked={config[key]}
                  aria-describedby={`${id}-${key}`}
                  onCheckedChange={(checked) => setConfig({ ...config, [key]: checked === true })}
                />
                {label}
              </Label>
            </Hint>
          ))}
        </div>

        <div className="flex justify-end gap-2">
          <Button variant="soft" onClick={onClose}>Cancel</Button>
          <Button onClick={() => { onCreate(config); onClose(); }}>Create bot</Button>
        </div>
      </div>
    </Modal>
  );
}
