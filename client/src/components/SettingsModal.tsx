import { useState } from 'react';
import { Check, Globe, KeyRound, Music, Palette, Pipette, Volume1, Volume2, VolumeX, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { TextField } from '@/components/ui/field';
import { Label } from '@/components/ui/label';
import { Modal } from '@/components/ui/modal';
import { setLanguage, useLanguage, useT, type Language, type TranslationKey } from '@/i18n';
import { cn } from '@/lib/utils';
import { useStore } from '@/store';
import { useCheckedInput } from '@/useCheckedInput';
import { ACCENTS, THEMES, useTheme, type Theme } from '@/theme';
import { setVolume, toggleMute, useVolume, type Channel } from '@/volume';

type SettingsModalProps = {
  onClose: () => void;
  onSetTheme: (theme: Theme) => void;
  onSetApiKey: (apiKey: string) => void;
  onSetKeySaver: (enabled: boolean) => void;
};

const SECTIONS: readonly { id: 'appearance' | 'sound' | 'language' | 'apiKey'; labelKey: TranslationKey; icon: LucideIcon }[] = [
  { id: 'appearance', labelKey: 'settings.appearance', icon: Palette },
  { id: 'sound', labelKey: 'settings.sound', icon: Volume2 },
  { id: 'language', labelKey: 'settings.language', icon: Globe },
  { id: 'apiKey', labelKey: 'settings.apiKey', icon: KeyRound },
];

export function SettingsModal({ onClose, onSetTheme, onSetApiKey, onSetKeySaver }: SettingsModalProps) {
  const t = useT();
  const [section, setSection] = useState<(typeof SECTIONS)[number]['id']>('appearance');

  return (
    <Modal
      title={t(SECTIONS.find((s) => s.id === section)!.labelKey)}
      onClose={onClose}
      className="sm:h-150 sm:max-w-3xl"
      sidebar={
        <nav className="shrink-0 bg-sidebar p-3 sm:w-48">
          <h2 className="px-3 pt-2 pb-3 text-lg font-bold">{t('settings.title')}</h2>
          <ul className="flex gap-1 sm:flex-col">
            {SECTIONS.map(({ id, labelKey, icon: Icon }) => (
              <li key={id}>
                <button
                  onClick={() => setSection(id)}
                  aria-current={section === id ? 'page' : undefined}
                  className={cn(
                    'flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-sm font-medium whitespace-nowrap text-muted-foreground outline-none transition hover:bg-accent/60 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring',
                    section === id && 'bg-accent text-foreground',
                  )}
                >
                  <Icon className="size-4 shrink-0" />
                  {t(labelKey)}
                </button>
              </li>
            ))}
          </ul>
        </nav>
      }
    >
      {section === 'appearance' && <ThemeSettings onSetTheme={onSetTheme} />}
      {section === 'sound' && <SoundSettings />}
      {section === 'language' && <LanguageSettings />}
      {section === 'apiKey' && <ApiKeySettings onSetApiKey={onSetApiKey} onSetKeySaver={onSetKeySaver} />}
    </Modal>
  );
}

function LanguageSettings() {
  const t = useT();
  const lang = useLanguage();
  const options: { id: Language; titleKey: TranslationKey; subKey: TranslationKey; badge: string }[] = [
    { id: 'de', titleKey: 'settings.langDe', subKey: 'settings.langDeSub', badge: 'DE' },
    { id: 'en', titleKey: 'settings.langEn', subKey: 'settings.langEnSub', badge: 'EN' },
  ];

  return (
    <section className="flex flex-col gap-4">
      <div>
        <h3 className="text-sm font-semibold">{t('settings.langHeading')}</h3>
        <p className="mt-0.5 text-sm text-muted-foreground">{t('settings.langHint')}</p>
      </div>
      <div className="flex flex-col gap-2" role="radiogroup" aria-label={t('settings.langHeading')}>
        {options.map(({ id, titleKey, subKey, badge }) => {
          const active = lang === id;
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => setLanguage(id)}
              className={cn(
                'flex w-full items-center gap-3 rounded-lg border px-3.5 py-3 text-left transition-colors',
                active ? 'border-primary/70 bg-primary/15' : 'border-border/70 bg-card hover:bg-accent',
              )}
            >
              <span className={cn(
                'grid size-9 shrink-0 place-items-center rounded-md text-xs font-extrabold tracking-wider',
                active ? 'bg-primary text-primary-foreground' : 'bg-accent text-muted-foreground',
              )}>
                {badge}
              </span>
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block text-sm font-semibold">{t(titleKey)}</span>
                <span className="mt-0.5 block text-xs text-muted-foreground">{t(subKey)}</span>
              </span>
              {active && <Check className="size-5 shrink-0 text-primary" aria-hidden />}
            </button>
          );
        })}
      </div>
    </section>
  );
}

