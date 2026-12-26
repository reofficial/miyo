import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ClipboardPaste, Copy, Monitor, PenLine } from 'lucide-react';
import type { PassageOverview, PublicSettings, SentenceDetail, SentenceTokenNote } from '@shared/types';
import type { OverviewState, Session } from '../hooks/useReadingSession';
import type { ReaderPrefs, SavedWord } from '../lib/storage';
import type { SettingsTab } from '../types';
import { getEffectiveToken } from '../lib/tokens';
import { LEGEND_ORDER, POS_META } from '../lib/pos';
import { HoverCard } from './HoverCard';
import { SenseiPanel } from './SenseiPanel';

interface ReaderViewProps {
  session: Session;
  settings: PublicSettings;
  prefs: ReaderPrefs;
  overview: PassageOverview | null;
  overviewState: OverviewState;
  overviewError: string;
  details: Record<number, SentenceDetail>;
  detailLoading: Record<number, boolean>;
  detailErrors: Record<number, string>;
  selectedSentence: number | null;
  savedWords: SavedWord[];
  modalOpen: boolean;
  onEditText: () => void;
  onSelectSentence: (index: number) => void;
  onClearSelection: () => void;
  onRefreshOverview: () => void;
  onRetryDetail: (index: number) => void;
  onOpenSettings: (tab?: SettingsTab) => void;
  onToggleSave: (entry: SavedWord) => void;
  notify: (message: string, kind?: 'success' | 'info' | 'error') => void;
}

interface HoverState {
  sentenceIndex: number;
  tokenIndex: number;
  anchorEl: HTMLElement;
  pinned: boolean;
}

const OPEN_DELAY = 150;
const CLOSE_DELAY = 230;

