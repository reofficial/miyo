import { app } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import kuromoji from 'kuromoji';
import { toRomaji } from 'wanakana';
import type { Paragraph, PosCategory, Sentence, Token, TokenizedText } from '../shared/types';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type KuroToken = any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type KuroTokenizer = any;

let tokenizerPromise: Promise<KuroTokenizer> | null = null;

function dictionaryPath(): string {
  const candidates = app.isPackaged
    ? [path.join(process.resourcesPath, 'dict')]
    : [
        path.join(app.getAppPath(), 'node_modules', 'kuromoji', 'dict'),
        path.join(process.cwd(), 'node_modules', 'kuromoji', 'dict'),
      ];
  for (const candidate of candidates) {
    if (fs.existsSync(path.join(candidate, 'base.dat.gz'))) return candidate;
  }
  throw new Error('Kuromoji dictionary files are missing. Try reinstalling Yomu.');
}

export function initTokenizer(): Promise<KuroTokenizer> {
  if (!tokenizerPromise) {
    tokenizerPromise = new Promise((resolve, reject) => {
      try {
        kuromoji.builder({ dicPath: dictionaryPath() }).build((err: Error | null, tokenizer: KuroTokenizer) => {
          if (err) reject(err);
          else resolve(tokenizer);
        });
      } catch (err) {
        reject(err);
      }
    });
    tokenizerPromise.catch(() => {
      tokenizerPromise = null;
    });
  }
  return tokenizerPromise;
}

/* ----------------------------- Sentence splitter ---------------------------- */

const TERMINATORS = new Set(['。', '！', '？', '!', '?', '…', '．']);
const QUOTE_PAIRS: Record<string, string> = {
  '「': '」',
  '『': '』',
  '（': '）',
  '(': ')',
  '【': '】',
  '《': '》',
  '〈': '〉',
  '〔': '〕',
};
const QUOTE_CLOSERS = new Set(Object.values(QUOTE_PAIRS));

function isOpeningQuote(ch: string): boolean {
  return Object.prototype.hasOwnProperty.call(QUOTE_PAIRS, ch);
}

function isAsciiWordChar(ch: string | undefined): boolean {
  return !!ch && /[A-Za-z0-9]/.test(ch);
}

/**
 * Splits a paragraph into sentences while keeping quoted speech intact:
 * 「元気？」と彼は言った。 stays one sentence, while 「行く。」「行く。」 splits
 * between the two quoted utterances.
 */
export function splitSentences(paragraph: string): string[] {
  const s = paragraph.replace(/\r/g, '').trim();
  if (!s) return [];
  const out: string[] = [];
  const quoteStack: Array<{ closer: string; atSentenceStart: boolean }> = [];
  let start = 0;
  let i = 0;

  const pushPiece = (end: number) => {
    const piece = s.slice(start, end).trim();
    if (piece) out.push(piece);
  };

  while (i < s.length) {
    const ch = s[i];

    if (isOpeningQuote(ch)) {
      quoteStack.push({
        closer: QUOTE_PAIRS[ch],
        atSentenceStart: s.slice(start, i).trim().length === 0,
      });
      i++;
      continue;
    }

    if (QUOTE_CLOSERS.has(ch)) {
      let closedQuote: { closer: string; atSentenceStart: boolean } | null = null;
      if (quoteStack.length && quoteStack[quoteStack.length - 1].closer === ch) {
        closedQuote = quoteStack.pop() || null;
      }
      i++;
      if (quoteStack.length === 0 && closedQuote?.atSentenceStart) {
        // Standalone adjacent quoted sentences: 「行く。」「行く。」
        // (Not when the quote is part of a larger frame like 彼女は「行く。」「行く。」と言った。)
        let next = i;
        while (next < s.length && /\s/.test(s[next])) next++;
        if (next < s.length && isOpeningQuote(s[next])) {
          pushPiece(i);
          start = next;
          i = next;
        }
      }
      continue;
    }

    const isTerminator = TERMINATORS.has(ch) || ch === '.';
    if (isTerminator) {
      let skipDot = false;
      if (ch === '.') {
        const prev = s[i - 1];
        const next = s[i + 1];
        if (prev === '.' || next === '.') skipDot = true;
        if (/\d/.test(prev || '') && /\d/.test(next || '')) skipDot = true;
        if (isAsciiWordChar(prev) && isAsciiWordChar(next)) skipDot = true; // URLs, file names
        if (isAsciiWordChar(prev) && next && !/\s/.test(next) && !isOpeningQuote(next) && !QUOTE_CLOSERS.has(next)) {
          skipDot = true; // e.g. "e.g." style abbreviations
        }
      }
      if (skipDot || quoteStack.length > 0) {
        i++;
        continue;
      }
      let j = i + 1;
      while (j < s.length) {
        const c = s[j];
        if (TERMINATORS.has(c) || c === '.' || QUOTE_CLOSERS.has(c)) {
          j++;
          continue;
        }
        break;
      }
      pushPiece(j);
      let k = j;
      while (k < s.length && /\s/.test(s[k])) k++;
      start = k;
      i = k;
      continue;
    }

    i++;
  }

  if (start < s.length) pushPiece(s.length);
  return out;
}