function ThemeSettings({ onSetTheme }: { onSetTheme: (theme: Theme) => void }) {
  const t = useT();
  const theme = useTheme();
  const customAccent = !ACCENTS.some((a) => a.color === theme.accent);

  return (
    <div className="flex flex-col gap-6">
      <section>
        <h3 className="mb-2 text-sm font-semibold text-muted-foreground">{t('settings.colorScheme')}</h3>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {THEMES.map(({ name, labelKey }) => (
            <button
              key={name}
              onClick={() => onSetTheme({ ...theme, name })}
              aria-pressed={theme.name === name}
              className="group flex flex-col gap-1.5 text-sm font-medium outline-none"
            >
              {/* Verkleinerte Seite in den Farben des Schemas */}
              <span
                data-theme={name}
                className={cn(
                  'flex h-16 w-full overflow-hidden rounded-lg border bg-background ring-offset-2 ring-offset-card transition group-hover:brightness-110 group-focus-visible:ring-2 group-focus-visible:ring-foreground',
                  theme.name === name && 'ring-2 ring-primary',
                )}
              >
                <span className="flex w-1/3 flex-col gap-1 bg-sidebar p-1.5">
                  <span className="h-1.5 rounded-full bg-accent" />
                  <span className="h-1.5 w-2/3 rounded-full bg-accent" />
                </span>
                <span className="flex flex-1 flex-col gap-1.5 p-2">
                  <span className="h-1.5 w-3/4 rounded-full bg-foreground/80" />
                  <span className="h-1.5 w-1/2 rounded-full bg-muted-foreground" />
                  <span className="mt-auto h-2.5 w-7 self-end rounded-sm bg-primary" />
                </span>
              </span>
              {t(labelKey)}
            </button>
          ))}
        </div>
      </section>

      <section>
        <h3 className="mb-2 text-sm font-semibold text-muted-foreground">{t('settings.accentColor')}</h3>
        <div className="flex flex-wrap gap-3 p-1">
          {ACCENTS.map(({ color, labelKey }) => {
            const label = t(labelKey);
            return (
              <button
                key={color}
                onClick={() => onSetTheme({ ...theme, accent: color })}
                aria-label={label}
                title={label}
                aria-pressed={theme.accent === color}
                style={{ backgroundColor: color }}
                className={cn(swatch, theme.accent === color && 'ring-2 ring-foreground')}
              >
                {theme.accent === color && <Check className="size-4 text-primary-foreground" strokeWidth={3.5} />}
              </button>
            );
          })}
          <label
            title={t('settings.ownColor')}
            style={customAccent ? { backgroundColor: theme.accent } : undefined}
            className={cn(
              swatch,
              'relative cursor-pointer has-focus-visible:ring-2 has-focus-visible:ring-foreground',
              customAccent ? 'text-primary-foreground ring-2 ring-foreground' : 'bg-accent text-foreground',
            )}
          >
            <Pipette className="size-4" />
            <input
              type="color"
              aria-label={t('settings.ownColor')}
              value={theme.accent}
              onChange={(e) => onSetTheme({ ...theme, accent: e.target.value })}
              className="absolute inset-0 size-full cursor-pointer opacity-0"
            />
          </label>
        </div>
      </section>
    </div>
  );
}

