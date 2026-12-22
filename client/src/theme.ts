import { create } from 'zustand';
import type { TranslationKey } from './i18n';

export type Theme = {
  name: string;
  accent: string; // z. B. #f2a93b
};

// Die Farben dazu stehen in themes.css
export const THEMES: { name: string; labelKey: TranslationKey }[] = [
  { name: 'graphite', labelKey: 'settings.theme.graphite' },
  { name: 'black', labelKey: 'settings.theme.black' },
  { name: 'light', labelKey: 'settings.theme.light' },
  { name: 'sand', labelKey: 'settings.theme.sand' },
  { name: 'midnight', labelKey: 'settings.theme.midnight' },
  { name: 'ocean', labelKey: 'settings.theme.ocean' },
  { name: 'emerald', labelKey: 'settings.theme.emerald' },
  { name: 'violet', labelKey: 'settings.theme.violet' },
  { name: 'berry', labelKey: 'settings.theme.berry' },
  { name: 'crimson', labelKey: 'settings.theme.crimson' },
  { name: 'copper', labelKey: 'settings.theme.copper' },
  { name: 'sky', labelKey: 'settings.theme.sky' },
  { name: 'mint', labelKey: 'settings.theme.mint' },
  { name: 'bubblegum', labelKey: 'settings.theme.bubblegum' },
  { name: 'peach', labelKey: 'settings.theme.peach' },
];

export const ACCENTS: { color: string; labelKey: TranslationKey }[] = [
  { color: '#f2a93b', labelKey: 'settings.accent.amber' },
  { color: '#f2775a', labelKey: 'settings.accent.coral' },
  { color: '#ee6a9a', labelKey: 'settings.accent.pink' },
  { color: '#a98bf5', labelKey: 'settings.accent.violet' },
  { color: '#5b9df5', labelKey: 'settings.accent.blue' },
  { color: '#3cc0d6', labelKey: 'settings.accent.cyan' },
  { color: '#4fc27e', labelKey: 'settings.accent.green' },
];

const DEFAULT_THEME: Theme = { name: THEMES[0].name, accent: ACCENTS[0].color };
const STORAGE_KEY = 'theme';

// Absichtlich nicht im großen Store: Nach dem Logout soll die Seite so aussehen wie vorher
export const useTheme = create<Theme>(() => DEFAULT_THEME);

type RGB = [number, number, number];

// Beim Bauen wird aus #ffffff ein #fff
function parse(hex: string) {
  const digits = hex.length === 4 ? [...hex.slice(1)].map((d) => d + d) : hex.slice(1).match(/../g)!;
  return digits.map((d) => parseInt(d, 16)) as RGB;
}

function luminance(rgb: RGB) {
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: RGB, b: RGB) {
  const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (light + 0.05) / (dark + 0.05);
}

// Als Schrift braucht der Akzent mehr Abstand zum Hintergrund als auf einem Knopf. Er
// rückt deshalb so weit zur Schriftfarbe, bis man ihn auf allen Flächen lesen kann
function readable(accent: RGB, foreground: RGB, surfaces: RGB[]) {
  let mixed = accent;
  for (let share = 0; share <= 1; share += 0.05) {
    mixed = accent.map((v, i) => Math.round(v + (foreground[i] - v) * share)) as RGB;
    if (surfaces.every((surface) => contrast(mixed, surface) >= 4.5)) break;
  }
  return `rgb(${mixed.join(' ')})`;
}

// Was vom Server oder aus dem Browser-Speicher kommt, kann leer oder veraltet sein
function clean(theme: Partial<Theme> | null | undefined): Theme {
  return {
    name: THEMES.some((t) => t.name === theme?.name) ? theme!.name! : DEFAULT_THEME.name,
    accent: /^#[0-9a-f]{6}$/.test(theme?.accent ?? '') ? theme!.accent! : DEFAULT_THEME.accent,
  };
}

export function applyTheme(wanted: Partial<Theme> | null | undefined) {
  const theme = clean(wanted);
  const root = document.documentElement;
  root.dataset.theme = theme.name;

  const styles = getComputedStyle(root);
  const color = (name: string) => parse(styles.getPropertyValue(name).trim());
  const accent = parse(theme.accent);
  root.classList.toggle('dark', styles.colorScheme === 'dark');
  root.style.setProperty('--primary', theme.accent);
  root.style.setProperty(
    '--primary-foreground',
    contrast(accent, [255, 255, 255]) >= 4.5 ? '#ffffff' : '#1b1712',
  );
  root.style.setProperty(
    '--highlight',
    readable(accent, color('--foreground'), [color('--background'), color('--sidebar'), color('--card')]),
  );

  // Gespeichert wird am Konto. Die Kopie hier sorgt dafür, dass die Seite beim Laden
  // und vor dem Login gleich richtig aussieht
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(theme));
  } catch { /* privates Fenster ohne Speicher */ }
  useTheme.setState(theme);
}

export function applyStoredTheme() {
  let stored = null;
  try {
    stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
  } catch { /* unlesbar, dann die normalen Farben */ }
  applyTheme(stored);
}
