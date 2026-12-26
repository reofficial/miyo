import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  CaptureInfo,
  PassageOverview,
  PublicSettings,
  SentenceDetail,
  TokenizedText,
} from '@shared/types';
import { collectPrefetchTerms } from '../lib/terms';

export interface Session {
  id: string;
  text: string;
  tokenized: TokenizedText;
  source: 'screen' | 'manual';
  captureInfo?: CaptureInfo;
  createdAt: number;
}

export type OverviewState = 'idle' | 'loading' | 'done' | 'error' | 'offline';

export interface LastSessionData {
  v: 1;
  text: string;
  source: 'screen' | 'manual';
  captureInfo?: CaptureInfo;
  overview?: PassageOverview;
  details?: Record<number, SentenceDetail>;
  selectedSentence?: number | null;
  savedAt: number;
}

export interface LoadResult {
  ok: boolean;
  session?: Session;
  error?: string;
  cancelled?: boolean;
}

const LAST_KEY = 'miyo.lastSession.v1';
const LEGACY_LAST_KEY = 'yomu.lastSession.v1';

function stripCaptureImage(info: CaptureInfo | undefined): CaptureInfo | undefined {
  if (!info) return undefined;
  const { imageDataUrl: _imageDataUrl, ...rest } = info;
  return rest;
}

function sanitizeSavedDetails(raw: unknown, sentenceCount: number): Record<number, SentenceDetail> {
  const out: Record<number, SentenceDetail> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    const index = Number(key);
    if (!Number.isInteger(index) || index < 0 || index >= sentenceCount) continue;
    if (!value || typeof value !== 'object') continue;
    const detail = value as SentenceDetail;
    if (typeof detail.translation !== 'string' || !Array.isArray(detail.tokens)) continue;
    out[index] = {
      sentenceIndex: index,
      translation: detail.translation,
      literal: typeof detail.literal === 'string' ? detail.literal : undefined,
      tone: typeof detail.tone === 'string' ? detail.tone : undefined,
      notes: Array.isArray(detail.notes) ? detail.notes.filter((n) => typeof n === 'string') : [],
      tokens: detail.tokens.filter(
        (t) => t && typeof t === 'object' && Number.isInteger(t.i) && typeof t.gloss === 'string',
      ),
    };
  }
  return out;
}

function readLastSession(): LastSessionData | null {
  try {
    let raw = localStorage.getItem(LAST_KEY);
    if (!raw) {
      raw = localStorage.getItem(LEGACY_LAST_KEY);
      if (raw) {
        try {
          localStorage.setItem(LAST_KEY, raw);
        } catch {
          /* storage is best effort */
        }
      }
    }
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LastSessionData>;
    if (!parsed || parsed.v !== 1 || typeof parsed.text !== 'string' || !parsed.text.trim()) return null;
    const source = parsed.source === 'screen' ? 'screen' : 'manual';
    return {
      v: 1,
      text: parsed.text.slice(0, 60000),
      source,
      captureInfo: parsed.captureInfo ? stripCaptureImage(parsed.captureInfo) : undefined,
      overview: parsed.overview && typeof parsed.overview === 'object' ? parsed.overview : undefined,
      details: parsed.details && typeof parsed.details === 'object' ? parsed.details : {},
      selectedSentence:
        typeof parsed.selectedSentence === 'number' && parsed.selectedSentence >= 0
          ? parsed.selectedSentence
          : null,
      savedAt: typeof parsed.savedAt === 'number' ? parsed.savedAt : Date.now(),
    };
  } catch {
    return null;
  }
}