// Lautstärken, im Browser gemerkt. Spiele haben teils einen eigenen Regler, der
// verstellt denselben Wert.
function SoundSettings() {
  const t = useT();
  return (
    <div className="flex flex-col gap-6">
      <VolumeRow channel="music" label={t('settings.music')} hint={t('settings.musicHint')} icon={Music} />
      <VolumeRow channel="sfx" label={t('settings.sfx')} hint={t('settings.sfxHint')} icon={Volume2} />
    </div>
  );
}

function VolumeRow({ channel, label, hint, icon: Icon }: { channel: Channel; label: string; hint: string; icon: LucideIcon }) {
  const t = useT();
  const volume = useVolume(channel);
  const MuteIcon = volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2;
  return (
    <section>
      <h3 className="flex items-center gap-2 text-sm font-semibold"><Icon className="size-4 text-muted-foreground" />{label}</h3>
      <p className="mt-0.5 text-sm text-muted-foreground">{hint}</p>
      <div className="mt-3 flex items-center gap-3">
        <button
          type="button"
          onClick={() => toggleMute(channel)}
          aria-label={volume === 0 ? t('settings.unmute', { label }) : t('settings.mute', { label })}
          className="grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground outline-none transition hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        >
          <MuteIcon className="size-4" />
        </button>
        <input
          type="range" min={0} max={1} step={0.01} value={volume}
          aria-label={t('settings.volumeAria', { label })}
          className="volume-range"
          style={{ '--fill': `${volume * 100}%` } as React.CSSProperties}
          onChange={(e) => setVolume(channel, Number(e.target.value))}
        />
        <span className="w-10 shrink-0 text-right text-sm tabular-nums text-muted-foreground">{Math.round(volume * 100)}%</span>
      </div>
    </section>
  );
}

const swatch =
  'flex size-9 items-center justify-center rounded-full outline-none ring-offset-2 ring-offset-card transition hover:brightness-110 focus-visible:ring-2 focus-visible:ring-foreground';

function ApiKeySettings({ onSetApiKey, onSetKeySaver }: { onSetApiKey: (apiKey: string) => void; onSetKeySaver: (enabled: boolean) => void }) {
  const t = useT();
  const hasApiKey = useStore((state) => state.hasApiKey);
  const keySaver = useStore((state) => state.keySaver);
  const apiKey = useCheckedInput('apiKey');

  return (
    <section className="flex flex-col gap-5">
      <p className="text-sm text-muted-foreground">
        {t('settings.apiKeyDesc')}{' '}
        <a
          href="https://aistudio.google.com/apikey"
          target="_blank"
          rel="noreferrer"
          className="text-highlight underline-offset-2 hover:underline"
        >
          {t('settings.getKey')}
        </a>
      </p>
      <form onSubmit={(e) => { e.preventDefault(); apiKey.submit(onSetApiKey); }} className="flex gap-2">
        <TextField
          type="password"
          autoComplete="off"
          value={apiKey.value}
          error={apiKey.error}
          onChange={apiKey.onChange}
          placeholder={hasApiKey ? t('settings.replaceKey') : t('settings.pasteKey')}
          aria-label={t('settings.apiKey')}
        />
        <Button type="submit">{t('common.save')}</Button>
      </form>
      {hasApiKey && (
        <div className="flex items-center justify-between text-sm">
          <span className="flex items-center gap-1.5 text-online"><Check className="size-4" /> {t('settings.keySaved')}</span>
          <button onClick={() => onSetApiKey('')} className="text-destructive hover:underline">{t('common.remove')}</button>
        </div>
      )}

      <div className="rounded-lg border bg-sidebar/60 p-3.5">
        <Label className="cursor-pointer items-start gap-3 leading-snug">
          <Checkbox
            className="mt-0.5"
            checked={keySaver}
            onCheckedChange={(checked) => onSetKeySaver(checked === true)}
          />
          <span className="flex flex-col gap-1">
            <span className="font-semibold text-foreground">{t('settings.quotaTitle')}</span>
            <span className="text-xs font-normal text-muted-foreground">
              {t('settings.quotaDesc')}
            </span>
          </span>
        </Label>
      </div>
    </section>
  );
}
