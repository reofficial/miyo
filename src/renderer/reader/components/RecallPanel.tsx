import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Lightbulb,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import type {
  AiErrorCode,
  KanjiDetail,
  RecallRequest,
  WordRecall,
} from '@shared/types';
import { extractKanji, isKanji } from '@shared/kanji-text';
import { loadKanji } from '../lib/kanjiCache';
import { cleanError } from '../lib/errors';

interface RecallPanelProps {
  word: string;
  surface?: string;
  reading: string;
  romaji?: string;
  posLabel?: string;
  meanings: string[];
  sentence: string;
  contextTranslation?: string;
  /** True while the hover card's dictionary / context data is still arriving. */
  contextLoading?: boolean;
  senseiConfigured: boolean;
  onOpenSettings: () => void;
  onPin: () => void;
  onOpenKanji: (character: string) => void;
}

type Phase = 'idle' | 'loading' | 'done' | 'error';

const recallCache = new Map<string, WordRecall>();

function cacheKey(word: string, reading: string): string {
  return `${word.trim()}|${reading.trim()}`;
}

function authIssue(message: string): boolean {
  return /api key|rejected|credit|balance|unauthori[sz]ed|authentication|not set up|provider/i.test(message);
}

export function RecallPanel({
  word,
  surface,
  reading,
  romaji,
  posLabel,
  meanings,
  sentence,
  contextTranslation,
  contextLoading = false,
  senseiConfigured,
  onOpenSettings,
  onPin,
  onOpenKanji,
}: RecallPanelProps) {
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<Phase>('idle');
  const [result, setResult] = useState<WordRecall | null>(null);
  const [error, setError] = useState<{ message: string; code?: AiErrorCode } | null>(null);
  const [kanji, setKanji] = useState<Record<string, KanjiDetail | null>>({});
  const triggerRef = useRef<HTMLButtonElement>(null);
  const mountedRef = useRef(true);

  const kanjiChars = useMemo(
    () => extractKanji(`${word} ${surface ?? ''}`),
    [word, surface],
  );
  const kanjiKey = kanjiChars.join('');
  const request: RecallRequest = useMemo(
    () => ({
      word,
      surface: surface || word,
      reading,
      romaji,
      posLabel,
      meanings: meanings.filter(Boolean).slice(0, 8),
      context: sentence,
      contextTranslation,
    }),
    [word, surface, reading, romaji, posLabel, meanings, sentence, contextTranslation],
  );

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const loadKanjiDetails = async () => {
    if (kanjiChars.length === 0) {
      setKanji({});
      return;
    }
    const entries = await Promise.all(
      kanjiChars.map(async (char) => [char, await loadKanji(char)] as const),
    );
    // Resolve components too, so only parts with real kanji data become links.
    const partChars = new Set<string>();
    for (const [, detail] of entries) {
      for (const part of detail?.info?.components ?? []) {
        if (isKanji(part) && !kanjiChars.includes(part)) partChars.add(part);
      }
    }
    const partEntries = await Promise.all(
      Array.from(partChars).map(async (part) => [part, await loadKanji(part)] as const),
    );
    if (mountedRef.current) setKanji(Object.fromEntries([...entries, ...partEntries]));
  };

  const fetchRecall = async (force: boolean) => {
    if (!senseiConfigured) return;
    const key = cacheKey(word, reading);
    setPhase('loading');
    setError(null);
    try {
      const response = await window.miyo.aiRecall(request, force);
      if (!mountedRef.current) return;
      if (response.ok && response.data) {
        recallCache.set(key, response.data);
        setResult(response.data);
        setPhase('done');
      } else {
        setError({
          message: response.error || 'Sensei could not make a memory hook this time.',
          code: response.code,
        });
        setPhase('error');
      }
    } catch (err) {
      if (!mountedRef.current) return;
      setError({ message: cleanError(err, 'Sensei could not make a memory hook this time.') });
      setPhase('error');
    }
  };

  const toggle = () => {
    if (open) {
      setOpen(false);
      return;
    }
    setOpen(true);
    onPin();
    void loadKanjiDetails();
    setError(null);
    if (senseiConfigured) {
      const cached = recallCache.get(cacheKey(word, reading));
      if (cached) {
        setResult(cached);
        setPhase('done');
      } else {
        setResult(null);
        setPhase('idle');
      }
    } else {
      setResult(null);
      setPhase('idle');
    }
  };

  // Wait for the card's dictionary/context to settle, so a quick click on
  // "How to recall" still sends meanings and the corrected reading to Sensei.
  useEffect(() => {
    if (!open || !senseiConfigured || phase !== 'idle' || contextLoading) return;
    const cached = recallCache.get(cacheKey(word, reading));
    if (cached) {
      setResult(cached);
      setPhase('done');
      return;
    }
    void fetchRecall(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, senseiConfigured, phase, contextLoading, word, reading]);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => {
      triggerRef.current?.closest('.hc-body')?.scrollTo({ top: 0, behavior: 'smooth' });
    }, 30);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open || kanjiChars.length === 0) return;
    void loadKanjiDetails();
    // The kanji list only changes if the card switches words; this component is keyed per token.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, kanjiKey]);

  const hooks = new Map((result?.kanji ?? []).map((item) => [item.character, item.hook]));
  const loading = phase === 'loading' || (phase === 'idle' && senseiConfigured && contextLoading);
  const showStudyBody = open;

  return (
    <div className={`hc-recall ${open ? 'is-open' : ''}`}>
      <button
        ref={triggerRef}
        type="button"
        className="hc-recall-trigger"
        onClick={toggle}
        aria-expanded={open}
      >
        <span className="hc-recall-icon">
          <Lightbulb size={14} />
        </span>
        <span className="hc-recall-copy">
          <strong>How to recall</strong>
          <em>Memory hook &amp; kanji parts</em>
        </span>
        {open ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
      </button>

      {showStudyBody && (
        <div className="hc-recall-body">
          {senseiConfigured && loading && (
            <div className="recall-loading" role="status">
              <span className="spinner" />
              <span>Sensei is finding a way to remember this…</span>
            </div>
          )}

          {senseiConfigured && phase === 'done' && result && (
            <>
              {result.remember && (
                <div className="recall-anchor">
                  <CheckCircle2 size={13} />
                  <span>{result.remember}</span>
                </div>
              )}
              {result.wordHook && (
                <div className="recall-block">
                  <div className="recall-kicker">
                    <Sparkles size={11} />
                    Memory hook
                  </div>
                  <p>{result.wordHook}</p>
                </div>
              )}
              {result.soundHook && (
                <div className="recall-block">
                  <div className="recall-kicker">Sound &amp; context</div>
                  <p>{result.soundHook}</p>
                </div>
              )}
            </>
          )}

          {senseiConfigured && phase === 'error' && error && (
            <div className="recall-error" role="alert">
              <AlertCircle size={14} />
              <div className="recall-error-copy">
                <p>{error.message}</p>
                <div className="recall-error-actions">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => void fetchRecall(true)}
                  >
                    <RefreshCw size={12} />
                    Try again
                  </button>
                  {authIssue(error.message) && (
                    <button type="button" className="btn btn-ghost btn-sm" onClick={onOpenSettings}>
                      Check Settings
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {kanjiChars.length > 0 && (
            <div className="recall-kanji-list">
              {kanjiChars.map((char) => {
                const info = kanji[char]?.info ?? null;
                const hook = hooks.get(char) ?? '';
                return (
                  <div className="recall-kanji" key={char}>
                    <button
                      type="button"
                      className="recall-kanji-char jp"
                      onClick={() => onOpenKanji(char)}
                      aria-label={`Open kanji details for ${char}`}
                      title={`Open kanji details for ${char}`}
                    >
                      {char}
                    </button>
                    <div className="recall-kanji-main">
                      <div className="recall-kanji-head">
                        <span
                          className="recall-kanji-meanings"
                          title={info?.meanings.join(' · ') || undefined}
                        >
                          {info?.meanings.slice(0, 6).join(' · ') || 'Kanji parts'}
                        </span>
                        <button
                          type="button"
                          className="recall-open-kanji"
                          onClick={() => onOpenKanji(char)}
                        >
                          Stroke order
                          <ArrowRight size={11} />
                        </button>
                      </div>
                      {info && info.components.length > 0 && (
                        <div className="recall-kanji-parts">
                          {info.components.map((part) =>
                            isKanji(part) && kanji[part] ? (
                              <button
                                type="button"
                                className="recall-part-chip jp"
                                key={part}
                                onClick={() => onOpenKanji(part)}
                                title={`Open kanji details for ${part}`}
                              >
                                {part}
                              </button>
                            ) : (
                              <span className="recall-part-chip is-static jp" key={part}>
                                {part}
                              </span>
                            ),
                          )}
                        </div>
                      )}
                      {hook ? (
                        <p className="recall-hook">{hook}</p>
                      ) : loading && senseiConfigured ? (
                        <span className="skeleton recall-hook-skel" />
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {!senseiConfigured && (
            <div className="recall-cta">
              <Sparkles size={13} />
              <span>Add an AI key to have Sensei build a memory hook for this word.</span>
              <button type="button" className="link-btn" onClick={onOpenSettings}>
                Add an AI key
              </button>
            </div>
          )}

          {senseiConfigured && phase === 'done' && result && (
            <div className="recall-foot">
              <span>Creative memory aid, not etymology.</span>
              <button
                type="button"
                className="recall-regen"
                onClick={() => void fetchRecall(true)}
                disabled={loading}
              >
                <RefreshCw size={11} />
                Regenerate
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
