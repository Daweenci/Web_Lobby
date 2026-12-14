import { useId, useState } from 'react';
import { Angry, Dices, Laugh, Zap, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Hint } from '@/components/ui/hint';
import { Label } from '@/components/ui/label';
import { Modal } from '@/components/ui/modal';
import { useStore } from '@/store';
import type { BotPreset, CustomBotConfig } from '@/structs';

type LevelKey = 'energy' | 'tilt' | 'chaos' | 'humor';
type TraitKey = 'usesEmojis' | 'usesGamingSlang' | 'usesMemes' | 'asksQuestions';

const LEVELS: { key: LevelKey; label: string; icon: LucideIcon; hint: string }[] = [
  { key: 'energy', label: 'Energy', icon: Zap, hint: 'How lively the bot is. 1: calm, short messages. 5: always hyped and a bit more talkative.' },
  { key: 'tilt', label: 'Tilt', icon: Angry, hint: 'How easily the bot gets annoyed. 1: almost never. 5: complains all the time.' },
  { key: 'chaos', label: 'Chaos', icon: Dices, hint: 'How unpredictable the bot is. 1: stays on topic. 5: derails every conversation.' },
  { key: 'humor', label: 'Humor', icon: Laugh, hint: 'How often the bot jokes. 1: rarely. 5: constantly.' },
];

const TRAITS: { key: TraitKey; label: string; hint: string }[] = [
  { key: 'usesEmojis', label: 'Uses emojis', hint: 'Adds an emoji now and then.' },
  { key: 'usesGamingSlang', label: 'Gaming slang', hint: 'Talks like a gamer: gg, nerf, carry...' },
  { key: 'usesMemes', label: 'Memes', hint: 'Drops memes and internet jokes.' },
  { key: 'asksQuestions', label: 'Asks questions', hint: 'Asks back to keep the chat going.' },
];

const toConfig = ({ id, energy, tilt, chaos, humor, usesEmojis, usesGamingSlang, usesMemes, asksQuestions }: BotPreset): CustomBotConfig =>
  ({ archetypeId: id, energy, tilt, chaos, humor, usesEmojis, usesGamingSlang, usesMemes, asksQuestions });

type CustomBotModalProps = {
  onClose: () => void;
  onCreate: (config: CustomBotConfig) => void;
};

export function CustomBotModal({ onClose, onCreate }: CustomBotModalProps) {
  const presets = useStore((state) => state.botPresets);
  const [config, setConfig] = useState<CustomBotConfig>(() => toConfig(presets[0]));
  const id = useId();

  const preset = presets.find((p) => p.id === config.archetypeId) ?? presets[0];
  const presetConfig = toConfig(preset);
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
            onChange={(e) => setConfig(toConfig(presets.find((p) => p.id === e.target.value)!))}
            className="h-9 w-full rounded-md bg-input px-2.5 text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            {presets.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <p className="text-sm text-muted-foreground">{preset.summary}</p>
        </div>

        <div className="flex flex-col gap-3">
          {LEVELS.map(({ key, label, icon: Icon, hint }) => (
            <Hint key={key} id={`${id}-${key}`} text={hint}>
              <label className="grid grid-cols-[1.25rem_4rem_1fr_1rem] items-center gap-2 text-sm">
                <Icon className="size-4 text-muted-foreground" />
                {label}
                <input
                  type="range"
                  min={1}
                  max={5}
                  step={1}
                  value={config[key]}
                  aria-describedby={`${id}-${key}`}
                  onChange={(e) => setConfig({ ...config, [key]: Number(e.target.value) })}
                  className="w-full cursor-pointer accent-primary"
                />
                <span className="text-right font-semibold tabular-nums">{config[key]}</span>
              </label>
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
