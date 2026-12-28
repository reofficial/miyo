import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ClipboardPaste, Copy, Monitor, PenLine } from 'lucide-react';
import type { PassageOverview, PublicSettings, SentenceDetail, SentenceTokenNote } from '@shared/types';
import type { OverviewState, Session } from '../hooks/useReadingSession';
import { DEFAULT_HOVER_DELAY_MS, type ReaderPrefs, type SavedWord } from '../lib/storage';
import type { SettingsTab } from '../types';
import { getEffectiveToken } from '../lib/tokens';
import { LEGEND_ORDER, POS_META } from '../lib/pos';
import {
  SCROLL_ACTIVITY_EVENT,
  findScrollableAncestor,
  normalizeWheelDeltaY,
  smoothScrollBy,
  smoothScrollTarget,
  type ScrollActivityDetail,
} from '../lib/smoothScroll';
import { useNavController } from '../lib/navigation';
import { HoverCard } from './HoverCard';
import { KanjiModal } from './KanjiModal';
import { SenseiPanel } from './SenseiPanel';
import { SpeakButton } from './SpeakButton';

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
  onCardWidthChange: (width: number) => void;
  notify: (message: string, kind?: 'success' | 'info' | 'error') => void;
}

interface HoverState {
  sentenceIndex: number;
  tokenIndex: number;
  anchorEl: HTMLElement;
  pinned: boolean;
}

const CLOSE_DELAY = 230;
/** After a wheel tick or glide, don't let hover cards pop open while the page is still moving. */
const SCROLL_HOVER_SUPPRESS_MS = 220;

