import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Lightbulb,
  X,
} from 'lucide-react';
import type { KanjiDetail, KanjiInfo } from '@shared/types';
import { isKanji } from '@shared/kanji-text';
import { loadKanji } from '../lib/kanjiCache';
import {
  NAV_BACK_HINT,
  NAV_FORWARD_HINT,
  useNavController,
} from '../lib/navigation';
import { Modal } from './Modal';
import { KanjiStrokePlayer } from './KanjiStrokePlayer';
import { StudyPanel } from './StudyPanel';

interface KanjiModalProps {
  character: string;
  senseiConfigured: boolean;
  onOpenSettings: () => void;
  onClose: () => void;
}

function gradeLabel(grade: number | null): string | null {
  if (grade === null || grade === undefined) return null;
  if (grade >= 1 && grade <= 6) return `Grade ${grade}`;
  if (grade === 8) return 'Jōyō';
  if (grade === 9 || grade === 10) return 'Jinmeiyō';
  return null;
}

/**
 * KANJIDIC2 still carries the legacy four-level JLPT scale (1 = hardest).
 * Map it to the familiar N-scale, noting that old level 3 spans N4/N5.
 */
const JLPT_LABELS: Record<number, string> = {
  1: 'JLPT N1',
  2: 'JLPT N2',
  3: 'JLPT N4',
  4: 'JLPT N5',
};

function jlptLabel(jlpt: number | null): string | null {
  if (jlpt === null || jlpt === undefined) return null;
  return JLPT_LABELS[jlpt] ?? null;
}

function jishoUrl(character: string): string {
  return `https://jisho.org/search/${encodeURIComponent(character)}%20%23kanji`;
}

function KanjiInfoColumn({ info }: { info: KanjiInfo }) {
  return (
    <div className="kanji-info-copy">
      <h3 className="kanji-meanings">{info.meanings.slice(0, 6).join(' · ') || 'Kanji'}</h3>
      {info.meanings.length > 6 && (
        <p className="kanji-extra-meanings">{info.meanings.slice(6).join(' · ')}</p>
      )}
      <div className="kanji-meta-chips">
        {jlptLabel(info.jlpt) && (
          <span
            className="chip kanji-meta-chip"
            title="Mapped from KANJIDIC2's legacy 4-level JLPT field; approximate."
          >
            {jlptLabel(info.jlpt)}
          </span>
        )}
        {gradeLabel(info.grade) && <span className="chip kanji-meta-chip">{gradeLabel(info.grade)}</span>}
        <span className="chip kanji-meta-chip">{info.strokes} strokes</span>
        {info.radical && <span className="chip kanji-meta-chip">Radical {info.radical}</span>}
      </div>
    </div>
  );
}

interface KanjiHistoryEntry {
  character: string;
  scrollTop: number;
}