export function ReaderView({
  session,
  settings,
  prefs,
  overview,
  overviewState,
  overviewError,
  details,
  detailLoading,
  detailErrors,
  selectedSentence,
  savedWords,
  modalOpen,
  onEditText,
  onSelectSentence,
  onClearSelection,
  onRefreshOverview,
  onRetryDetail,
  onOpenSettings,
  onToggleSave,
  notify,
}: ReaderViewProps) {
  const [hover, setHover] = useState<HoverState | null>(null);
  const hoverRef = useRef<HoverState | null>(null);
  const openTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);

  const clearOpenTimer = () => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
  };

  const clearCloseTimer = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const closeHover = useCallback(() => {
    clearOpenTimer();
    clearCloseTimer();
    hoverRef.current = null;
    setHover(null);
  }, []);

  const scheduleClose = useCallback(() => {
    clearCloseTimer();
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      const current = hoverRef.current;
      if (current && !current.pinned) {
        hoverRef.current = null;
        setHover(null);
      }
    }, CLOSE_DELAY);
  }, []);

  const handleTokenEnter = (sentenceIndex: number, tokenIndex: number, el: HTMLElement) => {
    if (hoverRef.current?.pinned) return;
    clearCloseTimer();
    clearOpenTimer();
    if (hoverRef.current && hoverRef.current.sentenceIndex === sentenceIndex && hoverRef.current.tokenIndex === tokenIndex) {
      return;
    }
    openTimerRef.current = window.setTimeout(() => {
      openTimerRef.current = null;
      if (hoverRef.current?.pinned) return;
      const next: HoverState = { sentenceIndex, tokenIndex, anchorEl: el, pinned: false };
      hoverRef.current = next;
      setHover(next);
    }, OPEN_DELAY);
  };

  const handleTokenLeave = () => {
    clearOpenTimer();
    if (hoverRef.current && !hoverRef.current.pinned) scheduleClose();
  };

  const handleTokenClick = (sentenceIndex: number, tokenIndex: number, el: HTMLElement) => {
    clearOpenTimer();
    clearCloseTimer();
    const next: HoverState = { sentenceIndex, tokenIndex, anchorEl: el, pinned: true };
    hoverRef.current = next;
    setHover(next);
    onSelectSentence(sentenceIndex);
  };

  const handleCardKeepOpen = () => {
    clearCloseTimer();
  };

  const handleCardLeave = () => {
    if (hoverRef.current && !hoverRef.current.pinned) scheduleClose();
  };

  // Clicking anywhere outside the card dismisses a pinned card. Clicks on a
  // token are processed afterwards and open that word's card.
  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      const current = hoverRef.current;
      if (!current?.pinned) return;
      const target = event.target as Element | null;
      if (target?.closest('[data-hover-card]')) return;
      clearOpenTimer();
      clearCloseTimer();
      hoverRef.current = null;
      setHover(null);
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => document.removeEventListener('pointerdown', onPointerDown, true);
  }, []);

  useEffect(() => {
    if (!modalOpen) return;
    closeHover();
  }, [modalOpen, closeHover]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || modalOpen) return;
      if (hoverRef.current) {
        event.preventDefault();
        closeHover();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen, closeHover]);

  useEffect(() => {
    return () => {
      clearOpenTimer();
      clearCloseTimer();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const noteMaps = useMemo(() => {
    const maps: Record<number, Map<number, SentenceTokenNote>> = {};
    for (const [key, detail] of Object.entries(details)) {
      maps[Number(key)] = new Map(detail.tokens.map((note) => [note.i, note]));
    }
    return maps;
  }, [details]);

  const legendCounts = useMemo(() => {
    const counts: Partial<Record<string, number>> = {};
    for (const sentence of session.tokenized.sentences) {
      const map = noteMaps[sentence.index];
      for (const token of sentence.tokens) {
        if (!token.interactive) continue;
        const category = getEffectiveToken(token, map?.get(token.i)).category;
        counts[category] = (counts[category] || 0) + 1;
      }
    }
    return LEGEND_ORDER.filter((category) => (counts[category] || 0) > 0).map((category) => ({
      category,
      count: counts[category] || 0,
    }));
  }, [session, noteMaps]);

  let hoverCard: ReactNode = null;
  if (hover) {
    const sentence = session.tokenized.sentences[hover.sentenceIndex];
    const token = sentence?.tokens.find((item) => item.i === hover.tokenIndex);
    if (sentence && token) {
      const note = noteMaps[sentence.index]?.get(token.i);
      const effective = getEffectiveToken(token, note);
      const highlights = (overview?.highlights || [])
        .filter((highlight) => highlight.sentenceIndex === sentence.index)
        .filter((highlight) => {
          if (highlight.text === token.surface || highlight.text === effective.word) return true;
          const candidates = [token.surface, effective.word, token.base].filter(
            (candidate) => candidate && candidate !== '*' && candidate.length > 1,
          );
          return candidates.some((candidate) => highlight.text.includes(candidate));
        })
        .slice(0, 2);
      const detail = details[sentence.index];
      const contextTranslation =
        detail?.translation ||
        overview?.sentences.find((item) => item.index === sentence.index)?.translation ||
        undefined;
      hoverCard = (
        <HoverCard
          sentence={sentence}
          token={token}
          note={note}
          anchorEl={hover.anchorEl}
          pinned={hover.pinned}
          detailLoading={!!detailLoading[sentence.index] && !detail}
          highlights={highlights}
          contextTranslation={contextTranslation}
          sessionSource={session.source}
          savedWords={savedWords}
          senseiConfigured={settings.deepseekConfigured}
          onToggleSave={onToggleSave}
          onClose={closeHover}
          onKeepOpen={handleCardKeepOpen}
          onScheduleClose={handleCardLeave}
          notify={notify}
          onOpenSettings={() => onOpenSettings('sensei')}
        />
      );
    }
  }

  const SourceIcon = session.source === 'screen' ? Monitor : session.captureInfo ? PenLine : ClipboardPaste;
  const sourceLabel =
    session.source === 'screen' ? 'From your screen' : session.captureInfo ? 'Edited capture' : 'Pasted text';
  const hasPinned = !!hover?.pinned;

  const handleCopyPassage = () => {
    void window.yomu.copyText(session.tokenized.text);
    notify('Passage copied', 'info');
  };

  const sizeClass = prefs.textSize === 'sm' ? 'size-sm' : prefs.textSize === 'lg' ? 'size-lg' : 'size-md';

  return (
    <div className={`reader-split ${sizeClass}`}>
      <section className="reading-pane">
        <div className="reading-head">
          <div className="reading-head-info">
            <div className="overline reading-source">
              <SourceIcon size={12} />
              {sourceLabel}
            </div>
            <div className="reading-stats">
              <span>{session.tokenized.sentenceCount} sentences</span>
              <i />
              <span>{session.tokenized.tokenCount} words</span>
              <i />
              <span>{session.tokenized.charCount} characters</span>
            </div>
          </div>
          <div className="reading-actions">
            <button type="button" className="btn btn-ghost" onClick={onEditText} title="Fix OCR mistakes or edit the text">
              <PenLine size={13} />
              Edit text
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={handleCopyPassage}
              aria-label="Copy passage"
              title="Copy passage"
            >
              <Copy size={15} />
            </button>
          </div>
        </div>

        <div className="reading-scroll scroll-thin">
          <div className={`reading-text ${prefs.colorize ? 'colorize' : 'no-colors'} ${hasPinned ? 'has-pinned' : ''}`}>
            {session.tokenized.paragraphs.map((paragraph) => (
              <p className="reading-paragraph" key={paragraph.index}>
                {paragraph.sentenceIndexes.map((sentenceIndex) => {
                  const sentence = session.tokenized.sentences[sentenceIndex];
                  if (!sentence) return null;
                  const noteMap = noteMaps[sentenceIndex];
                  return (
                    <span
                      key={sentence.id}
                      className={`sentence ${selectedSentence === sentenceIndex ? 'is-selected' : ''}`}
                      onClick={() => onSelectSentence(sentenceIndex)}
                    >
                      {sentence.tokens.map((token) => {
                        if (!token.interactive) {
                          return (
                            <span key={token.i} className="raw-text">
                              {token.surface}
                            </span>
                          );
                        }
                        const note = noteMap?.get(token.i);
                        const effective = getEffectiveToken(token, note);
                        const inspected =
                          hover?.sentenceIndex === sentenceIndex && hover?.tokenIndex === token.i;
                        return (
                          <span
                            key={token.i}
                            className={`token pos-${effective.category} ${prefs.colorize ? 'has-color' : ''} ${
                              inspected ? 'is-inspected' : ''
                            } ${inspected && hover?.pinned ? 'is-pinned' : ''}`}
                            role="button"
                            tabIndex={0}
                            aria-label={`${token.surface}, ${effective.posLabel}. Open word card and sentence breakdown.`}
                            onMouseEnter={(event) => handleTokenEnter(sentenceIndex, token.i, event.currentTarget)}
                            onMouseLeave={handleTokenLeave}
                            onClick={(event) => {
                              event.stopPropagation();
                              handleTokenClick(sentenceIndex, token.i, event.currentTarget);
                            }}
                            onKeyDown={(event) => {
                              if (event.key === 'Enter' || event.key === ' ') {
                                event.preventDefault();
                                event.stopPropagation();
                                handleTokenClick(sentenceIndex, token.i, event.currentTarget);
                              }
                            }}
                          >
                            {token.surface}
                          </span>
                        );
                      })}
                    </span>
                  );
                })}
              </p>
            ))}
          </div>

          <div className="reading-after">
            <span className="reading-after-rule" />
            <span className="reading-after-text">
              That’s the whole selection. Click any sentence in Sensei to revisit its breakdown.
            </span>
          </div>
        </div>

        <div className="reading-foot">
          <div className="reading-legend">
            {legendCounts.map(({ category, count }) => (
              <span className="legend-item" key={category}>
                <i style={{ background: POS_META[category].color }} />
                {POS_META[category].name}
                <em>{count}</em>
              </span>
            ))}
          </div>
          <div className="reading-foot-hint">Hover a word · click to go deeper</div>
        </div>
      </section>

      <SenseiPanel
        session={session}
        settings={settings}
        overview={overview}
        overviewState={overviewState}
        overviewError={overviewError}
        details={details}
        detailLoading={detailLoading}
        detailErrors={detailErrors}
        selectedSentence={selectedSentence}
        onSelectSentence={onSelectSentence}
        onClearSelection={onClearSelection}
        onRefreshOverview={onRefreshOverview}
        onRetryDetail={onRetryDetail}
        onOpenSettings={onOpenSettings}
        onTokenEnter={handleTokenEnter}
        onTokenLeave={handleTokenLeave}
        onTokenClick={handleTokenClick}
        notify={notify}
      />

      {hoverCard}
    </div>
  );
}
