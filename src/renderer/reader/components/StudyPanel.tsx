import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Lightbulb,
  MessageCircle,
  PenLine,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Volume2,
} from 'lucide-react';
import type {
  AiErrorCode,
  KanjiDetail,
  RecallMode,
  RecallMnemonicStyle,
  RecallRequest,
  WordRecall,
} from '@shared/types';
import { extractKanji, isKanji } from '@shared/kanji-text';
import { loadKanji } from '../lib/kanjiCache';
import {
  addMyKanjiMnemonic,
  addMyMnemonic,
  loadMyKanjiMnemonics,
  loadMyMnemonics,
  removeMyKanjiMnemonic,
  removeMyMnemonic,
} from '../lib/studyNotes';
import { cleanError } from '../lib/errors';

export interface StudyPanelProps {
  word: string;
  surface?: string;
  reading: string;
  romaji?: string;
  posLabel?: string;
  meanings: string[];
  senseiConfigured: boolean;
  /** True while the hover card's dictionary data is still arriving. */
  dictionaryLoading?: boolean;
  onOpenSettings: () => void;
  onOpenKanji: (character: string) => void;
  variant?: 'card' | 'page';
  /** 'kanji' builds a standalone hook for one kanji on its detail sheet. */
  mode?: RecallMode;
}

type Phase = 'idle' | 'loading' | 'done' | 'error';

const STYLE_LABELS: Record<RecallMnemonicStyle, string> = {
  parts: 'Parts story',
  sound: 'Sound-alike',
  scene: 'Meaning picture',
};

const STYLE_ICONS: Record<RecallMnemonicStyle, typeof Sparkles> = {
  parts: Sparkles,
  sound: Volume2,
  scene: Lightbulb,
};

const studyCache = new Map<string, WordRecall>();
const MAX_CACHE = 24;

function cacheKeyFor(request: RecallRequest): string {
  return JSON.stringify([
    request.mode ?? 'word',
    request.word,
    request.surface ?? '',
    request.reading,
    request.posLabel ?? '',
    request.meanings.map((meaning) => meaning.trim()).filter(Boolean),
  ]);
}

function authIssue(message: string): boolean {
  return /api key|rejected|credit|balance|unauthori[sz]ed|authentication|not set up|provider/i.test(message);
}

export function MnemonicCard({
  text,
  style,
  own = false,
  onRemove,
}: {
  text: string;
  style?: RecallMnemonicStyle;
  own?: boolean;
  onRemove?: () => void;
}) {
  const Icon = own ? PenLine : STYLE_ICONS[style ?? 'scene'] ?? Sparkles;
  const label = own ? 'Yours' : STYLE_LABELS[style ?? 'scene'] ?? 'Mnemonic';
  return (
    <div className={`mnemonic-card ${own ? 'is-own' : `is-${style ?? 'scene'}`}`}>
      <div className="mnemonic-head">
        <span className="mnemonic-style">
          <Icon size={11} />
          {label}
        </span>
        {own && onRemove && (
          <button
            type="button"
            className="mnemonic-delete"
            onClick={onRemove}
            aria-label="Delete your mnemonic"
            title="Delete your mnemonic"
          >
            <Trash2 size={12} />
          </button>
        )}
      </div>
      <p>{text}</p>
    </div>
  );
}

/**
 * Standalone word-study content: Renshuu-style mnemonics, usage notes,
 * example sentences, kanji breakdown and the learner's own mnemonics.
 * It never reads or mentions the sentence a word came from.
 */
