import { useId, useState } from 'react';
import { Trophy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Hint } from '@/components/ui/hint';
import { Label } from '@/components/ui/label';
import { Modal } from '@/components/ui/modal';
import { translateArchetypeName, translateArchetypeSummary, useLanguage, useT, type TranslationKey } from '@/i18n';
import { useStore } from '@/store';
import type { BotPreset, CustomBotConfig } from '@/structs';
import { LEVELS } from './botLevels';
import { LevelBar } from './LevelBar';
import { skillName, skillNames } from './skills';

type TraitKey = 'usesEmojis' | 'usesGamingSlang' | 'usesMemes' | 'asksQuestions';

const TRAITS: { key: TraitKey; labelKey: TranslationKey; hintKey: TranslationKey }[] = [
  { key: 'usesEmojis', labelKey: 'bot.trait.usesEmojis', hintKey: 'bot.trait.usesEmojisHint' },
  { key: 'usesGamingSlang', labelKey: 'bot.trait.usesGamingSlang', hintKey: 'bot.trait.usesGamingSlangHint' },
  { key: 'usesMemes', labelKey: 'bot.trait.usesMemes', hintKey: 'bot.trait.usesMemesHint' },
  { key: 'asksQuestions', labelKey: 'bot.trait.asksQuestions', hintKey: 'bot.trait.asksQuestionsHint' },
];

// Die Spielstärke gehört nicht zur Vorlage und bleibt beim Wechsel der Vorlage, wie sie ist
const toConfig = ({ id, energy, tilt, chaos, humor, usesEmojis, usesGamingSlang, usesMemes, asksQuestions }: BotPreset, skill = 3): CustomBotConfig =>
  ({ archetypeId: id, energy, tilt, chaos, humor, usesEmojis, usesGamingSlang, usesMemes, asksQuestions, skill });

const row = 'grid grid-cols-[1.25rem_4rem_1fr_5rem] items-center gap-2 text-sm';

type CustomBotModalProps = {
  onClose: () => void;
  onCreate: (config: CustomBotConfig) => void;
};

export function CustomBotModal({ onClose, onCreate }: CustomBotModalProps) {
  const t = useT();
  const lang = useLanguage();
  const presets = useStore((state) => state.botPresets);
  const [config, setConfig] = useState<CustomBotConfig>(() => toConfig(presets[0]));
  const id = useId();

  const preset = presets.find((p) => p.id === config.archetypeId) ?? presets[0];
  const presetName = translateArchetypeName(preset.name, lang);
  const presetSummary = translateArchetypeSummary(preset.id, preset.summary, lang);
  const presetConfig = toConfig(preset, config.skill);
  const changed = [...LEVELS, ...TRAITS].some(({ key }) => config[key] !== presetConfig[key]);

  return (
    <Modal title={t('bot.createTitle')} onClose={onClose}>
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <Label htmlFor={`${id}-preset`}>{t('bot.preset')}</Label>
            {changed && (
              <button onClick={() => setConfig(presetConfig)} className="text-sm leading-none text-highlight hover:underline">
                {t('bot.resetTo', { name: presetName })}
              </button>
            )}
          </div>
          <select
            id={`${id}-preset`}
            value={config.archetypeId}
            onChange={(e) => setConfig(toConfig(presets.find((p) => p.id === e.target.value)!, config.skill))}
            className="h-9 w-full rounded-md bg-input px-2.5 text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            {presets.map((p) => <option key={p.id} value={p.id}>{translateArchetypeName(p.name, lang)}</option>)}
          </select>
          <p className="text-sm text-muted-foreground">{presetSummary}</p>
        </div>

        <div className="flex flex-col gap-1">
          {/* Wie gut er spielt, abgesetzt von den Reglern für seine Art zu reden */}
          <Hint id={`${id}-skill`} text={t('bot.skillHint')}>
            <div className={row}>
              <Trophy className="size-4 text-muted-foreground" />
              <span className="font-semibold">{t('bot.skill')}</span>
              <LevelBar value={config.skill} onChange={(skill) => setConfig({ ...config, skill })} label={t('bot.skill')} describedBy={`${id}-skill`} names={skillNames(t)} />
              <span className="text-right font-semibold">{skillName(config.skill, t)}</span>
            </div>
          </Hint>
          <div className="my-2 border-t" />
          {LEVELS.map(({ key, labelKey, hintKey, icon: Icon }) => (
            <Hint key={key} id={`${id}-${key}`} text={t(hintKey)}>
              <div className={row}>
                <Icon className="size-4 text-muted-foreground" />
                {t(labelKey)}
                <LevelBar value={config[key]} onChange={(v) => setConfig({ ...config, [key]: v })} label={t(labelKey)} describedBy={`${id}-${key}`} />
                <span className="text-right font-semibold tabular-nums">{config[key]}</span>
              </div>
            </Hint>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-3">
          {TRAITS.map(({ key, labelKey, hintKey }) => (
            <Hint key={key} id={`${id}-${key}`} text={t(hintKey)}>
              <Label className="cursor-pointer">
                <Checkbox
                  checked={config[key]}
                  aria-describedby={`${id}-${key}`}
                  onCheckedChange={(checked) => setConfig({ ...config, [key]: checked === true })}
                />
                {t(labelKey)}
              </Label>
            </Hint>
          ))}
        </div>

        <div className="flex justify-end gap-2">
          <Button variant="soft" onClick={onClose}>{t('common.cancel')}</Button>
          <Button onClick={() => { onCreate(config); onClose(); }}>{t('bot.createButton')}</Button>
        </div>
      </div>
    </Modal>
  );
}
