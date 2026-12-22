import { useCallback, useSyncExternalStore } from 'react';
import { en, type TranslationKey } from './en';
import { de } from './de';

export type Language = 'en' | 'de';
export type { TranslationKey };

const STORAGE_KEY = 'language';
const DICTS: Record<Language, Record<TranslationKey, string>> = { en, de };

function readInitial(): Language {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === 'en' || stored === 'de') return stored;
    if (typeof navigator !== 'undefined' && navigator.language?.toLowerCase().startsWith('de')) {
      return 'de';
    }
  } catch { /* SSR / blockierter Storage */ }
  return 'en';
}

let current: Language = readInitial();
const listeners = new Set<() => void>();

function applyDocLang(lang: Language) {
  if (typeof document !== 'undefined') document.documentElement.lang = lang;
}
applyDocLang(current);

export const getLanguage = (): Language => current;

export function setLanguage(lang: Language) {
  if (lang === current) return;
  current = lang;
  try { localStorage.setItem(STORAGE_KEY, lang); } catch { /* ignorieren */ }
  applyDocLang(lang);
  listeners.forEach((l) => l());
}

export function onLanguage(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export const useLanguage = (): Language => useSyncExternalStore(onLanguage, getLanguage);

type Vars = Record<string, string | number>;

function format(template: string, vars?: Vars): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (_, k) => (k in vars ? String(vars[k]) : `{${k}}`));
}

// Übersetzt einen Schlüssel in der aktuell gewählten Sprache (auch außerhalb von React, z. B. WebSocket-Toasts)
export function t(key: TranslationKey, vars?: Vars, lang: Language = current): string {
  return format(DICTS[lang][key] ?? en[key], vars);
}

// Reaktiver Hook für React-Komponenten: zeichnet bei Sprachwechsel automatisch neu
export function useT() {
  const lang = useLanguage();
  return useCallback((key: TranslationKey, vars?: Vars) => t(key, vars, lang), [lang]);
}

// Übersetzt Bot-Vorlagen (Archetypes), die vom Server auf Englisch kommen
const ARCHETYPE_DE: Record<string, { name: string; summary: string }> = {
  chill: { name: 'Entspannt', summary: 'Locker drauf, spielt aus Spaß und nicht auf Krampf.' },
  tryhard: { name: 'Tryhard', summary: 'Will gewinnen und redet ständig über Taktik.' },
  'dad-gamer': { name: 'Dad Gamer', summary: 'Freundlicher Papa mit flachen Witzen, leicht aus der Zeit gefallen.' },
  'meme-lord': { name: 'Meme Lord', summary: 'Sagt kaum was Ernstes, alles ist eine Referenz.' },
  quiet: { name: 'Ruhig', summary: 'Sagt wenig — aber wenn, dann sitzt es.' },
  coach: { name: 'Coach', summary: 'Gibt ungefragt Tipps und ist sich immer sicher.' },
  tilted: { name: 'Tilted', summary: 'Schlecht gelaunt und meckert über alles.' },
  newbie: { name: 'Neuling', summary: 'Neu beim Zocken, neugierig und begeistert.' },
};

const ARCHETYPE_BY_NAME: Record<string, string> = {
  Chill: 'chill',
  Tryhard: 'tryhard',
  'Dad Gamer': 'dad-gamer',
  'Meme Lord': 'meme-lord',
  Quiet: 'quiet',
  Coach: 'coach',
  Tilted: 'tilted',
  Newbie: 'newbie',
};

export function translateArchetypeName(idOrName: string, lang: Language = current): string {
  if (lang !== 'de' || !idOrName) return idOrName;
  const key = ARCHETYPE_BY_NAME[idOrName] ?? idOrName;
  return ARCHETYPE_DE[key]?.name ?? idOrName;
}

export function translateArchetypeSummary(id: string, fallback: string, lang: Language = current): string {
  if (lang !== 'de') return fallback;
  return ARCHETYPE_DE[id]?.summary ?? fallback;
}

// Formatiert Dezimalzahlen passend zur Sprache (Komma auf Deutsch, Punkt auf Englisch)
export function formatDecimal(n: number, digits: number, lang: Language = current): string {
  const s = n.toFixed(digits);
  return lang === 'de' ? s.replace('.', ',') : s;
}

// Übersetzt strukturierte Server-Meldungen über code + params (mit Fallback auf den Server-Klartext).
// Enthält params.reasonCode einen eigenen Schlüssel (z. B. Gemini-Grund), wird er rekursiv als {reason} aufgelöst.
export function tServer(
  code?: string,
  params?: Record<string, unknown>,
  fallback?: string,
  lang: Language = current,
): string {
  const dict = DICTS[lang] as Record<string, string>;
  if (code && code in dict) {
    const vars: Vars = {};
    if (params) {
      for (const [k, v] of Object.entries(params)) {
        if (k === 'reasonCode' && typeof v === 'string' && v in dict) {
          vars.reason = dict[v];
        } else if (typeof v === 'string' || typeof v === 'number') {
          vars[k] = v;
        }
      }
    }
    return format(dict[code], vars);
  }
  return fallback ?? '';
}