export function useReadingSession(settings: PublicSettings | null) {
  const [session, setSession] = useState<Session | null>(null);
  const [overview, setOverview] = useState<PassageOverview | null>(null);
  const [overviewState, setOverviewState] = useState<OverviewState>('idle');
  const [overviewError, setOverviewError] = useState('');
  const [details, setDetails] = useState<Record<number, SentenceDetail>>({});
  const [detailLoading, setDetailLoading] = useState<Record<number, boolean>>({});
  const [detailErrors, setDetailErrors] = useState<Record<number, string>>({});
  const [selectedSentence, setSelectedSentence] = useState<number | null>(null);
  const [lastSession, setLastSession] = useState<LastSessionData | null>(() => readLastSession());

  const sessionRef = useRef<Session | null>(null);
  const overviewRef = useRef<PassageOverview | null>(null);
  const overviewStateRef = useRef<OverviewState>('idle');
  const detailsRef = useRef<Record<number, SentenceDetail>>({});
  const detailLoadingRef = useRef<Record<number, boolean>>({});
  const selectedRef = useRef<number | null>(null);
  const settingsRef = useRef<PublicSettings | null>(settings);
  const lastSessionRef = useRef<LastSessionData | null>(lastSession);
  const activeIdRef = useRef<string | null>(null);
  const loadCounterRef = useRef(0);
  const idCounterRef = useRef(0);
  const configuredRef = useRef(!!settings?.deepseekConfigured);

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  useEffect(() => {
    overviewStateRef.current = overviewState;
  }, [overviewState]);

  const fetchOverview = useCallback(async (sess: Session) => {
    if (!settingsRef.current?.deepseekConfigured) {
      overviewStateRef.current = 'offline';
      setOverviewState('offline');
      return;
    }
    overviewStateRef.current = 'loading';
    setOverviewState('loading');
    setOverviewError('');
    try {
      const response = await window.miyo.deepseekOverview({
        text: sess.tokenized.text,
        sentences: sess.tokenized.sentences.map((s) => s.text),
      });
      if (activeIdRef.current !== sess.id) return;
      if (response.ok && response.data) {
        overviewRef.current = response.data;
        setOverview(response.data);
        overviewStateRef.current = 'done';
        setOverviewState('done');
      } else {
        overviewStateRef.current = 'error';
        setOverviewState('error');
        setOverviewError(response.error || 'Sensei could not analyse this passage.');
      }
    } catch {
      if (activeIdRef.current !== sess.id) return;
      overviewStateRef.current = 'error';
      setOverviewState('error');
      setOverviewError('Sensei could not be reached. Check your connection and try again.');
    }
  }, []);

  const fetchDetail = useCallback(async (sess: Session, index: number) => {
    if (!settingsRef.current?.deepseekConfigured) return;
    if (index < 0 || index >= sess.tokenized.sentences.length) return;
    if (detailLoadingRef.current[index] || detailsRef.current[index]) return;
    const sentence = sess.tokenized.sentences[index];
    if (!sentence) return;
    const prev = sess.tokenized.sentences[index - 1]?.text || '';
    const next = sess.tokenized.sentences[index + 1]?.text || '';
    detailLoadingRef.current = { ...detailLoadingRef.current, [index]: true };
    setDetailLoading({ ...detailLoadingRef.current });
    setDetailErrors((current) => {
      if (!(index in current)) return current;
      const copy = { ...current };
      delete copy[index];
      return copy;
    });
    try {
      const response = await window.miyo.deepseekSentence({
        passage: sess.tokenized.text,
        sentenceIndex: index,
        sentence: sentence.text,
        contextBefore: prev,
        contextAfter: next,
        tokens: sentence.tokens
          .filter((t) => t.interactive)
          .map((t) => ({
            i: t.i,
            surface: t.surface,
            base: t.base,
            reading: t.reading,
            pos: t.posLabel,
            posLabel: t.posLabel,
          })),
      });
      if (activeIdRef.current !== sess.id) return;
      if (response.ok && response.data) {
        detailsRef.current = { ...detailsRef.current, [index]: response.data };
        setDetails(detailsRef.current);
      } else {
        setDetailErrors((current) => ({
          ...current,
          [index]: response.error || 'Sensei could not break down this sentence.',
        }));
      }
    } catch {
      if (activeIdRef.current !== sess.id) return;
      setDetailErrors((current) => ({
        ...current,
        [index]: 'Sensei could not be reached. Check your connection and try again.',
      }));
    } finally {
      if (activeIdRef.current === sess.id) {
        const nextLoading = { ...detailLoadingRef.current };
        delete nextLoading[index];
        detailLoadingRef.current = nextLoading;
        setDetailLoading({ ...nextLoading });
      }
    }
  }, []);

  const loadText = useCallback(
    async (
      rawText: string,
      meta: { source: 'screen' | 'manual'; captureInfo?: CaptureInfo },
      saved?: LastSessionData | null,
    ): Promise<LoadResult> => {
      const text = rawText.trim();
      if (!text) return { ok: false, error: 'There is no text to read yet.' };
      const loadId = ++loadCounterRef.current;
      let tokenized: TokenizedText;
      try {
        tokenized = await window.miyo.tokenize(text.slice(0, 60000));
      } catch {
        return { ok: false, error: 'Miyo could not prepare that text. Please try again.' };
      }
      if (loadCounterRef.current !== loadId) return { ok: false, cancelled: true };
      if (!tokenized.sentences.length || tokenized.tokenCount === 0) {
        return { ok: false, error: 'That text does not contain any readable words.' };
      }

      const id = `reading-${Date.now().toString(36)}-${++idCounterRef.current}`;
      activeIdRef.current = id;
      const sess: Session = {
        id,
        text: tokenized.text,
        tokenized,
        source: meta.source,
        captureInfo: meta.captureInfo,
        createdAt: Date.now(),
      };

      const savedOverview = saved?.overview && typeof saved.overview === 'object' ? saved.overview : null;
      const savedDetails = sanitizeSavedDetails(saved?.details, tokenized.sentences.length);
      const savedSelected =
        typeof saved?.selectedSentence === 'number' &&
        saved.selectedSentence >= 0 &&
        saved.selectedSentence < tokenized.sentences.length
          ? saved.selectedSentence
          : null;
      const configured = !!settingsRef.current?.deepseekConfigured;

      sessionRef.current = sess;
      setSession(sess);
      overviewRef.current = savedOverview;
      setOverview(savedOverview);
      overviewStateRef.current = savedOverview ? 'done' : configured ? 'loading' : 'offline';
      setOverviewState(savedOverview ? 'done' : configured ? 'loading' : 'offline');
      setOverviewError('');
      detailsRef.current = savedDetails;
      setDetails(savedDetails);
      detailLoadingRef.current = {};
      setDetailLoading({});
      setDetailErrors({});
      selectedRef.current = savedSelected;
      setSelectedSentence(savedSelected);

      const prefetch = collectPrefetchTerms(tokenized);
      if (prefetch.length) window.miyo.prefetchJisho(prefetch);

      if (!savedOverview && configured) void fetchOverview(sess);
      if (savedSelected !== null && configured && !savedDetails[savedSelected]) {
        void fetchDetail(sess, savedSelected);
      }
      return { ok: true, session: sess };
    },
    [fetchDetail, fetchOverview],
  );

  const resumeLast = useCallback(async (): Promise<LoadResult> => {
    const saved = lastSessionRef.current;
    if (!saved) return { ok: false, error: 'There is no previous reading to resume.' };
    return loadText(saved.text, { source: saved.source, captureInfo: saved.captureInfo }, saved);
  }, [loadText]);

  const refreshOverview = useCallback(async () => {
    const sess = sessionRef.current;
    if (!sess) return;
    await fetchOverview(sess);
  }, [fetchOverview]);

  const selectSentence = useCallback(
    (index: number) => {
      const sess = sessionRef.current;
      if (!sess || index < 0 || index >= sess.tokenized.sentences.length) return;
      selectedRef.current = index;
      setSelectedSentence(index);
      if (settingsRef.current?.deepseekConfigured) {
        void fetchDetail(sess, index);
      }
    },
    [fetchDetail],
  );

  const clearSelection = useCallback(() => {
    selectedRef.current = null;
    setSelectedSentence(null);
  }, []);

  const retryDetail = useCallback(
    (index: number) => {
      const sess = sessionRef.current;
      if (!sess) return;
      if (!settingsRef.current?.deepseekConfigured) return;
      void fetchDetail(sess, index);
    },
    [fetchDetail],
  );

  // When the user adds (or removes) a DeepSeek key, pick up work that was
  // waiting for Sensei.
  useEffect(() => {
    const configured = !!settings?.deepseekConfigured;
    const wasConfigured = configuredRef.current;
    configuredRef.current = configured;
    if (configured === wasConfigured) return;
    const sess = sessionRef.current;
    if (!sess) return;
    if (configured) {
      if (!overviewRef.current && overviewStateRef.current !== 'loading') {
        void fetchOverview(sess);
      }
      const selected = selectedRef.current;
      if (selected !== null && !detailsRef.current[selected]) {
        void fetchDetail(sess, selected);
      }
    } else if (!overviewRef.current) {
      overviewStateRef.current = 'offline';
      setOverviewState('offline');
    }
  }, [settings?.deepseekConfigured, fetchOverview, fetchDetail]);

  // Persist the latest reading (without the screenshot) so it can be resumed.
  useEffect(() => {
    if (!session) return;
    const timer = window.setTimeout(() => {
      const data: LastSessionData = {
        v: 1,
        text: session.tokenized.text,
        source: session.source,
        captureInfo: stripCaptureImage(session.captureInfo),
        overview: overview ?? undefined,
        details,
        selectedSentence,
        savedAt: Date.now(),
      };
      try {
        localStorage.setItem(LAST_KEY, JSON.stringify(data));
        lastSessionRef.current = data;
        setLastSession(data);
      } catch {
        /* if storage is full, keep going without persistence */
      }
    }, 550);
    return () => window.clearTimeout(timer);
  }, [session, overview, details, selectedSentence]);

  return {
    session,
    overview,
    overviewState,
    overviewError,
    details,
    detailLoading,
    detailErrors,
    selectedSentence,
    lastSession,
    loadText,
    resumeLast,
    refreshOverview,
    selectSentence,
    clearSelection,
    retryDetail,
  };
}
