import type { KanjiDetail } from '@shared/types';

const pending = new Map<string, Promise<KanjiDetail | null>>();
const resolved = new Map<string, KanjiDetail>();

/** Load a kanji's offline details, once per session. Missing kanji are retryable. */
export function loadKanji(character: string): Promise<KanjiDetail | null> {
  const cached = resolved.get(character);
  if (cached) return Promise.resolve(cached);
  const existing = pending.get(character);
  if (existing) return existing;
  const request = window.miyo
    .getKanji(character)
    .catch(() => null)
    .then((detail) => {
      pending.delete(character);
      if (detail && (detail.info || detail.strokes)) {
        resolved.set(character, detail);
        return detail;
      }
      return null;
    });
  pending.set(character, request);
  return request;
}
