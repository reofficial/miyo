import type { SentenceTokenNote, Token, TokenizedText } from '@shared/types';

const JAPANESE_RE = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff々〆ヵヶ]/;

export function normalizeTerm(term: string): string {
  return term.replace(/\s+/g, ' ').trim();
}

/**
 * Choose the dictionary lookup term for a token. When Sensei has corrected the
 * lemma (for slang or mis-segmented words), that correction wins.
 */
export function jishoTermForToken(token: Token, note?: SentenceTokenNote): string | null {
  if (note?.lemma) {
    const corrected = normalizeTerm(note.lemma);
    if (corrected) return corrected;
  }
  if (token.category === 'auxiliary') return null;
  const raw = token.category === 'particle' ? token.surface : token.base && token.base !== '*' ? token.base : token.surface;
  const term = normalizeTerm(raw || '');
  if (!term || !JAPANESE_RE.test(term)) return null;
  return term;
}

export function collectPrefetchTerms(tokenized: TokenizedText, limit = 28): string[] {
  const content: string[] = [];
  const functionWords: string[] = [];
  const seen = new Set<string>();
  const add = (list: string[], term: string | null) => {
    if (!term || seen.has(term)) return;
    seen.add(term);
    list.push(term);
  };
  for (const sentence of tokenized.sentences) {
    for (const token of sentence.tokens) {
      if (!token.interactive) continue;
      const term = jishoTermForToken(token);
      if (!term) continue;
      if (token.category === 'particle') add(functionWords, term);
      else add(content, term);
    }
  }
  return [...content, ...functionWords].slice(0, limit);
}
