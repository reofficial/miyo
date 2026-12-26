import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ClipboardPaste, Copy, Monitor, PenLine } from 'lucide-react';
import type { PassageOverview, PublicSettings, SentenceDetail, SentenceTokenNote } from '@shared/types';
import type { OverviewState, Session } from '../hooks/useReadingSession';
import { DEFAULT_HOVER_DELAY_MS, type ReaderPrefs, type SavedWord } from '../lib/storage';
import type { SettingsTab } from '../types';
import { getEffectiveToken } from '../lib/tokens';
import { LEGEND_ORDER, POS_META } from '../lib/pos';
import { HoverCard } from './HoverCard';
import { KanjiModal } from './KanjiModal';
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

const CLOSE_DELAY = 230;
/** After a wheel tick, don't let hover cards pop open while the page is still moving. */
const SCROLL_HOVER_SUPPRESS_MS = 220;

function wheelDeltaY(event: WheelEvent, scroller: HTMLElement): number {
  if (event.deltaMode === 1) return event.deltaY * 16;
  if (event.deltaMode === 2) return event.deltaY * scroller.clientHeight;
  return event.deltaY;
}

function scrollableAncestor(start: Element | null): HTMLElement | null {
  let node: Element | null = start;
  while (node && node !== document.body && node !== document.documentElement) {
    const el = node as HTMLElement;
    const overflowY = window.getComputedStyle(el).overflowY;
    if (
      (overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'overlay') &&
      el.scrollHeight > el.clientHeight + 1
    ) {
      return el;
    }
    node = node.parentElement;
  }
  return null;
}

