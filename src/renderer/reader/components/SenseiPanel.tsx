import { useEffect, useMemo, useRef } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ChevronRight,
  Copy,
  GraduationCap,
  MessageCircle,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import type {
  PassageOverview,
  PublicSettings,
  SentenceDetail,
  SentenceTokenNote,
} from '@shared/types';
import type { OverviewState, Session } from '../hooks/useReadingSession';
import type { SettingsTab } from '../types';
import { getEffectiveToken } from '../lib/tokens';
import { highlightMeta } from '../lib/highlights';
import { metaForCategory } from '../lib/pos';
import { smoothScrollTo } from '../lib/smoothScroll';
import { SpeakButton } from './SpeakButton';

interface SenseiPanelProps {
  session: Session;
  settings: PublicSettings;
  overview: PassageOverview | null;
  overviewState: OverviewState;
  overviewError: string;
  details: Record<number, SentenceDetail>;
  detailLoading: Record<number, boolean>;
  detailErrors: Record<number, string>;
  selectedSentence: number | null;
  onSelectSentence: (index: number) => void;
  onClearSelection: () => void;
  onRefreshOverview: () => void;
  onRetryDetail: (index: number) => void;
  onOpenSettings: (tab?: SettingsTab) => void;
  onTokenEnter: (sentenceIndex: number, tokenIndex: number, el: HTMLElement) => void;
  onTokenLeave: () => void;
  onTokenClick: (sentenceIndex: number, tokenIndex: number, el: HTMLElement) => void;
  notify: (message: string, kind?: 'success' | 'info' | 'error') => void;
}

function copyWithToast(text: string, label: string, notify: SenseiPanelProps['notify']) {
  if (!text.trim()) return;
  void window.miyo.copyText(text);
  notify(label, 'info');
}

function authIssue(message: string): boolean {
  return /api key|rejected|credit|balance|unauthori[sz]ed|authentication|not set up|provider/i.test(message);
}

function OfflineCard({
  compact = false,
  onOpenSettings,
}: {
  compact?: boolean;
  onOpenSettings: () => void;
}) {
  return (
    <div className={`offline-card ${compact ? 'is-compact' : ''}`}>
      <div className="offline-orb">
        <Sparkles size={17} />
      </div>
      <div className="offline-copy">
        <h3>{compact ? 'No breakdown for this sentence yet' : 'Let Sensei read between the lines'}</h3>
        <p>
          {compact
            ? 'Sensei is offline, so the word-by-word notes for this sentence are waiting. Hover any word for Jisho definitions in the meantime.'
            : 'Add an API key for your AI provider to unlock natural translations, grammar and particle explanations, slang and tone notes, and a word-by-word breakdown of every sentence.'}
        </p>
        {!compact && (
          <ul className="offline-list">
            <li>
              <span className="offline-bullet" />
              Why this particle? What does this contraction mean?
            </li>
            <li>
              <span className="offline-bullet" />
              Slang, keigo, idioms and jokes explained in context.
            </li>
            <li>
              <span className="offline-bullet" />
              Click any sentence for a line-by-line breakdown.
            </li>
          </ul>
        )}
        <button type="button" className="btn btn-primary btn-sm offline-btn" onClick={onOpenSettings}>
          <Sparkles size={13} />
          Add AI provider key
        </button>
        {!compact && (
          <p className="offline-foot">
            Word meanings from Jisho still work without a key. Your key is stored encrypted on this PC.
          </p>
        )}
      </div>
    </div>
  );
}

function OverviewSkeleton() {
  return (
    <div className="sensei-skeleton" aria-label="Sensei is analysing the passage">
      <div className="sensei-loading-line">
        <span className="spinner" />
        <span>Sensei is reading the passage…</span>
      </div>
      <div className="skeleton-box">
        <span className="skeleton sk-line sk-30" />
        <span className="skeleton sk-line sk-96" />
        <span className="skeleton sk-line sk-88" />
        <span className="skeleton sk-line sk-58" />
      </div>
      <span className="skeleton sk-line sk-40 sk-gap" />
      <div className="skeleton-row">
        <span className="skeleton sk-circle" />
        <div className="skeleton-row-copy">
          <span className="skeleton sk-line sk-82" />
          <span className="skeleton sk-line sk-64" />
        </div>
      </div>
      <div className="skeleton-row">
        <span className="skeleton sk-circle" />
        <div className="skeleton-row-copy">
          <span className="skeleton sk-line sk-70" />
          <span className="skeleton sk-line sk-90" />
        </div>
      </div>
      <div className="skeleton-row">
        <span className="skeleton sk-circle" />
        <div className="skeleton-row-copy">
          <span className="skeleton sk-line sk-48" />
          <span className="skeleton sk-line sk-76" />
        </div>
      </div>
      <p className="sensei-skeleton-note">
        Translations, tone and grammar notes usually take a few seconds to arrive.
      </p>
    </div>
  );
}

