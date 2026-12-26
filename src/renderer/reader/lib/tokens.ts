import { toRomaji } from 'wanakana';
import type { PosCategory, SentenceTokenNote, Token } from '@shared/types';
import { lookupGrammar, type GrammarNote } from './grammar';
import { normalizeAiPos } from './pos';

const JAPANESE_RE = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff々〆ヵヶ]/;
const PARTICLE_ROMAJI: Record<string, string> = { は: 'wa', へ: 'e', を: 'o' };

export interface EffectiveToken {
  token: Token;
  category: PosCategory;
  posLabel: string;
  /** Best display form: dictionary form for inflected words, surface for particles/auxiliaries. */
  word: string;
  reading: string;
  romaji: string;
  surfaceWord: string;
  surfaceReading: string;
  surfaceRomaji: string;
  isFunction: boolean;
  isInflected: boolean;
  grammar: GrammarNote | null;
  jishoTerm: string | null;
  /** True when Sensei corrected the analyzer's lemma or part of speech. */
  corrected: boolean;
  correctionLabel: string;
}

function toHiragana(value: string): string {
  let out = '';
  for (const ch of value) {
    const code = ch.charCodeAt(0);
    out += code >= 0x30a1 && code <= 0x30f6 ? String.fromCharCode(code - 0x60) : ch;
  }
  return out;
}

function safeRomaji(kana: string): string {
  try {
    return toRomaji(kana);
  } catch {
    return '';
  }
}

export function getEffectiveToken(token: Token, note?: SentenceTokenNote): EffectiveToken {
  const aiPos = normalizeAiPos(note?.pos);
  const category: PosCategory = aiPos?.category ?? token.category;
  const posLabel = aiPos?.label ?? token.posLabel;
  const isFunction = category === 'particle' || category === 'auxiliary';

  const surfaceWord = token.surface;
  const surfaceReading = token.reading || token.surface;
  const surfaceRomaji = token.romaji || safeRomaji(surfaceReading);

  const nativeWord = isFunction ? token.surface : token.base && token.base !== '*' ? token.base : token.surface;
  const word = (note?.lemma && note.lemma.trim()) || nativeWord || token.surface;

  let reading: string;
  let romaji: string;
  if (note?.reading && note.reading.trim()) {
    reading = toHiragana(note.reading.trim());
    romaji = safeRomaji(reading);
    if (category === 'particle' && PARTICLE_ROMAJI[token.surface] && reading === token.surface) {
      romaji = PARTICLE_ROMAJI[token.surface];
    }
  } else if (isFunction) {
    reading = surfaceReading;
    romaji = surfaceRomaji;
  } else {
    const baseKana = token.baseReading || token.reading || word;
    reading = baseKana;
    romaji = token.baseRomaji || safeRomaji(baseKana);
  }
  if (category === 'particle' && PARTICLE_ROMAJI[token.surface]) {
    romaji = PARTICLE_ROMAJI[token.surface];
    if (!note?.reading) reading = token.surface === 'は' ? surfaceReading : token.surface;
  }
  if (!reading) reading = word;

  const isInflected = !isFunction && !!word && word !== surfaceWord;

  const grammar = lookupGrammar({ category, surface: token.surface, base: token.base, pos: category });

  let jishoTerm: string | null = null;
  if (note?.lemma && note.lemma.trim()) {
    const cleaned = note.lemma.replace(/\s+/g, ' ').trim();
    if (cleaned) jishoTerm = cleaned;
  } else if (category === 'auxiliary') {
    jishoTerm = null;
  } else {
    const raw = category === 'particle' ? token.surface : word;
    const cleaned = (raw || '').replace(/\s+/g, ' ').trim();
    if (cleaned && JAPANESE_RE.test(cleaned)) jishoTerm = cleaned;
  }

  const baseForCompare = token.base && token.base !== '*' ? token.base : token.surface;
  const corrected =
    (!!note?.lemma && note.lemma.trim() !== '' && note.lemma.trim() !== baseForCompare) ||
    (!!aiPos && aiPos.category !== token.category);

  let correctionLabel = '';
  if (corrected) {
    const original = `${token.base && token.base !== '*' ? token.base : token.surface}${
      token.category === 'particle' || token.category === 'auxiliary' ? '' : ` (${token.posLabel})`
    }`;
    correctionLabel = `Sensei reads this as ${word}${posLabel ? ` (${posLabel})` : ''}, not ${original}.`;
  }

  return {
    token,
    category,
    posLabel,
    word,
    reading,
    romaji,
    surfaceWord,
    surfaceReading,
    surfaceRomaji,
    isFunction,
    isInflected,
    grammar,
    jishoTerm,
    corrected,
    correctionLabel,
  };
}