/** Find the scroll container behind an open hover card at a screen point. */
function scrollableUnder(card: HTMLElement, x: number, y: number): HTMLElement | null {
  for (const element of document.elementsFromPoint(x, y)) {
    if (element === card || card.contains(element)) continue;
    const scroller = scrollableAncestor(element);
    if (scroller) return scroller;
  }
  return null;
}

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
  const [kanjiChar, setKanjiChar] = useState<string | null>(null);
  const hoverRef = useRef<HoverState | null>(null);
  const openTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const hoverSuppressUntilRef = useRef(0);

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
    if (performance.now() < hoverSuppressUntilRef.current) return;
    clearCloseTimer();
    clearOpenTimer();
    if (hoverRef.current && hoverRef.current.sentenceIndex === sentenceIndex && hoverRef.current.tokenIndex === tokenIndex) {
      return;
    }
    const delay = Number.isFinite(prefs.hoverDelayMs)
      ? Math.max(0, prefs.hoverDelayMs)
      : DEFAULT_HOVER_DELAY_MS;
    openTimerRef.current = window.setTimeout(() => {
      openTimerRef.current = null;
      if (hoverRef.current?.pinned) return;
      const next: HoverState = { sentenceIndex, tokenIndex, anchorEl: el, pinned: false };
      hoverRef.current = next;
      setHover(next);
    }, delay);
  };

  const handleTokenLeave = () => {
    clearOpenTimer();
    if (hoverRef.current && !hoverRef.current.pinned) scheduleClose();
  };

  const handleTokenClick = (sentenceIndex: number, tokenIndex: number, el: HTMLElement) => {
    // Clicks deliberately bypass the hover delay and scroll suppression: a
    // clicked word opens its card immediately. Pinning a word must not change
    // what Sensei is showing — only an explicit sentence click does that.
    clearOpenTimer();
    clearCloseTimer();
    const next: HoverState = { sentenceIndex, tokenIndex, anchorEl: el, pinned: true };
    hoverRef.current = next;
    setHover(next);
  };

  const handleCardKeepOpen = () => {
    clearCloseTimer();
  };

  const handleCardLeave = () => {
    if (hoverRef.current && !hoverRef.current.pinned) scheduleClose();
  };

  const pinHover = useCallback(() => {
    const current = hoverRef.current;
    if (!current || current.pinned) return;
    const next = { ...current, pinned: true };
    hoverRef.current = next;
    setHover(next);
  }, []);

  // Clicking anywhere outside the card dismisses a pinned card. Clicks on a
  // token are processed afterwards and open that word's card.
  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      const current = hoverRef.current;
      if (!current?.pinned) return;
      const target = event.target as Element | null;
      // Keep a pinned card alive behind the kanji sheet / other modals.
      if (target?.closest('[data-hover-card]') || target?.closest('.modal-layer')) return;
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
      if (event.key !== 'Escape' || modalOpen || kanjiChar) return;
      if (hoverRef.current) {
        event.preventDefault();
        closeHover();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen, kanjiChar, closeHover]);

  // Wheel handling keeps hover cards readable and the word-by-word list
  // scrollable while a card is showing:
  // - A tall card (its .hc-body overflows) owns the wheel and scrolls its own
  //   content. A transient tall card stays open even at its scroll edge, so
  //   reading to the end never dismisses it by accident; move the pointer away
  //   or press Escape to close it.
  // - A short transient card has nothing to scroll, so it yields to the content
  //   behind it and dismisses (scrolling never triggers a new hover card).
  // - A pinned card scrolls its own body first, then the page behind once the
  //   card reaches its edge.
  useEffect(() => {
    const onWheel = (event: WheelEvent) => {
      if (event.deltaY === 0) return;
      const target = event.target instanceof Element ? event.target : null;
      const card = target?.closest<HTMLElement>('[data-hover-card]') ?? null;
      const current = hoverRef.current;
      if (card) {
        const body = card.querySelector<HTMLElement>('.hc-body');
        const bodyOverflow = !!body && body.scrollHeight > body.clientHeight + 1;
        if (body && bodyOverflow) {
          const delta = wheelDeltaY(event, body);
          const atTop = body.scrollTop <= 1;
          const atBottom = body.scrollTop + body.clientHeight >= body.scrollHeight - 1;
          const canScroll = (delta < 0 && !atTop) || (delta > 0 && !atBottom);
          if (canScroll) {
            event.preventDefault();
            body.scrollTop += delta;
            return;
          }
          if (!current?.pinned) {
            // Keep a tall transient card open at its edge. Scrolling can't move
            // the page behind it while the pointer is over its body.
            event.preventDefault();
            return;
          }
          // Pinned card at the top/bottom edge: fall through to the page behind.
        } else if (!current?.pinned) {
          // Short transient card: forward the wheel to the content behind it
          // and dismiss, preserving the scroll-the-list-while-hovering flow.
          const scroller = scrollableUnder(card, event.clientX, event.clientY);
          if (scroller) {
            event.preventDefault();
            scroller.scrollTop += wheelDeltaY(event, scroller);
          }
          hoverSuppressUntilRef.current = performance.now() + SCROLL_HOVER_SUPPRESS_MS;
          closeHover();
          return;
        }
        const scroller = scrollableUnder(card, event.clientX, event.clientY);
        if (scroller) {
          event.preventDefault();
          scroller.scrollTop += wheelDeltaY(event, scroller);
        }
        return;
      }
      // Pointer is over the app itself: let normal scrolling happen, but stop a
      // transient card from opening under a moving pointer.
      hoverSuppressUntilRef.current = performance.now() + SCROLL_HOVER_SUPPRESS_MS;
      if (current && !current.pinned) closeHover();
      else clearOpenTimer();
    };
    window.addEventListener('wheel', onWheel, { passive: false, capture: true });
    return () => window.removeEventListener('wheel', onWheel, true);
  }, [closeHover]);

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
          senseiConfigured={settings.aiConfigured}
          onToggleSave={onToggleSave}
          onClose={closeHover}
          onKeepOpen={handleCardKeepOpen}
          onScheduleClose={handleCardLeave}
          onPin={pinHover}
          onOpenKanji={(character) => setKanjiChar(character)}
          ttsSalt={`${settings.ttsModel}|${settings.ttsSpeaker}|${settings.ttsSpeed}`}
          notify={notify}
          onOpenSettings={onOpenSettings}
        />
      );
    }
  }

  const SourceIcon = session.source === 'screen' ? Monitor : session.captureInfo ? PenLine : ClipboardPaste;
  const sourceLabel =
    session.source === 'screen' ? 'From your screen' : session.captureInfo ? 'Edited capture' : 'Pasted text';
  const hasPinned = !!hover?.pinned;

  const handleCopyPassage = () => {
    void window.miyo.copyText(session.tokenized.text);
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
                            aria-label={`${token.surface}, ${effective.posLabel}. Open word card.`}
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
              That’s the whole selection. Click a sentence row in Sensei to open its breakdown.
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
          <div className="reading-foot-hint">Hover a word · click to pin its card</div>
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
      {kanjiChar && <KanjiModal character={kanjiChar} onClose={() => setKanjiChar(null)} />}
    </div>
  );
}
