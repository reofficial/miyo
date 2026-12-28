const STORAGE_KEY = 'miyo-study-notes-v1';
const MAX_NOTE_LENGTH = 600;
const MAX_NOTES_PER_WORD = 8;

type NotesStore = Record<string, string[]>;

export function studyWordKey(word: string, reading: string): string {
  return `${word.trim()}|${reading.trim()}`;
}

/** Kanji-sheet notes get their own namespace so they never mix with word notes. */
export function studyKanjiKey(character: string): string {
  return `kanji::${character.trim()}`;
}

function readStore(): NotesStore {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    const out: NotesStore = {};
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (!Array.isArray(value)) continue;
      const notes = value
        .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
        .map((item) => item.trim().slice(0, MAX_NOTE_LENGTH))
        .slice(0, MAX_NOTES_PER_WORD);
      if (notes.length) out[key] = notes;
    }
    return out;
  } catch {
    return {};
  }
}

function writeStore(store: NotesStore): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Storage can be full or disabled; notes are a convenience, never block study.
  }
}

/** Mnemonics the learner wrote themselves, newest first. */
export function loadMyMnemonics(word: string, reading: string): string[] {
  return loadForKey(studyWordKey(word, reading));
}

export function addMyMnemonic(word: string, reading: string, text: string): string[] {
  return addForKey(studyWordKey(word, reading), text);
}

export function removeMyMnemonic(word: string, reading: string, index: number): string[] {
  return removeForKey(studyWordKey(word, reading), index);
}

/** Standalone notes written on a kanji detail sheet. */
export function loadMyKanjiMnemonics(character: string): string[] {
  return loadForKey(studyKanjiKey(character));
}

export function addMyKanjiMnemonic(character: string, text: string): string[] {
  return addForKey(studyKanjiKey(character), text);
}

export function removeMyKanjiMnemonic(character: string, index: number): string[] {
  return removeForKey(studyKanjiKey(character), index);
}

function loadForKey(key: string): string[] {
  return readStore()[key] ?? [];
}

function addForKey(key: string, text: string): string[] {
  const clean = text.replace(/\s+/g, ' ').trim().slice(0, MAX_NOTE_LENGTH);
  if (!clean) return loadForKey(key);
  const store = readStore();
  const existing = store[key] ?? [];
  const next = [clean, ...existing.filter((note) => note !== clean)].slice(0, MAX_NOTES_PER_WORD);
  store[key] = next;
  writeStore(store);
  return next;
}

function removeForKey(key: string, index: number): string[] {
  const store = readStore();
  const existing = store[key] ?? [];
  if (index < 0 || index >= existing.length) return existing;
  const next = existing.filter((_, i) => i !== index);
  if (next.length) store[key] = next;
  else delete store[key];
  writeStore(store);
  return next;
}
