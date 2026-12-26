import type { PosCategory } from '@shared/types';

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

export interface ReaderPrefs {
  textSize: TextSize;
  colorize: boolean;
}

const SAVED_KEY = 'yomu.savedWords.v1';
const PREFS_KEY = 'yomu.prefs.v1';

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
    const raw = localStorage.getItem(SAVED_KEY);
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
  const fallback: ReaderPrefs = { textSize: 'md', colorize: true };
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<ReaderPrefs>;
    const textSize: TextSize = parsed.textSize === 'sm' || parsed.textSize === 'lg' ? parsed.textSize : 'md';
    return { textSize, colorize: parsed.colorize !== false };
  } catch {
    return fallback;
  }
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
