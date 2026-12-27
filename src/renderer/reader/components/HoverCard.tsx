import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowUpRight,
  Bookmark,
  BookmarkCheck,
  Copy,
  MoveHorizontal,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  Highlight,
  Sentence,
  SentenceTokenNote,
  Token,
} from '@shared/types';
import { getJishoEntry, requestJisho, retryJisho, useJishoVersion } from '../lib/jishoCache';
import { getEffectiveToken } from '../lib/tokens';
import { highlightMeta } from '../lib/highlights';
import { metaForCategory } from '../lib/pos';
import { makeSavedWordId, type SavedWord } from '../lib/storage';
import {
  CARD_WIDTH_DEFAULT,
  CARD_WIDTH_MAX,
  CARD_WIDTH_MIN,
  CARD_WIDTH_STEP,
  cardScaleForWidth,
  clampCardWidth,
} from '../lib/cardSize';
import { isKanji } from '@shared/kanji-text';
import type { SettingsTab } from '../types';
import { RecallPanel } from './RecallPanel';
import { SpeakButton } from './SpeakButton';

interface HoverCardProps {
  sentence: Sentence;
  token: Token;
  note?: SentenceTokenNote;
  anchorEl: HTMLElement;
  pinned: boolean;
  detailLoading: boolean;
  highlights: Highlight[];
  contextTranslation?: string;
  sessionSource: 'screen' | 'manual';
  savedWords: SavedWord[];
  senseiConfigured: boolean;
  onToggleSave: (entry: SavedWord) => void;
  onClose: () => void;
  onKeepOpen: () => void;
  onScheduleClose: () => void;
  onPin: () => void;
  onOpenKanji: (character: string) => void;
  ttsSalt: string;
  notify: (message: string, kind?: 'success' | 'info' | 'error') => void;
  onOpenSettings: (tab?: SettingsTab) => void;
  /** Persisted card width in px; typography scales with it. */
  cardWidth: number;
  onCardWidthChange: (width: number) => void;
}

interface CardLayout {
  left: number;
  top: number;
  placement: 'below' | 'above';
  arrowLeft: number;
}

const CARD_MARGIN = 16;
const CARD_GAP = 10;

