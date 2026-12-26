import { useSyncExternalStore } from 'react';
import type { JishoResult } from '@shared/types';
import { normalizeTerm } from './terms';

export type JishoEntry =
  | { status: 'loading' }
  | { status: 'ok'; result: JishoResult }
  | { status: 'error'; error: string };

const cache = new Map<string, JishoEntry>();
const listeners = new Set<() => void>();
let version = 0;

function emit(): void {
  version += 1;
  for (const listener of listeners) listener();
}

export function subscribeJisho(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getJishoVersion(): number {
  return version;
}

export function useJishoVersion(): number {
  return useSyncExternalStore(subscribeJisho, getJishoVersion, getJishoVersion);
}

export function getJishoEntry(term: string): JishoEntry | undefined {
  return cache.get(normalizeTerm(term));
}

export function peekJishoResult(term: string): JishoResult | undefined {
  const entry = cache.get(normalizeTerm(term));
  return entry?.status === 'ok' ? entry.result : undefined;
}

/** Called when a background prefetch completes in the main process. */
export function primeJisho(term: string, result: JishoResult | null): void {
  if (!result) return;
  const key = normalizeTerm(term);
  if (!key) return;
  cache.set(key, { status: 'ok', result });
  emit();
}

export function requestJisho(term: string): void {
  const key = normalizeTerm(term);
  if (!key) return;
  const existing = cache.get(key);
  if (existing && (existing.status === 'loading' || existing.status === 'ok')) return;
  cache.set(key, { status: 'loading' });
  emit();
  window.miyo
    .lookupJisho(key)
    .then((response) => {
      if (response.ok && response.result) {
        cache.set(key, { status: 'ok', result: response.result });
      } else {
        cache.set(key, { status: 'error', error: response.error || 'Jisho could not be reached.' });
      }
      emit();
    })
    .catch(() => {
      cache.set(key, { status: 'error', error: 'Jisho could not be reached. Check your connection.' });
      emit();
    });
}

export function retryJisho(term: string): void {
  const key = normalizeTerm(term);
  if (!key) return;
  cache.delete(key);
  requestJisho(key);
}
