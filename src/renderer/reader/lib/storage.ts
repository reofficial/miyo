import type { PosCategory } from '@shared/types';
import { CARD_WIDTH_DEFAULT, clampCardWidth } from './cardSize';

export interface SavedWord {
  id: string;
  word: string;
  reading: string;
  romaji: string;
  posLabel: string;
  category: PosCategory;
  jlpt: string[];
  gloss?: string;
  meanings: string[];
  note?: string;
  context?: string;
  contextTranslation?: string;
  source?: 'screen' | 'manual';
  savedAt: number;
  jishoUrl?: string;
}

export type TextSize = 'sm' | 'md' | 'lg';
export type ThemeId = 'clover' | 'washi' | 'indigo' | 'sumi';

export interface ThemePreset {
  id: ThemeId;
  label: string;
  description: string;
  tone: 'Light' | 'Dark';
}

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: 'clover',
    label: 'Clover',
    description: 'Forest green on warm cream — Miyo’s signature look.',
    tone: 'Light',
  },
  {
    id: 'washi',
    label: 'Washi',
    description: 'Vermilion and warm paper — a traditional reading-desk palette.',
    tone: 'Light',
  },
  {
    id: 'indigo',
    label: 'Indigo',
    description: 'Indigo ink on cool ivory — calm and low-saturation.',
    tone: 'Light',
  },
  {
    id: 'sumi',
    label: 'Sumi',
    description: 'Ink-dark surfaces with cream text — designed for low light.',
    tone: 'Dark',
  },
];

export const DEFAULT_THEME: ThemeId = 'clover';

function isThemeId(value: unknown): value is ThemeId {
  return value === 'clover' || value === 'washi' || value === 'indigo' || value === 'sumi';
}

export const DEFAULT_HOVER_DELAY_MS = 400;

/** Presets shown in Settings → Reading. */
export const HOVER_DELAY_PRESETS = [
  { ms: 150, label: 'Fast' },
  { ms: 400, label: 'Balanced' },
  { ms: 700, label: 'Relaxed' },
] as const;

export interface ReaderPrefs {
  theme: ThemeId;
  textSize: TextSize;
  colorize: boolean;
  hoverDelayMs: number;
  /** Width of floating word cards in px; typography scales with it. */
  cardWidth: number;
}

const SAVED_KEY = 'miyo.savedWords.v1';
const PREFS_KEY = 'miyo.prefs.v1';
// The app was briefly called Yomu. Keep reading those keys once, then mirror
// them under the Miyo keys so existing libraries and settings carry over.
const LEGACY_SAVED_KEY = 'yomu.savedWords.v1';
const LEGACY_PREFS_KEY = 'yomu.prefs.v1';

function readStored(key: string, legacyKey: string): string | null {
  try {
    const current = localStorage.getItem(key);
    if (current !== null) return current;
    const legacy = localStorage.getItem(legacyKey);
    if (legacy !== null) {
      try {
        localStorage.setItem(key, legacy);
      } catch {
        /* storage is best effort */
      }
      return legacy;
    }
  } catch {
    /* storage is best effort */
  }
  return null;
}

function isSavedWord(value: unknown): value is SavedWord {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.id === 'string' &&
    typeof v.word === 'string' &&
    typeof v.reading === 'string' &&
    Array.isArray(v.meanings)
  );
}

export function loadSavedWords(): SavedWord[] {
  try {
    const raw = readStored(SAVED_KEY, LEGACY_SAVED_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(isSavedWord)
      .map((w) => ({ ...w, jlpt: Array.isArray(w.jlpt) ? w.jlpt : [] }))
      .sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
  } catch {
    return [];
  }
}

export function persistSavedWords(words: SavedWord[]): void {
  try {
    localStorage.setItem(SAVED_KEY, JSON.stringify(words));
  } catch {
    /* storage is best effort */
  }
}

export function loadPrefs(): ReaderPrefs {
  const fallback: ReaderPrefs = {
    theme: DEFAULT_THEME,
    textSize: 'md',
    colorize: true,
    hoverDelayMs: DEFAULT_HOVER_DELAY_MS,
    cardWidth: CARD_WIDTH_DEFAULT,
  };
  try {
    const raw = readStored(PREFS_KEY, LEGACY_PREFS_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<ReaderPrefs>;
    const textSize: TextSize = parsed.textSize === 'sm' || parsed.textSize === 'lg' ? parsed.textSize : 'md';
    const hoverDelayMs =
      typeof parsed.hoverDelayMs === 'number' && Number.isFinite(parsed.hoverDelayMs)
        ? Math.min(1000, Math.max(100, Math.round(parsed.hoverDelayMs)))
        : DEFAULT_HOVER_DELAY_MS;
    return {
      theme: isThemeId(parsed.theme) ? parsed.theme : DEFAULT_THEME,
      textSize,
      colorize: parsed.colorize !== false,
      hoverDelayMs,
      cardWidth: clampCardWidth(parsed.cardWidth),
    };
  } catch {
    return fallback;
  }
}

export function applyTheme(theme: ThemeId): void {
  document.documentElement.dataset.theme = theme;
}

export function persistPrefs(prefs: ReaderPrefs): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    /* ignore */
  }
}

export function makeSavedWordId(word: string, reading: string): string {
  return `${word.trim().toLowerCase()}::${reading.trim().toLowerCase()}`;
}

export function makeSavedWordIdFromTerm(word: string, reading: string): string {
  return makeSavedWordId(word, reading);
}