/** Find the scroll container behind an open hover card at a screen point. */
function scrollableUnder(
  card: HTMLElement,
  x: number,
  y: number,
  deltaY: number,
): HTMLElement | null {
  for (const element of document.elementsFromPoint(x, y)) {
    if (element === card || card.contains(element)) continue;
    const scroller = findScrollableAncestor(element, deltaY);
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
  onCardWidthChange,
  notify,
}: ReaderViewProps) {
  const [hover, setHover] = useState<HoverState | null>(null);
  const [kanjiChar, setKanjiChar] = useState<string | null>(null);
  const hoverRef = useRef<HoverState | null>(null);
  const openTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const hoverSuppressUntilRef = useRef(0);
  /** When the current suppression window was armed (wheel tick or glide end). */
  const suppressArmedAtRef = useRef(0);
  /** Last real pointer motion; hover events caused by scrolling have none. */
  const pointerMoveAtRef = useRef(0);
  /** Last real pointer position (only actual movement updates it). */
  const pointerPosRef = useRef({ x: 0, y: 0 });
  /** Coordinates of the hover event currently being dispatched. */
  const hoverEventPosRef = useRef({ x: 0, y: 0 });
  /** Content containers (not hover-card bodies) with a glide in flight. */
  const contentScrollersRef = useRef<Set<HTMLElement>>(new Set());
  /** Browser-like history for sentence breakdowns (overview is the root). */
  const sentenceNavRef = useRef<{ entries: number[]; index: number }>({ entries: [], index: -1 });
  const sentenceNavPendingRef = useRef(false);

  // True while a wheel-driven glide is moving content that contains `el` (or
  // any content, when no element is given). Scoping to the token's own scroller
  // means a Sensei glide never blocks a reading-pane word (or vice versa), and
  // programmatic resets stay silent so they never suppress hover at all.
  const isContentGliding = (el?: HTMLElement | null) => {
    for (const scroller of contentScrollersRef.current) {
      if (!scroller.isConnected) contentScrollersRef.current.delete(scroller);
    }
    if (contentScrollersRef.current.size === 0) return false;
    if (!el) return true;
    for (const scroller of contentScrollersRef.current) {
      if (scroller.contains(el)) return true;
    }
    return false;
  };

  const armHoverSuppression = () => {
    const now = performance.now();
    hoverSuppressUntilRef.current = now + SCROLL_HOVER_SUPPRESS_MS;
    suppressArmedAtRef.current = now;
  };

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
    // Content gliding under the pointer must never pop a card open mid-scroll.
    if (isContentGliding(el)) return;
    const now = performance.now();
    if (now < hoverSuppressUntilRef.current) {
      // Wheel ticks and the end of a glide arm suppression so tokens sliding
      // under a resting cursor stay quiet. A real pointer move means the reader
      // is deliberately aiming at this word, so let it through. Chromium can
      // dispatch the mouseover for a move before the matching pointermove, so
      // also compare the hover event's coordinates with the last real pointer
      // position: a scroll-induced hover lands on the same pixel, while a
      // deliberate move to the word lands somewhere new.
      const movedAfterArm = pointerMoveAtRef.current > suppressArmedAtRef.current;
      const hoverPos = hoverEventPosRef.current;
      const lastPointerPos = pointerPosRef.current;
      const movedOntoWord =
        Math.hypot(hoverPos.x - lastPointerPos.x, hoverPos.y - lastPointerPos.y) > 3;
      if (!movedAfterArm && !movedOntoWord) return;
      hoverSuppressUntilRef.current = 0;
    }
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
      // A scroll that started while the hover delay was counting down wins:
      // the word under the cursor may no longer be the one the reader aimed at.
      if (isContentGliding(el) || performance.now() < hoverSuppressUntilRef.current) return;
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

  // Track deliberate pointer motion and the coordinates of hover events so the
  // suppression a scroll leaves behind doesn't swallow a hover the reader is
  // actively aiming for: tokens sliding under a resting cursor arrive at the
  // same pixel, while moving onto a word produces a new pointer position.
  // Capture listeners on window run ahead of React's root listener, so
  // hoverEventPosRef is current when handleTokenEnter runs. Both pointerover
  // and mouseover are tracked because Chromium dispatches pointerover first,
  // and React's onMouseEnter may run before the matching pointermove.
  useEffect(() => {
    const onPointerMove = (event: PointerEvent) => {
      pointerMoveAtRef.current = performance.now();
      pointerPosRef.current = { x: event.clientX, y: event.clientY };
    };
    const onHoverEvent = (event: MouseEvent) => {
      hoverEventPosRef.current = { x: event.clientX, y: event.clientY };
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerover', onHoverEvent, { passive: true, capture: true });
    window.addEventListener('mouseover', onHoverEvent, { passive: true, capture: true });
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerover', onHoverEvent, true);
      window.removeEventListener('mouseover', onHoverEvent, true);
    };
  }, []);

  // Keep hover cards from popping open while content is still gliding. Only
  // wheel-driven glides announce through lib/smoothScroll.ts (programmatic
  // resets, e.g. Sensei's scroll-to-top, stay silent so they never suppress a
  // hover in another pane); tokens sliding under a resting pointer fire
  // mouseenter mid-glide, so suppression has to outlast the animation (plus a
  // beat for the browser's delayed hit-testing). Tall-card body scrolling is
  // ignored here: this component owns that scope, scrolling inside a card must
  // not suppress the card itself, and moving off a still-gliding card to
  // another word should open that word normally.
  useEffect(() => {
    const onScrollActivity = (event: Event) => {
      const detail = (event as CustomEvent<ScrollActivityDetail>).detail;
      if (!detail?.el || detail.el.closest('[data-hover-card]')) return;
      if (detail.active) contentScrollersRef.current.add(detail.el);
      else contentScrollersRef.current.delete(detail.el);
      if (detail.active) {
        // Keep the current window (or extend it) and remember when this glide
        // started; pointer moves from before that moment are not hover intent.
        const now = performance.now();
        hoverSuppressUntilRef.current = Math.max(
          hoverSuppressUntilRef.current,
          now + SCROLL_HOVER_SUPPRESS_MS,
        );
        suppressArmedAtRef.current = now;
      } else {
        // Glide finished: hold suppression for a beat so the browser's delayed
        // hit-testing for a resting pointer cannot open a card after the fact.
        armHoverSuppression();
      }
    };
    window.addEventListener(SCROLL_ACTIVITY_EVENT, onScrollActivity);
    return () => window.removeEventListener(SCROLL_ACTIVITY_EVENT, onScrollActivity);
  }, []);

  // Wheel handling keeps hover cards readable and the word-by-word list
  // scrollable while a card is showing. Scrolling itself is eased through
  // lib/smoothScroll.ts; this handler only decides who owns the wheel:
  // - A tall card (its .hc-body overflows) owns the wheel and glides its own
  //   content. A transient tall card stays open even at its scroll edge, so
  //   reading to the end never dismisses it by accident; move the pointer away
  //   or press Escape to close it.
  // - A short transient card has nothing to scroll, so it yields to the content
  //   behind it and dismisses (scrolling never triggers a new hover card).
  // - A pinned card scrolls its own body first, then the page behind once the
  //   card reaches its edge.
  // Edge checks use the pending animation target (not the in-flight scrollTop)
  // so rapid ticks at the end of a tall card don't misread a glide as an edge.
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
          const delta = normalizeWheelDeltaY(event, body);
          const pendingTop = smoothScrollTarget(body);
          const atTop = pendingTop <= 1;
          const atBottom = pendingTop + body.clientHeight >= body.scrollHeight - 1;
          const canScroll = (delta < 0 && !atTop) || (delta > 0 && !atBottom);
          if (canScroll) {
            event.preventDefault();
            smoothScrollBy(body, delta);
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
          const scroller = scrollableUnder(card, event.clientX, event.clientY, event.deltaY);
          if (scroller) {
            event.preventDefault();
            smoothScrollBy(scroller, normalizeWheelDeltaY(event, scroller));
          }
          armHoverSuppression();
          closeHover();
          return;
        }
        const scroller = scrollableUnder(card, event.clientX, event.clientY, event.deltaY);
        if (scroller) {
          event.preventDefault();
          smoothScrollBy(scroller, normalizeWheelDeltaY(event, scroller));
        }
        return;
      }
      // Pointer is over the app itself: the window-level smoother (installed
      // once at startup) glides the scroll container. Here we only stop a
      // transient card from opening under a moving pointer; smooth-scroll
      // activity extends the suppression until the glide settles.
      armHoverSuppression();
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

  // Sentence breakdowns behave like a small browser history: selecting a
  // sentence pushes an entry; Back returns to the previous sentence (or the
  // overview), and Forward re-opens the sentence you left. Overview is the
  // root, so Back there does nothing.
  useEffect(() => {
    sentenceNavRef.current = { entries: [], index: -1 };
    sentenceNavPendingRef.current = false;
  }, [session.id]);

  useEffect(() => {
    if (selectedSentence === null) {
      sentenceNavPendingRef.current = false;
      return;
    }
    if (sentenceNavPendingRef.current) {
      sentenceNavPendingRef.current = false;
      return;
    }
    const nav = sentenceNavRef.current;
    if (nav.entries[nav.index] === selectedSentence) return;
    nav.entries = nav.entries.slice(0, nav.index + 1);
    if (nav.entries[nav.entries.length - 1] === selectedSentence) {
      nav.index = nav.entries.length - 1;
      return;
    }
    nav.entries.push(selectedSentence);
    nav.index = nav.entries.length - 1;
  }, [selectedSentence]);

  const goSentenceBack = (): boolean => {
    if (selectedSentence === null) return false;
    const nav = sentenceNavRef.current;
    if (nav.index > 0) {
      nav.index -= 1;
      sentenceNavPendingRef.current = true;
      closeHover();
      onSelectSentence(nav.entries[nav.index]);
      return true;
    }
    closeHover();
    onClearSelection();
    return true;
  };

  const goSentenceForward = (): boolean => {
    const nav = sentenceNavRef.current;
    if (nav.entries.length === 0) return false;
    if (selectedSentence === null) {
      sentenceNavPendingRef.current = true;
      closeHover();
      onSelectSentence(nav.entries[Math.max(0, nav.index)]);
      return true;
    }
    if (nav.index < nav.entries.length - 1) {
      nav.index += 1;
      sentenceNavPendingRef.current = true;
      closeHover();
      onSelectSentence(nav.entries[nav.index]);
      return true;
    }
    return false;
  };

  // Modals and the kanji sheet own the navigation keys while they are open.
  useNavController(!modalOpen && !kanjiChar, {
    back: goSentenceBack,
    forward: goSentenceForward,
  });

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
          cardWidth={prefs.cardWidth}
          onCardWidthChange={onCardWidthChange}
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
  const ttsSalt = `${settings.ttsModel}|${settings.ttsSpeaker}|${settings.ttsSpeed}`;

  return (
    <div className={`reader-split ${sizeClass}`}>
      <section
        className="reading-pane"
        data-ocr-engine={session.captureInfo?.ocrEngine ?? (session.source === 'screen' ? 'unknown' : 'pasted')}
      >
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
              That’s the whole selection. Click a sentence to open its breakdown, or use the speaker to hear the
              whole passage.
            </span>
            <SpeakButton
              text={session.tokenized.text}
              label="Hear whole passage"
              ariaLabel="Hear the whole passage"
              variant="icon"
              cacheSalt={ttsSalt}
              onNeedsVoice={() => onOpenSettings('voice')}
              notify={notify}
              className="reading-listen"
            />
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
      {kanjiChar && (
        <KanjiModal
          character={kanjiChar}
          senseiConfigured={settings.aiConfigured}
          onOpenSettings={() => onOpenSettings('sensei')}
          onClose={() => setKanjiChar(null)}
        />
      )}
    </div>
  );
}
