import { useSyncExternalStore } from 'react';

export type SpeechStatus = 'idle' | 'loading' | 'playing';

export interface SpeechSnapshot {
  key: string | null;
  status: SpeechStatus;
}

export interface SpeakOutcome {
  ok: boolean;
  error?: string;
  code?: 'NO_VOICE' | 'NOT_INSTALLED' | 'ENGINE' | 'TEXT' | 'BUSY';
}

interface CachedAudio {
  audioBase64: string;
  mime: string;
  durationMs?: number;
}

const listeners = new Set<() => void>();
let snapshot: SpeechSnapshot = { key: null, status: 'idle' };
let activeAudio: HTMLAudioElement | null = null;
let requestSeq = 0;
const audioCache = new Map<string, CachedAudio>();
const MAX_CACHE = 24;

function emit(next: SpeechSnapshot): void {
  snapshot = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot(): SpeechSnapshot {
  return snapshot;
}

export function useSpeechSnapshot(): SpeechSnapshot {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

export function stopSpeech(): void {
  requestSeq += 1;
  if (activeAudio) {
    activeAudio.onended = null;
    activeAudio.onerror = null;
    activeAudio.pause();
    activeAudio = null;
  }
  if (snapshot.status !== 'idle') emit({ key: null, status: 'idle' });
}

export function clearSpeechCache(): void {
  audioCache.clear();
}

/**
 * Synthesize (or reuse) Japanese text and play it. `buttonKey` identifies the
 * button that requested playback so only that button shows a spinner/playing
 * state; `cacheSalt` should include the active voice model, speaker and speed.
 */
export async function speakText(
  buttonKey: string,
  text: string,
  cacheSalt: string,
): Promise<SpeakOutcome> {
  const clean = text.trim();
  if (!clean) return { ok: false, error: 'Nothing to read aloud.', code: 'TEXT' };

  const requestId = ++requestSeq;
  if (activeAudio) {
    activeAudio.onended = null;
    activeAudio.onerror = null;
    activeAudio.pause();
    activeAudio = null;
  }

  const audioKey = `${cacheSalt}|${clean}`;
  const cached = audioCache.get(audioKey);
  if (cached) {
    audioCache.delete(audioKey);
    audioCache.set(audioKey, cached);
  }

  emit({ key: buttonKey, status: cached ? 'playing' : 'loading' });

  let entry = cached;
  if (!entry) {
    let result;
    try {
      result = await window.miyo.speak({ text: clean });
    } catch (error) {
      if (requestId === requestSeq) emit({ key: null, status: 'idle' });
      return {
        ok: false,
        error: error instanceof Error ? error.message : 'Could not generate speech.',
        code: 'ENGINE',
      };
    }
    if (requestId !== requestSeq) return { ok: false, code: 'BUSY' };
    if (!result.ok || !result.audioBase64) {
      emit({ key: null, status: 'idle' });
      return {
        ok: false,
        error: result.error || 'Could not generate speech.',
        code: result.code,
      };
    }
    entry = {
      audioBase64: result.audioBase64,
      mime: result.mime || 'audio/wav',
      durationMs: result.durationMs,
    };
    audioCache.set(audioKey, entry);
    while (audioCache.size > MAX_CACHE) {
      const oldest = audioCache.keys().next().value;
      if (oldest === undefined) break;
      audioCache.delete(oldest);
    }
    emit({ key: buttonKey, status: 'playing' });
  }

  const dataUrl = `data:${entry.mime};base64,${entry.audioBase64}`;
  const audio = new Audio(dataUrl);
  activeAudio = audio;
  audio.onended = () => {
    if (activeAudio === audio) {
      activeAudio = null;
      if (requestId === requestSeq) emit({ key: null, status: 'idle' });
    }
  };
  audio.onerror = () => {
    if (activeAudio === audio) {
      activeAudio = null;
      if (requestId === requestSeq) emit({ key: null, status: 'idle' });
    }
  };
  try {
    await audio.play();
  } catch {
    if (activeAudio === audio) {
      activeAudio = null;
      if (requestId === requestSeq) emit({ key: null, status: 'idle' });
    }
    return { ok: false, error: 'Audio could not be played.', code: 'ENGINE' };
  }
  return { ok: true };
}