/* --------------------------------- Helpers -------------------------------- */

export function katakanaToHiragana(input: string): string {
  let out = '';
  for (const ch of input) {
    const code = ch.charCodeAt(0);
    if (code >= 0x30a1 && code <= 0x30f6) {
      out += String.fromCharCode(code - 0x60);
    } else {
      out += ch;
    }
  }
  return out;
}

function isRealReading(value: unknown, _surface: string): value is string {
  return typeof value === 'string' && value.trim() !== '' && value !== '*';
}

function kanaToRomaji(kana: string): string {
  if (!kana) return '';
  try {
    return toRomaji(kana);
  } catch {
    return '';
  }
}

const PUNCTUATION_ONLY = /^[\s\u3000。、，．.,!?！？：:；;…・「」『』（）()\[\]{}〈〉《》【】〜~\-—–"'“”‘’]+$/;

function categoryFor(token: KuroToken): PosCategory {
  const pos: string = token.pos || '';
  const d1: string = token.pos_detail_1 || '';
  const surface: string = token.surface_form || '';
  // Kuromoji sometimes labels standalone ASCII punctuation (for example the
  // "." in "3.14") as a noun. Treat punctuation-only tokens as symbols so they
  // are not hoverable word cards.
  if (PUNCTUATION_ONLY.test(surface)) {
    return /^[\s\u3000]+$/.test(surface) ? 'whitespace' : 'symbol';
  }
  if (pos === '記号') {
    if (d1 === '空白' || token.surface_form === ' ' || token.surface_form === '　') return 'whitespace';
    return 'symbol';
  }
  switch (pos) {
    case '名詞':
      if (d1 === '形容動詞語幹') return 'adjective';
      return 'noun';
    case '動詞':
      return 'verb';
    case '形容詞':
    case '形容動詞':
      return 'adjective';
    case '副詞':
      return 'adverb';
    case '助詞':
      return 'particle';
    case '助動詞':
      return 'auxiliary';
    case '連体詞':
      return 'determiner';
    case '接続詞':
      return 'conjunction';
    case '感動詞':
    case 'フィラー':
      return 'interjection';
    case '接頭辞':
      return 'prefix';
    case '接尾辞':
      return 'suffix';
    default:
      return 'other';
  }
}

const PARTICLE_LABELS: Record<string, string> = {
  係助詞: 'Binding particle',
  格助詞: 'Case particle',
  接続助詞: 'Conjunctive particle',
  終助詞: 'Sentence-ending particle',
  副助詞: 'Adverbial particle',
  並立助詞: 'Parallel particle',
  連体化: 'Attributive particle',
  間投助詞: 'Interjectional particle',
  準体助詞: 'Nominalizing particle',
  副助詞・係助詞: 'Binding particle',
};

function posLabelFor(token: KuroToken, category: PosCategory): string {
  const pos: string = token.pos || '';
  const d1: string = token.pos_detail_1 || '';
  const ctype: string = token.conjugated_type || '';
  switch (category) {
    case 'noun': {
      if (d1 === '固有名詞') return 'Proper noun';
      if (d1 === '代名詞') return 'Pronoun';
      if (d1 === '数詞') return 'Number';
      if (d1 === 'サ変接続') return 'Noun (suru verb)';
      if (d1 === '接尾') return 'Suffix noun';
      return 'Noun';
    }
    case 'verb': {
      if (ctype.includes('五段')) return 'Godan verb';
      if (ctype.includes('一段')) return 'Ichidan verb';
      if (ctype.includes('サ変')) return 'Suru verb';
      if (ctype.includes('カ変')) return 'Kuru verb';
      if (ctype.includes('形容詞')) return 'Adjective verb';
      return 'Verb';
    }
    case 'adjective':
      return pos === '形容詞' ? 'I-adjective' : 'Na-adjective';
    case 'adverb':
      return 'Adverb';
    case 'particle':
      return PARTICLE_LABELS[d1] || 'Particle';
    case 'auxiliary':
      return 'Auxiliary';
    case 'conjunction':
      return 'Conjunction';
    case 'interjection':
      return 'Interjection';
    case 'determiner':
      return 'Determiner';
    case 'prefix':
      return 'Prefix';
    case 'suffix':
      return 'Suffix';
    case 'symbol': {
      const map: Record<string, string> = {
        句点: 'Period',
        読点: 'Comma',
        括弧開: 'Opening bracket',
        括弧閉: 'Closing bracket',
        一般: 'Punctuation',
      };
      return map[d1] || 'Symbol';
    }
    case 'whitespace':
      return 'Space';
    default:
      return pos || 'Word';
  }
}

const PARTICLE_PRONUNCIATIONS: Record<string, string> = {
  は: 'わ',
  へ: 'え',
  を: 'お',
};

function convertReading(value: unknown, surface: string): string {
  if (!isRealReading(value, surface)) return '';
  return katakanaToHiragana(value as string);
}

/* ------------------------------- Tokenization ------------------------------ */

let baseReadingCache = new Map<string, string>();

function baseReadingFor(tokenizer: KuroTokenizer, base: string, surface: string): string {
  if (!base || base === surface) {
    const cached = baseReadingCache.get(base || surface);
    return cached || '';
  }
  const cached = baseReadingCache.get(base);
  if (cached !== undefined) return cached;
  let reading = '';
  try {
    const parts: KuroToken[] = tokenizer.tokenize(base) || [];
    const pieces: string[] = [];
    for (const part of parts) {
      const surfacePart = part.surface_form || '';
      if (part.pos === '記号') continue;
      if (isRealReading(part.reading, surfacePart)) {
        pieces.push(katakanaToHiragana(part.reading as string));
      } else if (JA_READING_FALLBACK.test(surfacePart)) {
        pieces.push(surfacePart);
      }
    }
    reading = pieces.join('');
  } catch {
    reading = '';
  }
  if (baseReadingCache.size > 5000) baseReadingCache = new Map();
  baseReadingCache.set(base, reading);
  return reading;
}

const JA_READING_FALLBACK = /^[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff々〆ヵヶー]+$/;

export function tokenizeSentences(tokenizer: KuroTokenizer, rawText: string): TokenizedText {
  const normalized = rawText.replace(/\r\n?/g, '\n').replace(/\u0000/g, '').trim();
  if (!normalized) {
    return {
      text: '',
      paragraphs: [],
      sentences: [],
      sentenceCount: 0,
      tokenCount: 0,
      charCount: 0,
    };
  }

  const rawParagraphs = normalized
    .split(/\n+/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0);

  const paragraphs: Paragraph[] = [];
  const sentences: Sentence[] = [];
  let wordCount = 0;

  rawParagraphs.forEach((paragraphText, paragraphIndex) => {
    const sentenceTexts = splitSentences(paragraphText);
    const sentenceIndexes: number[] = [];
    for (const sentenceText of sentenceTexts) {
      const index = sentences.length;
      const kuroTokens: KuroToken[] = tokenizer.tokenize(sentenceText) || [];
      const tokens: Token[] = kuroTokens.map((kt, i) => {
        const surface: string = kt.surface_form ?? '';
        const pos: string = kt.pos ?? '';
        const posDetail1: string = kt.pos_detail_1 ?? '';
        const baseRaw: string = kt.basic_form && kt.basic_form !== '*' ? kt.basic_form : surface;
        const base = baseRaw || surface;
        const category = categoryFor(kt);
        const interactive = category !== 'symbol' && category !== 'whitespace';
        let reading = convertReading(kt.reading, surface);
        let pronunciation = convertReading(kt.pronunciation, surface);
        if (category === 'particle') {
          const override = PARTICLE_PRONUNCIATIONS[surface];
          if (override) {
            pronunciation = override;
            if (!reading) reading = override;
          }
        }
        if (!reading && interactive && JA_READING_FALLBACK.test(surface)) reading = surface;
        if (!pronunciation) pronunciation = reading;
        const baseReading = interactive
          ? baseReadingFor(tokenizer, base, surface)
          : '';
        const effectiveBaseReading = baseReading || (base === surface ? reading : '');
        // Use the orthographic reading for romaji ("きょう" → kyou) rather than
        // kuromoji's pronunciation, which uses ー for long vowels ("きょー" → kyo-).
        // Particles keep their spoken pronunciation (は → wa, へ → e, を → o).
        const audioKana =
          category === 'particle' && PARTICLE_PRONUNCIATIONS[surface]
            ? pronunciation || reading
            : reading || pronunciation;
        const romaji = interactive ? kanaToRomaji(audioKana) : '';
        const baseKana = effectiveBaseReading || reading;
        const baseRomaji = interactive ? kanaToRomaji(category === 'particle' ? audioKana : baseKana) : '';
        return {
          i,
          surface,
          base,
          reading,
          baseReading: effectiveBaseReading,
          pronunciation,
          pos,
          posDetail1,
          posDetail2: kt.pos_detail_2 ?? '',
          posDetail3: kt.pos_detail_3 ?? '',
          conjugatedType: kt.conjugated_type ?? '',
          conjugatedForm: kt.conjugated_form ?? '',
          category,
          posLabel: posLabelFor(kt, category),
          wordType: kt.word_type ?? '',
          interactive,
          romaji,
          baseRomaji,
        };
      });
      if (tokens.length) {
        wordCount += tokens.filter((t) => t.interactive).length;
        const sentence: Sentence = {
          id: `s${index}`,
          index,
          paragraphIndex,
          text: sentenceText,
          tokens,
        };
        sentences.push(sentence);
        sentenceIndexes.push(index);
      }
    }
    if (sentenceIndexes.length) {
      paragraphs.push({ index: paragraphIndex, sentenceIndexes });
    }
  });

  return {
    text: normalized,
    paragraphs,
    sentences,
    sentenceCount: sentences.length,
    tokenCount: wordCount,
    charCount: normalized.replace(/\s/g, '').length,
  };
}

export async function tokenizeText(rawText: string): Promise<TokenizedText> {
  const tokenizer = await initTokenizer();
  return tokenizeSentences(tokenizer, rawText);
}

export async function lookupReadingForWord(word: string): Promise<string> {
  const tokenizer = await initTokenizer();
  return baseReadingFor(tokenizer, word, word);
}
