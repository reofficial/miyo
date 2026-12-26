const STORAGE_KEY = 'miyo-study-notes-v1';
const MAX_NOTE_LENGTH = 600;
const MAX_NOTES_PER_WORD = 8;

type NotesStore = Record<string, string[]>;

export function studyWordKey(word: string, reading: string): string {
  return `${word.trim()}|${reading.trim()}`;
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
  return readStore()[studyWordKey(word, reading)] ?? [];
}

export function addMyMnemonic(word: string, reading: string, text: string): string[] {
  const clean = text.replace(/\s+/g, ' ').trim().slice(0, MAX_NOTE_LENGTH);
  if (!clean) return loadMyMnemonics(word, reading);
  const key = studyWordKey(word, reading);
  const store = readStore();
  const existing = store[key] ?? [];
  const next = [clean, ...existing.filter((note) => note !== clean)].slice(0, MAX_NOTES_PER_WORD);
  store[key] = next;
  writeStore(store);
  return next;
}

export function removeMyMnemonic(word: string, reading: string, index: number): string[] {
  const key = studyWordKey(word, reading);
  const store = readStore();
  const existing = store[key] ?? [];
  if (index < 0 || index >= existing.length) return existing;
  const next = existing.filter((_, i) => i !== index);
  if (next.length) store[key] = next;
  else delete store[key];
  writeStore(store);
  return next;
}