export function KanjiModal({ character, senseiConfigured, onOpenSettings, onClose }: KanjiModalProps) {
  const [history, setHistory] = useState<KanjiHistoryEntry[]>([{ character, scrollTop: 0 }]);
  const [historyIndex, setHistoryIndex] = useState(0);
  const [recallOpen, setRecallOpen] = useState(false);
  const [detail, setDetail] = useState<KanjiDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [related, setRelated] = useState<Record<string, KanjiDetail | null>>({});
  const bodyRef = useRef<HTMLDivElement>(null);
  const pendingScrollRef = useRef<number | null>(null);

  const current = history[historyIndex]?.character ?? character;
  const canForward = historyIndex < history.length - 1;

  useEffect(() => {
    setHistory([{ character, scrollTop: 0 }]);
    setHistoryIndex(0);
    setRecallOpen(false);
    pendingScrollRef.current = null;
  }, [character]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError('');
    setDetail(null);
    setRelated({});
    void loadKanji(current).then((next) => {
      if (!alive) return;
      setDetail(next);
      if (!next) setError('This character is not in the offline kanji set yet.');
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [current]);

  // Restore the position recorded for a back/forward history entry once its
  // content is ready; fresh part clicks start at the top.
  useEffect(() => {
    if (loading || !bodyRef.current || pendingScrollRef.current === null) return;
    const target = pendingScrollRef.current;
    pendingScrollRef.current = null;
    bodyRef.current.scrollTop = target;
  }, [loading, current]);

  useEffect(() => {
    if (!detail?.info) return;
    let alive = true;
    const chars = new Set<string>();
    for (const part of detail.info.components) if (isKanji(part)) chars.add(part);
    if (detail.info.radical && isKanji(detail.info.radical)) chars.add(detail.info.radical);
    if (chars.size === 0) return;
    void Promise.all(
      Array.from(chars).map(async (part) => {
        const partDetail = await loadKanji(part);
        return [part, partDetail] as const;
      }),
    ).then((entries) => {
      if (alive) setRelated(Object.fromEntries(entries));
    });
    return () => {
      alive = false;
    };
  }, [detail]);

  const navigate = (next: string) => {
    if (next === current) return;
    setRecallOpen(false);
    const scrollTop = bodyRef.current?.scrollTop ?? 0;
    const entries = history.slice(0, historyIndex + 1).map((entry, index) =>
      index === historyIndex ? { ...entry, scrollTop } : entry,
    );
    entries.push({ character: next, scrollTop: 0 });
    pendingScrollRef.current = null;
    setHistory(entries);
    setHistoryIndex(entries.length - 1);
    setDetail(null);
    setLoading(true);
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
  };

  const goBack = (): boolean => {
    if (recallOpen) {
      setRecallOpen(false);
      return true;
    }
    if (historyIndex > 0) {
      const scrollTop = bodyRef.current?.scrollTop ?? 0;
      const entries = history.map((entry, index) =>
        index === historyIndex ? { ...entry, scrollTop } : entry,
      );
      pendingScrollRef.current = entries[historyIndex - 1].scrollTop;
      setHistory(entries);
      setHistoryIndex(historyIndex - 1);
      setDetail(null);
      setLoading(true);
      return true;
    }
    onClose();
    return true;
  };

  const goForward = (): boolean => {
    if (historyIndex >= history.length - 1) return false;
    setRecallOpen(false);
    const scrollTop = bodyRef.current?.scrollTop ?? 0;
    const entries = history.map((entry, index) =>
      index === historyIndex ? { ...entry, scrollTop } : entry,
    );
    pendingScrollRef.current = entries[historyIndex + 1].scrollTop;
    setHistory(entries);
    setHistoryIndex(historyIndex + 1);
    setDetail(null);
    setLoading(true);
    return true;
  };

  useNavController(true, { back: goBack, forward: goForward });

  const info = detail?.info ?? null;
  const strokes = detail?.strokes ?? null;
  const components = useMemo(() => info?.components.filter(Boolean) ?? [], [info]);
  const recallReading = info ? info.kun[0] || info.on[0] || current : current;
  const backLabel = recallOpen ? 'Close How to recall' : historyIndex > 0 ? 'Back to previous kanji' : 'Back';

  const openJisho = () => {
    void window.miyo.openExternal(jishoUrl(current));
  };

  const openUrl = (url: string) => {
    void window.miyo.openExternal(url);
  };

  return (
    <Modal onClose={onClose} width="xl" className="kanji-modal" ariaLabel={`Kanji details for ${current}`}>
      <div className="modal-head kanji-head">
        <div className="modal-head-copy">
          <div className="modal-nav-group" role="group" aria-label="Kanji navigation history">
            <button
              type="button"
              className="icon-btn kanji-back modal-nav-btn"
              onClick={() => goBack()}
              aria-label={backLabel}
              aria-keyshortcuts="Alt+ArrowLeft Backspace"
              title={`${backLabel} (${NAV_BACK_HINT})`}
            >
              <ArrowLeft size={17} />
            </button>
            <button
              type="button"
              className="icon-btn modal-nav-btn"
              onClick={() => goForward()}
              disabled={!canForward}
              aria-label="Forward"
              aria-keyshortcuts="Alt+ArrowRight"
              title={`Forward (${NAV_FORWARD_HINT})`}
            >
              <ArrowRight size={17} />
            </button>
          </div>
          <div>
            <h2 className="modal-title">Kanji</h2>
            <p className="modal-sub">
              Stroke order, readings, parts and recall
              {historyIndex > 0 ? ` · step ${historyIndex + 1} of ${history.length}` : ''}
            </p>
          </div>
        </div>
        <button type="button" className="icon-btn modal-close" onClick={onClose} aria-label="Close kanji details">
          <X size={18} />
        </button>
      </div>

      <div className="kanji-body scroll-thin" ref={bodyRef}>
        {loading && (
          <div className="kanji-loading" role="status" aria-label="Loading kanji details">
            <div className="kanji-loading-stage skeleton" />
            <div className="kanji-loading-copy">
              <span className="skeleton kanji-skel kanji-skel-title" />
              <span className="skeleton kanji-skel" />
              <span className="skeleton kanji-skel kanji-skel-short" />
              <span className="skeleton kanji-skel" />
            </div>
          </div>
        )}

        {!loading && !detail && (
          <div className="kanji-missing">
            <div className="kanji-missing-glyph jp">{current}</div>
            <h3>No details for this character</h3>
            <p>{error || 'This character is not in the offline kanji set yet.'}</p>
            <div className="kanji-missing-actions">
              <button type="button" className="btn btn-secondary btn-sm" onClick={openJisho}>
                <ExternalLink size={13} />
                Look it up on Jisho
              </button>
              {historyIndex > 0 && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => goBack()}>
                  <ArrowLeft size={13} />
                  Back
                </button>
              )}
            </div>
          </div>
        )}

        {!loading && detail && (
          <>
            <div className="kanji-grid">
              <section className="kanji-stroke-card" aria-label={`Stroke order for ${current}`}>
                <div className="kanji-card-head">
                  <span className="overline">Stroke order</span>
                  <span className="kanji-card-note">
                    {strokes ? `${strokes.paths.length} strokes` : 'Stroke data unavailable'}
                  </span>
                </div>
                {strokes ? (
                  <KanjiStrokePlayer
                    key={current}
                    character={current}
                    viewBox={strokes.viewBox}
                    paths={strokes.paths}
                  />
                ) : (
                  <div className="kanji-static-stage">
                    <div className="kanji-static-glyph jp">{current}</div>
                    <p>Stroke paths are not available for this character.</p>
                  </div>
                )}
                <div className="kanji-card-foot">
                  <span>Stroke paths: KanjiVG</span>
                  <span>CC BY-SA 3.0</span>
                </div>
              </section>

              <section className="kanji-info" aria-label={`Readings and details for ${current}`}>
                <div className="kanji-hero">
                  <div className="kanji-hero-glyph jp" aria-hidden="true">
                    {current}
                  </div>
                  {info ? (
                    <KanjiInfoColumn info={info} />
                  ) : (
                    <div className="kanji-info-copy">
                      <h3 className="kanji-meanings">{current}</h3>
                      <p className="kanji-extra-meanings">Readings and meanings are not available offline for this character.</p>
                    </div>
                  )}
                </div>

                {info && (
                  <section
                    className={`kanji-recall ${recallOpen ? 'is-open' : ''}`}
                    aria-label={`How to recall ${current}`}
                  >
                    <button
                      type="button"
                      className="kanji-recall-trigger"
                      onClick={() => setRecallOpen((open) => !open)}
                      aria-expanded={recallOpen}
                      aria-controls="kanji-recall-body"
                    >
                      <span className="kanji-recall-icon">
                        <Lightbulb size={16} />
                      </span>
                      <span className="kanji-recall-copy">
                        <strong>How to recall</strong>
                        <em>Mnemonics for {current}, reading tips &amp; your own notes</em>
                      </span>
                      {recallOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                    </button>
                    {recallOpen && (
                      <div className="kanji-recall-body" id="kanji-recall-body">
                        <StudyPanel
                          key={current}
                          mode="kanji"
                          variant="page"
                          word={current}
                          surface={current}
                          reading={recallReading}
                          posLabel="Kanji"
                          meanings={info.meanings}
                          senseiConfigured={senseiConfigured}
                          onOpenSettings={onOpenSettings}
                          onOpenKanji={() => undefined}
                        />
                      </div>
                    )}
                  </section>
                )}

                {info && (info.on.length > 0 || info.kun.length > 0) && (
                  <div className="kanji-section">
                    <h4 className="kanji-section-title">Readings</h4>
                    <div className="kanji-readings">
                      {info.on.length > 0 && (
                        <div className="kanji-reading-block">
                          <span className="kanji-reading-label">On’yomi</span>
                          <div className="kanji-reading-chips">
                            {info.on.map((reading) => (
                              <span className="kanji-reading-chip jp-sans" key={`on-${reading}`}>
                                {reading}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                      {info.kun.length > 0 && (
                        <div className="kanji-reading-block">
                          <span className="kanji-reading-label">Kun’yomi</span>
                          <div className="kanji-reading-chips">
                            {info.kun.map((reading) => (
                              <span className="kanji-reading-chip jp-sans" key={`kun-${reading}`}>
                                {reading}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {components.length > 0 && (
                  <div className="kanji-section">
                    <h4 className="kanji-section-title">Parts</h4>
                    <div className="kanji-parts">
                      {components.map((part) => {
                        const partInfo = related[part]?.info;
                        const partMeaning = partInfo?.meanings[0];
                        // Only offer navigation where we actually have data;
                        // a few KRADFILE component shapes are not indexed.
                        const clickable = isKanji(part) && !!related[part];
                        const content = (
                          <>
                            <span className="kanji-part-char jp">{part}</span>
                            {partMeaning && <span className="kanji-part-meaning">{partMeaning}</span>}
                          </>
                        );
                        return clickable ? (
                          <button
                            type="button"
                            className="kanji-part-chip"
                            key={`part-${part}`}
                            onClick={() => navigate(part)}
                            title={partMeaning ? `${part} — ${partMeaning}. Open kanji details.` : `Open ${part}`}
                          >
                            {content}
                          </button>
                        ) : (
                          <span className="kanji-part-chip is-static" key={`part-${part}`}>
                            {content}
                          </span>
                        );
                      })}
                    </div>
                    <p className="kanji-section-hint">
                      Components are a memory aid, not a claim about historical etymology.
                    </p>
                  </div>
                )}

                {info && info.examples.length > 0 && (
                  <div className="kanji-section">
                    <h4 className="kanji-section-title">Words using {current}</h4>
                    <ul className="kanji-examples">
                      {info.examples.map((example) => (
                        <li className="kanji-example" key={`${example.word}-${example.reading}`}>
                          <span className="kanji-example-word jp">{example.word}</span>
                          <span className="kanji-example-reading jp-sans">
                            {example.reading}
                            {example.common && <span className="kanji-example-common">Common</span>}
                          </span>
                          <span className="kanji-example-meaning">{example.meaning}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="kanji-info-actions">
                  <button type="button" className="btn btn-ghost btn-sm" onClick={openJisho}>
                    <ExternalLink size={13} />
                    More on Jisho
                  </button>
                </div>
              </section>
            </div>
            <div className="kanji-attribution">
              Kanji data:{' '}
              <button
                type="button"
                className="kanji-attr-link"
                onClick={() => openUrl('https://kanjivg.tagaini.net/')}
              >
                KanjiVG
              </button>{' '}
              (CC BY-SA 3.0) ·{' '}
              <button
                type="button"
                className="kanji-attr-link"
                onClick={() => openUrl('https://www.edrdg.org/edrdg/licence.html')}
              >
                KANJIDIC2, KRADFILE &amp; JMdict example words
              </button>{' '}
              (EDRDG, CC BY-SA 4.0). Stroke counts follow KanjiVG when available. JLPT levels are mapped from
              KANJIDIC2’s legacy 4-level scale and are approximate. Memory hooks are creative aids, not
              etymology.
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