export function HoverCard({
  sentence,
  token,
  note,
  anchorEl,
  pinned,
  detailLoading,
  highlights,
  contextTranslation,
  sessionSource,
  savedWords,
  senseiConfigured,
  onToggleSave,
  onClose,
  onKeepOpen,
  onScheduleClose,
  onPin,
  onOpenKanji,
  ttsSalt,
  notify,
  onOpenSettings,
  cardWidth,
  onCardWidthChange,
}: HoverCardProps) {
  const jishoVersion = useJishoVersion();
  const effective = useMemo(() => getEffectiveToken(token, note), [token, note]);
  const posMeta = metaForCategory(effective.category);
  const term = effective.jishoTerm;
  const entry = term ? getJishoEntry(term) : undefined;
  const jishoResult = entry?.status === 'ok' ? entry.result : undefined;
  const jishoLoading = !!term && (!entry || entry.status === 'loading');
  const jishoError = entry?.status === 'error' ? entry.error : undefined;
  const senses = jishoResult?.senses.slice(0, 5) ?? [];
  const noDictionary = !!term && entry?.status === 'ok' && senses.length === 0;
  const savedId = makeSavedWordId(effective.word, effective.reading);
  const saved = savedWords.find((word) => word.id === savedId);
  // Once Sensei has a sentence-specific note for this word, the overview
  // highlight for the same expression would only repeat it.
  const visibleHighlights = note?.note ? [] : highlights;
  const hasContext = !!note?.gloss || !!note?.note || effective.corrected || visibleHighlights.length > 0;

  const cardRef = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState<CardLayout | null>(null);
  const [width, setWidth] = useState(() => clampCardWidth(cardWidth));
  const [resizing, setResizing] = useState(false);
  const widthRef = useRef(width);
  const resizeRef = useRef<{
    startX: number;
    startWidth: number;
    currentWidth: number;
    moved: boolean;
  } | null>(null);

  useEffect(() => {
    if (resizeRef.current) return;
    const next = clampCardWidth(cardWidth);
    widthRef.current = next;
    setWidth(next);
  }, [cardWidth]);

  const applyCardWidth = useCallback(
    (next: number) => {
      const clamped = clampCardWidth(next);
      widthRef.current = clamped;
      setWidth(clamped);
      onCardWidthChange(clamped);
    },
    [onCardWidthChange],
  );

  const handleResizePointerDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    // Interacting with the grip pins a transient card, so it cannot close
    // mid-drag, or vanish when a shrink/reset moves the card away from the
    // pointer. It also keeps the card open while the reader compares sizes.
    onPin();
    onKeepOpen();
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      /* pointer capture is best effort */
    }
    resizeRef.current = {
      startX: event.clientX,
      startWidth: widthRef.current,
      currentWidth: widthRef.current,
      moved: false,
    };
    setResizing(true);
  };

  const handleResizePointerMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = resizeRef.current;
    if (!drag) return;
    const dx = event.clientX - drag.startX;
    if (!drag.moved && Math.abs(dx) > 3) drag.moved = true;
    if (!drag.moved) return;
    const next = clampCardWidth(drag.startWidth + dx);
    drag.currentWidth = next;
    widthRef.current = next;
    setWidth(next);
  };

  const finishResize = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = resizeRef.current;
    if (!drag) return;
    resizeRef.current = null;
    setResizing(false);
    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    } catch {
      /* ignore */
    }
    if (drag.moved) onCardWidthChange(clampCardWidth(drag.currentWidth));
  };

  const handleResizeKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    const step = event.shiftKey ? CARD_WIDTH_STEP * 3 : CARD_WIDTH_STEP;
    let next: number | null = null;
    if (event.key === 'ArrowLeft') next = widthRef.current - step;
    else if (event.key === 'ArrowRight') next = widthRef.current + step;
    else if (event.key === 'Home') next = CARD_WIDTH_MIN;
    else if (event.key === 'End') next = CARD_WIDTH_MAX;
    if (next === null) return;
    event.preventDefault();
    event.stopPropagation();
    onPin();
    applyCardWidth(next);
  };

  useEffect(() => {
    if (term) requestJisho(term);
  }, [term]);

  const updateLayout = useCallback(() => {
    const anchor = anchorEl;
    const card = cardRef.current;
    if (!anchor || !card || !anchor.isConnected) return;
    const a = anchor.getBoundingClientRect();
    const cw = card.offsetWidth;
    const ch = card.offsetHeight;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let placement: 'below' | 'above' = 'below';
    let top = a.bottom + CARD_GAP;
    if (top + ch > vh - CARD_MARGIN) {
      const above = a.top - CARD_GAP - ch;
      if (above >= CARD_MARGIN) {
        top = above;
        placement = 'above';
      } else {
        top = Math.max(CARD_MARGIN, vh - CARD_MARGIN - ch);
      }
    }
    let left = a.left + a.width / 2 - cw / 2;
    left = Math.min(Math.max(left, CARD_MARGIN), Math.max(CARD_MARGIN, vw - cw - CARD_MARGIN));
    const arrowLeft = Math.min(Math.max(a.left + a.width / 2 - left, 24), Math.max(24, cw - 24));
    setLayout((prev) => {
      if (
        prev &&
        Math.abs(prev.left - left) < 0.5 &&
        Math.abs(prev.top - top) < 0.5 &&
        prev.placement === placement &&
        Math.abs(prev.arrowLeft - arrowLeft) < 0.5
      ) {
        return prev;
      }
      return { left, top, placement, arrowLeft };
    });
  }, [anchorEl]);

  useLayoutEffect(() => {
    updateLayout();
    const card = cardRef.current;
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => updateLayout()) : null;
    if (card && observer) observer.observe(card);
    window.addEventListener('scroll', updateLayout, true);
    window.addEventListener('resize', updateLayout);
    return () => {
      observer?.disconnect();
      window.removeEventListener('scroll', updateLayout, true);
      window.removeEventListener('resize', updateLayout);
    };
  }, [updateLayout, jishoVersion]);

  // Reposition immediately when the reader resizes the card; the ResizeObserver
  // handles later content changes and viewport reflows.
  useLayoutEffect(() => {
    updateLayout();
  }, [width, updateLayout]);

  // Re-measure when the content changes height (Jisho results, Sensei notes).
  useEffect(() => {
    updateLayout();
  }, [updateLayout, jishoVersion, note, highlights]);

  const handleSave = () => {
    const dictionaryMeanings = jishoResult?.senses.slice(0, 5).map((sense) => sense.english.join('; ')) ?? [];
    const meanings: string[] = [];
    if (note?.gloss) meanings.push(note.gloss);
    for (const meaning of dictionaryMeanings) {
      if (!meanings.includes(meaning)) meanings.push(meaning);
    }
    if (!meanings.length && effective.grammar) meanings.push(effective.grammar.summary);
    if (!meanings.length) meanings.push(effective.posLabel || 'Word');
    const entryToSave: SavedWord = {
      id: savedId,
      word: effective.word,
      reading: effective.reading,
      romaji: effective.romaji,
      posLabel: effective.posLabel,
      category: effective.category,
      jlpt: jishoResult?.jlpt ?? [],
      gloss: note?.gloss,
      meanings,
      note: note?.note || highlights[0]?.note || (effective.grammar ? `${effective.grammar.title}: ${effective.grammar.summary}` : undefined),
      context: sentence.text,
      contextTranslation,
      source: sessionSource,
      savedAt: Date.now(),
      jishoUrl: term ? `https://jisho.org/search/${encodeURIComponent(term)}` : undefined,
    };
    onToggleSave(entryToSave);
  };

  const handleCopy = () => {
    void window.miyo.copyText(effective.word);
    notify(`Copied 「${effective.word}」`, 'info');
  };

  const handleOpenJisho = () => {
    const url = jishoResult?.jishoUrl || (term ? `https://jisho.org/search/${encodeURIComponent(term)}` : '');
    if (url) void window.miyo.openExternal(url);
  };

  const recallMeanings = useMemo(() => {
    const out: string[] = [];
    const add = (value?: string) => {
      const clean = value?.trim();
      if (clean && !out.includes(clean)) out.push(clean);
    };
    add(note?.gloss);
    for (const sense of senses) add(sense.english.join('; '));
    return out;
  }, [note, senses]);

  const renderKanjiText = (text: string) =>
    Array.from(text).map((char, index) =>
      isKanji(char) ? (
        <button
          type="button"
          className="hc-kanji-link"
          key={`${char}-${index}`}
          onClick={(event) => {
            event.stopPropagation();
            onPin();
            onOpenKanji(char);
          }}
          title={`Open kanji details for ${char}`}
          aria-label={`Open kanji details for ${char}`}
        >
          {char}
        </button>
      ) : (
        <span key={`${char}-${index}`}>{char}</span>
      ),
    );

  const jlpt = jishoResult?.jlpt?.[0];
  const nearestEntry =
    jishoResult &&
    !jishoResult.matched &&
    jishoResult.word !== effective.word &&
    jishoResult.senses.length > 0;

  const card = (
    <div
      ref={cardRef}
      className={`hover-card ${layout ? 'is-ready' : ''} ${layout?.placement === 'above' ? 'is-above' : 'is-below'} ${
        pinned ? 'is-pinned' : ''
      }`}
      data-hover-card="true"
      data-card-width={Math.round(width)}
      data-resizing={resizing ? 'true' : undefined}
      role="dialog"
      aria-label={`Meaning of ${effective.word}`}
      style={{
        left: layout?.left ?? -9999,
        top: layout?.top ?? -9999,
        ['--pos-color' as string]: posMeta.color,
        ['--pos-soft' as string]: posMeta.soft,
        ['--hc-width' as string]: `${width}px`,
        ['--hc-scale' as string]: cardScaleForWidth(width),
      }}
      onMouseEnter={onKeepOpen}
      onMouseLeave={onScheduleClose}
    >
      {layout && (
        <span
          className="hc-arrow"
          style={{ left: layout.arrowLeft }}
          aria-hidden="true"
        />
      )}

      <div className="hc-head">
        <div className="hc-word-row">
          <div className="hc-word-block">
            <div className="hc-word jp">{renderKanjiText(effective.word)}</div>
            <div className="hc-reading">
              <span className="jp-sans">{effective.reading}</span>
              {effective.romaji && <span className="hc-romaji"> · {effective.romaji}</span>}
            </div>
          </div>
          <div className="hc-head-actions">
            <SpeakButton
              text={effective.surfaceWord || effective.word}
              label={`Hear ${effective.surfaceWord || effective.word}`}
              ariaLabel={`Hear ${effective.surfaceWord || effective.word} as a word`}
              cacheSalt={ttsSalt}
              onNeedsVoice={() => onOpenSettings('voice')}
              notify={notify}
            />
            <button type="button" className="icon-btn hc-close" onClick={onClose} aria-label="Close word card">
              <X size={16} strokeWidth={2} />
            </button>
          </div>
        </div>

        <div className="hc-meta">
          <span className="chip hc-pos-chip" style={{ color: posMeta.color, background: posMeta.soft }}>
            {effective.posLabel}
          </span>
          {jlpt && <span className="chip hc-jlpt-chip">JLPT {jlpt}</span>}
          {pinned && <span className="hc-pinned-tag">Pinned</span>}
        </div>

        {effective.isInflected && (
          <div className="hc-surface-line">
            <span className="hc-surface-label">In this text</span>
            <span className="jp">{renderKanjiText(effective.surfaceWord)}</span>
            <span className="hc-surface-reading">
              {effective.surfaceReading}
              {effective.surfaceRomaji ? ` · ${effective.surfaceRomaji}` : ''}
            </span>
          </div>
        )}
      </div>

      <div className="hc-body scroll-thin">
        <RecallPanel
          key={`${sentence.id}-${token.i}-${effective.word}|${effective.reading}`}
          word={effective.word}
          surface={effective.surfaceWord}
          reading={effective.reading}
          romaji={effective.romaji}
          posLabel={effective.posLabel}
          meanings={recallMeanings}
          dictionaryLoading={detailLoading}
          senseiConfigured={senseiConfigured}
          onOpenSettings={() => onOpenSettings('sensei')}
          onPin={onPin}
          onOpenKanji={onOpenKanji}
        />
        {(hasContext || detailLoading || (!note && !detailLoading)) && (
          <div className="hc-context">
            {hasContext && (
              <>
                <div className="hc-context-label">
                  <Sparkles size={11} />
                  In this sentence
                </div>
                {note?.gloss && <div className="hc-gloss">{note.gloss}</div>}
                {note?.note && <div className="hc-note">{note.note}</div>}
                {effective.corrected && <div className="hc-correction">{effective.correctionLabel}</div>}
                {visibleHighlights.map((highlight, index) => {
                  const meta = highlightMeta(highlight.type);
                  return (
                    <div className="hc-highlight" key={`${highlight.type}-${index}`}>
                      <div className="hc-highlight-head">
                        <span className="chip hc-highlight-chip" style={{ color: meta.color, background: meta.soft }}>
                          {meta.label}
                        </span>
                        {highlight.text && <span className="hc-highlight-text jp">{highlight.text}</span>}
                      </div>
                      <p>{highlight.note}</p>
                    </div>
                  );
                })}
              </>
            )}

            {detailLoading && !hasContext && (
              <div className="hc-thinking">
                <span className="spinner" />
                Sensei is reading this sentence…
              </div>
            )}

            {!hasContext && !detailLoading && (
              <div className="hc-ask">
                {senseiConfigured ? (
                  <>
                    <Sparkles size={12} />
                    Click a sentence row in Sensei to see how it explains this word in context.
                  </>
                ) : (
                  <>
                    <Sparkles size={12} />
                    <span>
                      For context and nuance,{' '}
                      <button
                        type="button"
                        className="link-btn hc-inline-link"
                        onClick={() => onOpenSettings('sensei')}
                      >
                        add an AI key
                      </button>
                      .
                    </span>
                  </>
                )}
              </div>
            )}
          </div>
        )}

        {effective.grammar && (
          <div className="hc-grammar">
            <div className="hc-section-kicker">
              {effective.grammar.kind === 'particle' ? 'Particle' : 'Ending'} · {effective.grammar.title}
            </div>
            <p className="hc-grammar-summary">{effective.grammar.summary}</p>
            <p className="hc-grammar-detail">{effective.grammar.detail}</p>
          </div>
        )}

        {term && (
          <div className="hc-dictionary">
            <div className="hc-dict-head">
              <span className="hc-section-kicker">Dictionary</span>
              <span className="hc-dict-source">Jisho · JMdict</span>
            </div>

            {jishoLoading && (
              <div className="hc-dict-loading" aria-label="Loading dictionary entry">
                <span className="skeleton hc-skel hc-skel-short" />
                <span className="skeleton hc-skel" />
                <span className="skeleton hc-skel hc-skel-mid" />
              </div>
            )}

            {jishoError && !jishoLoading && (
              <div className="hc-dict-error">
                <span>{jishoError}</span>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => retryJisho(term)}>
                  <RefreshCw size={12} />
                  Retry
                </button>
              </div>
            )}

            {jishoResult && !jishoLoading && (
              <>
                {nearestEntry && (
                  <div className="hc-dict-nearest">
                    Closest Jisho entry: <span className="jp">{jishoResult.word}</span>
                    {jishoResult.reading && jishoResult.reading !== jishoResult.word && (
                      <span> ({jishoResult.reading})</span>
                    )}
                  </div>
                )}
                {senses.length > 0 ? (
                  <ol className="hc-senses">
                    {senses.map((sense, index) => {
                      const metaParts = [...sense.partsOfSpeech, ...sense.tags].filter(Boolean);
                      return (
                        <li key={index} className="hc-sense">
                          <span className="hc-sense-num">{index + 1}</span>
                          <div className="hc-sense-copy">
                            <p>{sense.english.join('; ')}</p>
                            {(metaParts.length > 0 || sense.info) && (
                              <div className="hc-sense-meta">
                                {[...metaParts, sense.info].filter(Boolean).join(' · ')}
                              </div>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                ) : (
                  <div className="hc-dict-empty">No dictionary entry found for 「{term}」.</div>
                )}
              </>
            )}
          </div>
        )}
      </div>

      <div className="hc-foot">
        <button
          type="button"
          className={`btn btn-sm hc-save-btn ${saved ? 'is-saved' : ''}`}
          onClick={handleSave}
          aria-pressed={!!saved}
          disabled={jishoLoading}
          title={jishoLoading ? 'Waiting for the dictionary entry…' : undefined}
        >
          {saved ? <BookmarkCheck size={14} /> : <Bookmark size={14} />}
          {saved ? 'Saved' : 'Save word'}
        </button>
        <button type="button" className="btn btn-ghost btn-sm hc-action-btn" onClick={handleCopy}>
          <Copy size={13} />
          Copy
        </button>
        {term && (
          <button type="button" className="btn btn-ghost btn-sm hc-jisho-btn" onClick={handleOpenJisho}>
            Jisho
            <ArrowUpRight size={13} />
          </button>
        )}
      </div>

      <button
        type="button"
        className={`hc-resize ${resizing ? 'is-resizing' : ''}`}
        role="slider"
        aria-label="Word card size"
        aria-orientation="horizontal"
        aria-valuemin={CARD_WIDTH_MIN}
        aria-valuemax={CARD_WIDTH_MAX}
        aria-valuenow={Math.round(width)}
        aria-valuetext={`${Math.round(width)} pixels`}
        title="Drag to resize the card and its text · double-click to reset"
        onPointerDown={handleResizePointerDown}
        onPointerMove={handleResizePointerMove}
        onPointerUp={finishResize}
        onPointerCancel={finishResize}
        onDoubleClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          onPin();
          applyCardWidth(CARD_WIDTH_DEFAULT);
        }}
        onKeyDown={handleResizeKeyDown}
      >
        <MoveHorizontal size={12} aria-hidden="true" />
      </button>
      {resizing && (
        <span className="hc-resize-badge" aria-hidden="true">
          {Math.round(width)} px
        </span>
      )}
    </div>
  );

  return createPortal(card, document.body);
}