export function StudyPanel({
  word,
  surface,
  reading,
  romaji,
  posLabel,
  meanings,
  senseiConfigured,
  dictionaryLoading = false,
  onOpenSettings,
  onOpenKanji,
  variant = 'card',
  mode = 'word',
}: StudyPanelProps) {
  const kanjiMode = mode === 'kanji';
  const [phase, setPhase] = useState<Phase>('idle');
  const [result, setResult] = useState<WordRecall | null>(null);
  const [error, setError] = useState<{ message: string; code?: AiErrorCode } | null>(null);
  const [kanji, setKanji] = useState<Record<string, KanjiDetail | null>>({});
  const [myNotes, setMyNotes] = useState<string[]>(() =>
    kanjiMode ? loadMyKanjiMnemonics(word) : loadMyMnemonics(word, reading),
  );
  const [addingNote, setAddingNote] = useState(false);
  const [noteDraft, setNoteDraft] = useState('');
  const [noteError, setNoteError] = useState('');
  const mountedRef = useRef(true);

  const kanjiChars = useMemo(() => extractKanji(`${word} ${surface ?? ''}`), [word, surface]);
  const kanjiKey = kanjiChars.join('');
  const request = useMemo<RecallRequest>(
    () => ({
      word,
      surface: surface || undefined,
      reading,
      romaji,
      posLabel,
      ...(kanjiMode ? { mode: 'kanji' as const } : {}),
      meanings: Array.from(
        new Set(meanings.map((meaning) => meaning.trim()).filter(Boolean)),
      ).slice(0, 8),
    }),
    [word, surface, reading, romaji, posLabel, meanings, kanjiMode],
  );
  const cacheKey = useMemo(() => cacheKeyFor(request), [request]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    setMyNotes(kanjiMode ? loadMyKanjiMnemonics(word) : loadMyMnemonics(word, reading));
    setAddingNote(false);
    setNoteDraft('');
    setNoteError('');
  }, [word, reading, kanjiMode]);

  const loadKanjiDetails = useCallback(async () => {
    if (kanjiMode || kanjiChars.length === 0) {
      setKanji({});
      return;
    }
    const baseEntries = await Promise.all(
      kanjiChars.map(async (char) => [char, await loadKanji(char)] as const),
    );
    // Resolve components too, so only parts with real kanji data become links.
    const partChars = new Set<string>();
    for (const [, detail] of baseEntries) {
      for (const part of detail?.info?.components ?? []) {
        if (isKanji(part) && !kanjiChars.includes(part)) partChars.add(part);
      }
    }
    const partEntries = await Promise.all(
      Array.from(partChars).map(async (part) => [part, await loadKanji(part)] as const),
    );
    setKanji(Object.fromEntries([...baseEntries, ...partEntries]));
  }, [kanjiChars, kanjiMode]);

  useEffect(() => {
    let alive = true;
    void loadKanjiDetails().then(() => undefined);
    return () => {
      alive = false;
    };
    // The kanji list only changes when the component is remounted for a new word.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kanjiKey]);

  const fetchRecall = useCallback(
    async (force: boolean) => {
      if (!senseiConfigured) return;
      setPhase('loading');
      setError(null);
      try {
        const response = await window.miyo.aiRecall(request, force);
        if (!mountedRef.current) return;
        if (response.ok && response.data) {
          studyCache.set(cacheKey, response.data);
          while (studyCache.size > MAX_CACHE) {
            const oldest = studyCache.keys().next().value;
            if (oldest === undefined) break;
            studyCache.delete(oldest);
          }
          setResult(response.data);
          setPhase('done');
        } else {
          setError({
            message: response.error || 'Sensei could not build a study entry this time.',
            code: response.code,
          });
          setPhase('error');
        }
      } catch (err) {
        if (!mountedRef.current) return;
        setError({ message: cleanError(err, 'Sensei could not build a study entry this time.') });
        setPhase('error');
      }
    },
    [request, cacheKey, senseiConfigured],
  );

  useEffect(() => {
    if (!senseiConfigured) {
      setPhase('idle');
      setResult(null);
      setError(null);
      return;
    }
    const cached = studyCache.get(cacheKey);
    if (cached) {
      setResult(cached);
      setPhase('done');
      setError(null);
      return;
    }
    if (dictionaryLoading) {
      setPhase('loading');
      setResult(null);
      return;
    }
    setResult(null);
    void fetchRecall(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [senseiConfigured, dictionaryLoading, cacheKey]);

  const aiLoading = senseiConfigured && (phase === 'loading' || (phase === 'idle' && dictionaryLoading));
  // Keep an existing entry visible while a Regenerate/retry is in flight or if
  // a refresh fails, so the panel does not collapse and jump under the reader.
  const hasAiContent = !!result && (phase === 'done' || phase === 'loading' || phase === 'error');

  const hooksByKanji = useMemo(() => {
    const map = new Map<string, WordRecall['kanji'][number]['mnemonics']>();
    if (hasAiContent && result) {
      for (const entry of result.kanji) map.set(entry.character, entry.mnemonics);
    }
    return map;
  }, [hasAiContent, result]);

  const relatedWords = useMemo(() => {
    const seen = new Set<string>();
    const out: Array<{ word: string; reading: string; meaning: string }> = [];
    const self = new Set([word.trim(), (surface ?? '').trim()].filter(Boolean));
    for (const char of kanjiChars) {
      const info = kanji[char]?.info;
      if (!info) continue;
      for (const example of info.examples) {
        if (!example.word || self.has(example.word)) continue;
        const id = `${example.word}|${example.reading}`;
        if (seen.has(id)) continue;
        seen.add(id);
        out.push({ word: example.word, reading: example.reading, meaning: example.meaning });
      }
    }
    return out.slice(0, variant === 'card' ? 5 : 8);
  }, [kanjiChars, kanji, word, surface, variant]);

  const saveNote = () => {
    const text = noteDraft.replace(/\s+/g, ' ').trim();
    if (!text) {
      setNoteError('Write a few words first.');
      return;
    }
    setMyNotes(kanjiMode ? addMyKanjiMnemonic(word, text) : addMyMnemonic(word, reading, text));
    setNoteDraft('');
    setNoteError('');
    setAddingNote(false);
  };

  const deleteNote = (index: number) => {
    setMyNotes(kanjiMode ? removeMyKanjiMnemonic(word, index) : removeMyMnemonic(word, reading, index));
  };

  return (
    <div className={`study-panel study-panel-${variant}`}>
      {aiLoading && (
        <div className="study-loading" role="status">
          <span className="spinner" />
          <span>
            {result
              ? 'Refreshing this study entry…'
              : kanjiMode
                ? `Building a standalone study entry for ${word}…`
                : 'Building a standalone study entry for this word…'}
          </span>
        </div>
      )}

      {senseiConfigured && phase === 'error' && error && (
        <div className="study-error" role="alert">
          <AlertCircle size={14} />
          <div className="study-error-copy">
            <p>{error.message}</p>
            <div className="study-error-actions">
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => void fetchRecall(true)}>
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

      {hasAiContent && result?.usage && (
        <section className="study-block study-usage">
          <div className="study-kicker">
            <BookOpen size={11} />
            {kanjiMode ? 'Reading & usage' : 'How it’s used'}
          </div>
          <p>{result.usage}</p>
        </section>
      )}

      <section className="study-block study-mnemonics">
        <div className="study-kicker">
          <Lightbulb size={11} />
          Mnemonics
        </div>
        {myNotes.map((note, index) => (
          <MnemonicCard
            key={`${index}-${note}`}
            own
            text={note}
            onRemove={() => deleteNote(index)}
          />
        ))}
        {hasAiContent &&
          result?.mnemonics.map((mnemonic, index) => (
            <MnemonicCard
              key={`${mnemonic.style}-${index}-${mnemonic.text.slice(0, 16)}`}
              style={mnemonic.style}
              text={mnemonic.text}
            />
          ))}
        {addingNote ? (
          <div className="study-note-editor">
            <textarea
              className="study-note-input"
              value={noteDraft}
              onChange={(event) => {
                setNoteDraft(event.target.value);
                if (noteError) setNoteError('');
              }}
              placeholder={
                kanjiMode
                  ? `Write your own mnemonic or note for ${word}…`
                  : 'Write your own mnemonic or note for this word…'
              }
              rows={3}
              maxLength={600}
              autoFocus
              aria-label="Your mnemonic"
            />
            {noteError && <p className="study-note-error">{noteError}</p>}
            <div className="study-note-actions">
              <span className="study-note-count">{noteDraft.length}/600</span>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  setAddingNote(false);
                  setNoteDraft('');
                  setNoteError('');
                }}
              >
                Cancel
              </button>
              <button type="button" className="btn btn-primary btn-sm" onClick={saveNote}>
                Save mnemonic
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            className="study-add-note"
            onClick={() => {
              setAddingNote(true);
              setNoteDraft('');
              setNoteError('');
            }}
          >
            <Plus size={12} />
            Add your own mnemonic
          </button>
        )}
      </section>

      {!kanjiMode && hasAiContent && result && result.examples.length > 0 && (
        <section className="study-block study-examples">
          <div className="study-kicker">
            <MessageCircle size={11} />
            Example sentences
          </div>
          <ul className="study-example-list">
            {result.examples.map((example, index) => (
              <li className="study-example" key={`${index}-${example.ja.slice(0, 18)}`}>
                <p className="study-example-ja jp">{example.ja}</p>
                <p className="study-example-en">{example.en}</p>
              </li>
            ))}
          </ul>
          <p className="study-generated">AI-generated examples — a starting point, not a dictionary citation.</p>
        </section>
      )}

      {!senseiConfigured && (
        <div className="study-cta">
          <Sparkles size={13} />
          <span>
            {kanjiMode
              ? `Add an AI key for mnemonic angles and reading tips for ${word} — built from this kanji, not a passage.`
              : 'Add an AI key for standalone memory hooks, usage notes and example sentences — built from the word, not the passage.'}
          </span>
          <button type="button" className="link-btn" onClick={onOpenSettings}>
            Add an AI key
          </button>
        </div>
      )}

      {!kanjiMode && kanjiChars.length > 0 && (
        <section className="study-block study-kanji">
          <div className="study-kicker">
            <PenLine size={11} />
            Kanji &amp; parts
          </div>
          <div className="recall-kanji-list">
            {kanjiChars.map((char) => {
              const info = kanji[char]?.info ?? null;
              const hooks = hooksByKanji.get(char) ?? [];
              return (
                <div className="recall-kanji" key={char}>
                  <button
                    type="button"
                    className="recall-kanji-char jp"
                    onClick={() => onOpenKanji(char)}
                    aria-label={`Open kanji sheet for ${char}`}
                    title={`Open kanji sheet for ${char}`}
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
                        Kanji sheet
                        <ArrowRight size={11} />
                      </button>
                    </div>
                    {info && (info.on.length > 0 || info.kun.length > 0) && (
                      <div className="recall-kanji-readings">
                        {info.on.length > 0 && (
                          <span>
                            <i>on</i> {info.on.slice(0, 3).join('、')}
                          </span>
                        )}
                        {info.kun.length > 0 && (
                          <span>
                            <i>kun</i> {info.kun.slice(0, 3).join('、')}
                          </span>
                        )}
                      </div>
                    )}
                    {info && info.components.length > 0 && (
                      <div className="recall-kanji-parts">
                        {info.components.map((part) =>
                          isKanji(part) && kanji[part] ? (
                            <button
                              type="button"
                              className="recall-part-chip jp"
                              key={part}
                              onClick={() => onOpenKanji(part)}
                              title={`Open kanji sheet for ${part}`}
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
                    {hooks.map((hook, index) => (
                      <MnemonicCard
                        key={`${char}-${hook.style}-${index}-${hook.text.slice(0, 12)}`}
                        style={hook.style}
                        text={hook.text}
                      />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {!kanjiMode && relatedWords.length > 0 && (
        <section className="study-block study-related">
          <div className="study-kicker">
            <BookOpen size={11} />
            Related words
          </div>
          <ul className="study-related-list">
            {relatedWords.map((item) => (
              <li key={`${item.word}|${item.reading}`}>
                <span className="study-related-word jp">{item.word}</span>
                <span className="study-related-reading jp-sans">{item.reading}</span>
                <span className="study-related-meaning">{item.meaning}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {hasAiContent && (
        <div className="study-foot">
          <span>
            {kanjiMode
              ? 'Built from this kanji, its readings, parts and example words — not from a passage. Creative memory aids, not etymology.'
              : 'Built from this word, its reading and its kanji — not from a passage. Creative memory aids, not etymology.'}
          </span>
          <button
            type="button"
            className="study-regen"
            onClick={() => void fetchRecall(true)}
            disabled={aiLoading}
          >
            <RefreshCw size={11} />
            Regenerate
          </button>
        </div>
      )}
    </div>
  );
}