function SentenceSkeleton() {
  return (
    <div className="sensei-skeleton">
      <div className="sensei-loading-line">
        <span className="spinner" />
        <span>Sensei is untangling this sentence…</span>
      </div>
      <div className="skeleton-box">
        <span className="skeleton sk-line sk-24" />
        <span className="skeleton sk-line sk-92" />
        <span className="skeleton sk-line sk-74" />
      </div>
      <span className="skeleton sk-line sk-34 sk-gap" />
      <div className="skeleton-row">
        <span className="skeleton sk-capsule" />
        <div className="skeleton-row-copy">
          <span className="skeleton sk-line sk-90" />
          <span className="skeleton sk-line sk-60" />
        </div>
      </div>
      <div className="skeleton-row">
        <span className="skeleton sk-capsule" />
        <div className="skeleton-row-copy">
          <span className="skeleton sk-line sk-78" />
          <span className="skeleton sk-line sk-52" />
        </div>
      </div>
    </div>
  );
}

export function SenseiPanel({
  session,
  settings,
  overview,
  overviewState,
  overviewError,
  details,
  detailLoading,
  detailErrors,
  selectedSentence,
  onSelectSentence,
  onClearSelection,
  onRefreshOverview,
  onRetryDetail,
  onOpenSettings,
  onTokenEnter,
  onTokenLeave,
  onTokenClick,
  notify,
}: SenseiPanelProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const configured = settings.aiConfigured;
  const selectedDetail =
    selectedSentence !== null ? details[selectedSentence] : undefined;
  const activeLoading =
    overviewState === 'loading' || (selectedSentence !== null && !!detailLoading[selectedSentence]);
  const showRefresh =
    selectedSentence === null && configured && (overviewState === 'done' || overviewState === 'error');

  // Glide back to the top when the panel swaps between the passage overview
  // and a sentence breakdown (or when a new session loads) instead of snapping.
  useEffect(() => {
    const scroller = scrollRef.current;
    if (scroller) smoothScrollTo(scroller, 0);
  }, [selectedSentence, session.id]);

  const translationByIndex = useMemo(() => {
    const map = new Map<number, string>();
    for (const item of overview?.sentences || []) map.set(item.index, item.translation);
    return map;
  }, [overview]);

  const sentence = selectedSentence !== null ? session.tokenized.sentences[selectedSentence] : null;
  const detail = selectedDetail;
  const detailLoadingNow = selectedSentence !== null && !!detailLoading[selectedSentence];
  const detailError = selectedSentence !== null ? detailErrors[selectedSentence] : undefined;

  const noteByToken = useMemo(() => {
    const map = new Map<number, SentenceTokenNote>();
    for (const note of detail?.tokens || []) map.set(note.i, note);
    return map;
  }, [detail]);

  const wordRows = sentence
    ? sentence.tokens
        .filter((token) => token.interactive)
        .map((token) => {
          const note = noteByToken.get(token.i);
          const effective = getEffectiveToken(token, note);
          const pos = metaForCategory(effective.category);
          const gloss = note?.gloss || (effective.grammar ? effective.grammar.title : effective.posLabel);
          return { token, note, effective, pos, gloss };
        })
    : [];

  return (
    <aside className="sensei-pane">
      <div className="sensei-head">
        <div className="sensei-identity">
          <span className="sensei-orb">
            <Sparkles size={15} strokeWidth={2.1} />
          </span>
          <div className="sensei-name-block">
            <div className="sensei-name">Sensei</div>
            <div className="sensei-sub">Contextual reading guide</div>
          </div>
        </div>
        <div className="sensei-head-actions">
          {configured ? (
            <span className={`status-pill ${activeLoading ? 'is-warn' : 'is-on'}`}>
              <span className={`status-dot ${activeLoading ? 'is-pulsing' : ''}`} />
              {activeLoading ? 'Thinking' : 'Connected'}
            </span>
          ) : (
            <span className="status-pill is-off">
              <span className="status-dot" />
              Offline
            </span>
          )}
          {showRefresh && (
            <button
              type="button"
              className="icon-btn"
              onClick={onRefreshOverview}
              aria-label="Re-analyse passage"
              title="Ask Sensei to analyse the passage again"
            >
              <RefreshCw size={14} />
            </button>
          )}
        </div>
      </div>

      <div className="sensei-scroll scroll-thin" ref={scrollRef}>
        {sentence && selectedSentence !== null ? (
          <div className="sentence-view">
            <div className="sentence-nav">
              <button
                type="button"
                className="btn btn-ghost btn-sm sentence-back"
                onClick={onClearSelection}
                title="Back to overview (Alt+← / Backspace)"
                aria-keyshortcuts="Alt+ArrowLeft Backspace"
              >
                <ArrowLeft size={14} />
                Full passage
              </button>
              <div className="sentence-nav-right">
                <span className="sentence-count">
                  Sentence {selectedSentence + 1} of {session.tokenized.sentenceCount}
                </span>
                <SpeakButton
                  text={sentence.text}
                  label="Hear sentence"
                  ariaLabel="Hear this sentence"
                  variant="pill"
                  cacheSalt={`${settings.ttsModel}|${settings.ttsSpeaker}|${settings.ttsSpeed}`}
                  onNeedsVoice={() => onOpenSettings('voice')}
                  notify={notify}
                />
              </div>
            </div>

            <div className="sentence-focus">
              <div className="sentence-focus-jp jp">{sentence.text}</div>
            </div>

            {!configured && (
              <OfflineCard compact onOpenSettings={() => onOpenSettings('sensei')} />
            )}

            {configured && detailLoadingNow && <SentenceSkeleton />}

            {configured && !detailLoadingNow && detailError && (
              <div className="sensei-error">
                <div className="sensei-error-head">
                  <AlertCircle size={15} />
                  <strong>Sensei couldn’t finish this sentence</strong>
                </div>
                <p>{detailError}</p>
                <div className="sensei-error-actions">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => onRetryDetail(selectedSentence)}
                  >
                    <RefreshCw size={13} />
                    Try again
                  </button>
                  {authIssue(detailError) && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => onOpenSettings('sensei')}
                    >
                      Check Settings
                    </button>
                  )}
                </div>
              </div>
            )}

            {configured && !detailLoadingNow && !detailError && detail && (
              <div className="detail-content">
                <div className="translation-card">
                  <div className="tc-head">
                    <span className="overline">Natural translation</span>
                    <button
                      type="button"
                      className="icon-btn tc-copy"
                      onClick={() => copyWithToast(detail.translation, 'Translation copied', notify)}
                      aria-label="Copy translation"
                      title="Copy translation"
                    >
                      <Copy size={13} />
                    </button>
                  </div>
                  <p className="tc-translation">{detail.translation}</p>
                  {detail.literal && (
                    <div className="tc-literal">
                      <span className="meta-label">More literally</span>
                      <p>{detail.literal}</p>
                    </div>
                  )}
                  {detail.tone && (
                    <div className="meta-line">
                      <MessageCircle size={13} />
                      <div>
                        <span className="meta-label">Tone</span>
                        <p>{detail.tone}</p>
                      </div>
                    </div>
                  )}
                </div>

                {detail.notes.length > 0 && (
                  <section className="sensei-block">
                    <div className="sensei-block-head">
                      <h3>Grammar &amp; nuance</h3>
                    </div>
                    <ol className="note-list">
                      {detail.notes.map((note, index) => (
                        <li key={index}>
                          <span className="note-num">{index + 1}</span>
                          <p>{note}</p>
                        </li>
                      ))}
                    </ol>
                  </section>
                )}

                {wordRows.length > 0 && (
                  <section className="sensei-block">
                    <details className="wb-details" open>
                      <summary className="sensei-block-head wb-summary">
                        <h3>Word by word</h3>
                        <span className="wb-summary-meta">
                          {wordRows.length} words
                          <ChevronRight size={13} className="wb-chevron" />
                        </span>
                      </summary>
                      <div className="wb-list">
                        {wordRows.map(({ token, note, effective, pos, gloss }) => (
                          <button
                            type="button"
                            key={token.i}
                            className={`wb-row pos-${effective.category}`}
                            onMouseEnter={(event) =>
                              onTokenEnter(selectedSentence, token.i, event.currentTarget)
                            }
                            onMouseLeave={onTokenLeave}
                            onClick={(event) => {
                              event.stopPropagation();
                              onTokenClick(selectedSentence, token.i, event.currentTarget);
                            }}
                          >
                            <span className="wb-left">
                              <span className="wb-surface jp">{token.surface}</span>
                              <span className="wb-reading jp-sans">
                                {effective.surfaceReading}
                                {effective.surfaceRomaji ? ` · ${effective.surfaceRomaji}` : ''}
                              </span>
                            </span>
                            <span className="wb-right">
                              <span className="wb-gloss-line">
                                <span className="wb-gloss">{gloss}</span>
                                {effective.isInflected && (
                                  <span className="wb-lemma jp">→ {effective.word}</span>
                                )}
                                {!effective.isInflected && !note?.note && (
                                  <span className="chip wb-pos-chip" style={{ color: pos.color, background: pos.soft }}>
                                    {effective.posLabel}
                                  </span>
                                )}
                              </span>
                              {note?.note && <span className="wb-note">{note.note}</span>}
                            </span>
                          </button>
                        ))}
                      </div>
                    </details>
                  </section>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="overview-view">
            {!configured ? (
              <OfflineCard onOpenSettings={() => onOpenSettings('sensei')} />
            ) : (
              <>
                {overviewState === 'loading' && <OverviewSkeleton />}

                {overviewState === 'error' && (
                  <div className="sensei-error">
                    <div className="sensei-error-head">
                      <AlertCircle size={15} />
                      <strong>Sensei couldn’t read this passage</strong>
                    </div>
                    <p>{overviewError || 'Something went wrong while asking Sensei.'}</p>
                    <div className="sensei-error-actions">
                      <button type="button" className="btn btn-secondary btn-sm" onClick={onRefreshOverview}>
                        <RefreshCw size={13} />
                        Try again
                      </button>
                      {authIssue(overviewError) && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => onOpenSettings('sensei')}
                        >
                          Check Settings
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {overviewState === 'done' && overview && (
                  <div className="overview-content">
                    <div className="translation-card">
                      <div className="tc-head">
                        <span className="overline">Natural translation</span>
                        <button
                          type="button"
                          className="icon-btn tc-copy"
                          onClick={() =>
                            copyWithToast(overview.translation, 'Translation copied', notify)
                          }
                          aria-label="Copy translation"
                          title="Copy translation"
                        >
                          <Copy size={13} />
                        </button>
                      </div>
                      <p className="tc-translation">{overview.translation || overview.summary || '—'}</p>
                      {overview.difficulty && (
                        <div className="meta-line">
                          <GraduationCap size={14} />
                          <div>
                            <span className="meta-label">Level estimate</span>
                            <p>{overview.difficulty}</p>
                          </div>
                        </div>
                      )}
                      {overview.tone && (
                        <div className="meta-line">
                          <MessageCircle size={13} />
                          <div>
                            <span className="meta-label">Tone</span>
                            <p>{overview.tone}</p>
                          </div>
                        </div>
                      )}
                    </div>

                    {overview.summary && (
                      <section className="sensei-block">
                        <div className="sensei-block-head">
                          <h3>The gist</h3>
                        </div>
                        <p className="gist-text">{overview.summary}</p>
                      </section>
                    )}

                    <section className="sensei-block">
                      <div className="sensei-block-head">
                        <h3>Sentence by sentence</h3>
                        <span className="sensei-block-hint">Click one to break it down</span>
                      </div>
                      <div className="sentence-list">
                        {session.tokenized.sentences.map((item) => {
                          const translation = translationByIndex.get(item.index) || '';
                          return (
                            <button
                              type="button"
                              key={item.id}
                              className="sentence-row"
                              onClick={() => onSelectSentence(item.index)}
                            >
                              <span className="sentence-num">{item.index + 1}</span>
                              <span className="sentence-row-copy">
                                <span className="sentence-row-jp jp">{item.text}</span>
                                <span className={`sentence-row-en ${translation ? '' : 'is-empty'}`}>
                                  {translation || 'Translation not available'}
                                </span>
                              </span>
                              <ChevronRight size={15} className="sentence-row-chevron" />
                            </button>
                          );
                        })}
                      </div>
                    </section>

                    {overview.highlights.length > 0 && (
                      <section className="sensei-block">
                        <div className="sensei-block-head">
                          <h3>Worth noticing</h3>
                        </div>
                        <div className="highlight-list">
                          {overview.highlights.map((highlight, index) => {
                            const meta = highlightMeta(highlight.type);
                            return (
                              <button
                                type="button"
                                key={`${highlight.type}-${index}`}
                                className="highlight-card"
                                onClick={() => {
                                  if (highlight.sentenceIndex !== null) {
                                    onSelectSentence(highlight.sentenceIndex);
                                  }
                                }}
                                disabled={highlight.sentenceIndex === null}
                              >
                                <span className="highlight-head">
                                  <span
                                    className="chip highlight-chip"
                                    style={{ color: meta.color, background: meta.soft }}
                                  >
                                    {meta.label}
                                  </span>
                                  {highlight.text && (
                                    <span className="highlight-text jp">{highlight.text}</span>
                                  )}
                                  {highlight.sentenceIndex !== null && (
                                    <ChevronRight size={14} className="highlight-chevron" />
                                  )}
                                </span>
                                <span className="highlight-note">{highlight.note}</span>
                              </button>
                            );
                          })}
                        </div>
                      </section>
                    )}

                    <p className="ai-note">
                      Sensei is an AI study aid and can make mistakes. Trust your own reading for anything
                      important.
                    </p>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
