/** Helpers for finding kanji in words and sentences. */

const KANJI_CHAR = /^[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u{20000}-\u{2a6df}]$/u;

export function isKanji(char: string): boolean {
  return KANJI_CHAR.test(char);
}

/** Unique kanji characters in appearance order. */
export function extractKanji(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const char of Array.from(text || '')) {
    if (!isKanji(char) || seen.has(char)) continue;
    seen.add(char);
    out.push(char);
  }
  return out;
}
