import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookMarked,
  BookOpen,
  ExternalLink,
  Lightbulb,
  Search,
  SearchX,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { SavedWord } from '../lib/storage';
import { metaForCategory } from '../lib/pos';
import { useHistoryState, useNavController } from '../lib/navigation';
import { Modal } from './Modal';
import { KanjiModal } from './KanjiModal';
import { StudyPanel } from './StudyPanel';

interface LibraryModalProps {
  words: SavedWord[];
  onRemove: (id: string) => void;
  onClose: () => void;
  senseiConfigured: boolean;
  onOpenSettings: (tab?: 'sensei') => void;
}

type LibraryView = 'details' | 'study';

function formatDate(timestamp: number): string {
  try {
    return new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' }).format(
      new Date(timestamp),
    );
  } catch {
    return '';
  }
}

function sourceLabel(word: SavedWord): string {
  return word.source === 'screen' ? 'Captured from screen' : 'From pasted text';
}

export function LibraryModal({
  words,
  onRemove,
  onClose,
  senseiConfigured,
  onOpenSettings,
}: LibraryModalProps) {
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(words[0]?.id ?? null);
  const [kanjiChar, setKanjiChar] = useState<string | null>(null);
  const detailRef = useRef<HTMLElement>(null);
  const {
    value: view,
    push: pushView,
    back: viewBack,
    forward: viewForward,
    reset: resetView,
  } = useHistoryState<LibraryView>('details');

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return words;
    return words.filter((word) =>
      [word.word, word.reading, word.romaji, word.gloss, word.posLabel, ...word.meanings]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(needle),
    );
  }, [words, query]);

  const selected =
    filtered.find((word) => word.id === selectedId) || filtered[0] || null;

  const studyMeanings = useMemo(() => {
    if (!selected) return [];
    return Array.from(
      new Set(
        [selected.gloss, ...selected.meanings]
          .filter((value): value is string => typeof value === 'string' && value.trim().length > 0)
          .map((value) => value.trim()),
      ),
    );
  }, [selected]);

  useEffect(() => {
    if (detailRef.current) detailRef.current.scrollTop = 0;
  }, [view, selected?.id]);

  useNavController(true, {
    back: () => {
      if (!viewBack()) onClose();
      return true;
    },
    forward: () => viewForward(),
  });

  const handleRemove = () => {
    if (!selected) return;
    onRemove(selected.id);
    setSelectedId(null);
    setKanjiChar(null);
    resetView('details');
  };

  const openJisho = () => {
    if (!selected) return;
    const url = selected.jishoUrl || `https://jisho.org/search/${encodeURIComponent(selected.word)}`;
    void window.miyo.openExternal(url);
  };

  const posMeta = selected ? metaForCategory(selected.category) : null;
  const dictionaryMeanings = selected
    ? selected.gloss && selected.meanings[0] === selected.gloss
      ? selected.meanings.slice(1)
      : selected.meanings
    : [];

  return (
    <>
      <Modal
        onClose={onClose}
        width="xl"
        className={`library-modal ${words.length === 0 ? 'is-empty' : ''}`}
        ariaLabel="Vocabulary library"
      >
        <div className="modal-head">
          <div className="modal-head-copy">
            <div className="modal-head-icon">
              <BookMarked size={18} />
            </div>
            <div>
              <h2 className="modal-title">Library</h2>
              <p className="modal-sub">
                {words.length === 0
                  ? 'Words you save will gather here.'
                  : `${words.length} saved ${words.length === 1 ? 'word' : 'words'} · your personal vocabulary garden`}
              </p>
            </div>
          </div>
          <button type="button" className="icon-btn modal-close" onClick={onClose} aria-label="Close library">
            <X size={18} />
          </button>
        </div>

        {words.length === 0 ? (
          <div className="library-empty">
            <div className="library-empty-orb">
              <BookMarked size={28} strokeWidth={1.7} />
            </div>
            <span className="overline">Nothing saved yet</span>
            <h3>A place for words worth keeping</h3>
            <p>
              While reading, hover any word and choose <strong>Save word</strong>. It will wait for you here with
              its reading, meanings, the sentence you found it in, and any note Sensei gave you.
            </p>
            <button type="button" className="btn btn-primary" onClick={onClose}>
              Back to reading
            </button>
          </div>
        ) : (
          <div className="library-body">
            <aside className="library-side">
              <div className="library-search">
                <Search size={14} />
                <input
                  type="text"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search saved words"
                  aria-label="Search saved words"
                  spellCheck={false}
                />
                {query && (
                  <button
                    type="button"
                    className="library-search-clear"
                    onClick={() => setQuery('')}
                    aria-label="Clear search"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>
              <div className="library-list scroll-thin">
                {filtered.map((word) => (
                  <button
                    type="button"
                    key={word.id}
                    className={`library-item ${selected?.id === word.id ? 'is-active' : ''}`}
                    onClick={() => setSelectedId(word.id)}
                  >
                    <span className="library-item-jp jp">{word.word}</span>
                    <span className="library-item-reading jp-sans">
                      {word.reading}
                      {word.romaji ? ` · ${word.romaji}` : ''}
                    </span>
                    <span className="library-item-preview">
                      {word.gloss || word.meanings[0] || word.posLabel}
                    </span>
                  </button>
                ))}
                {filtered.length === 0 && (
                  <div className="library-list-empty">
                    No saved words match “{query.trim()}”.
                    <button type="button" className="link-btn" onClick={() => setQuery('')}>
                      Clear search
                    </button>
                  </div>
                )}
              </div>
            </aside>

            <section className="library-detail scroll-thin" ref={detailRef}>
              {selected ? (
                <>
                  <div className="library-view-tabs" role="tablist" aria-label="Word views">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={view === 'details'}
                      className={`library-view-tab ${view === 'details' ? 'is-active' : ''}`}
                      onClick={() => pushView('details')}
                    >
                      <BookOpen size={13} />
                      Details
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={view === 'study'}
                      className={`library-view-tab ${view === 'study' ? 'is-active' : ''}`}
                      onClick={() => pushView('study')}
                    >
                      <Lightbulb size={13} />
                      Study
                    </button>
                    <span className="library-view-hint">Alt+← / Backspace to go back · Alt+→ forward</span>
                  </div>

                  <div className="library-detail-head">
                    <div className="library-word-block">
                      <div className="library-word-row">
                        <h3 className="library-word jp">{selected.word}</h3>
                        {posMeta && (
                          <span
                            className="chip library-pos-chip"
                            style={{ color: posMeta.color, background: posMeta.soft }}
                          >
                            {selected.posLabel}
                          </span>
                        )}
                        {selected.jlpt[0] && <span className="chip library-jlpt-chip">JLPT {selected.jlpt[0]}</span>}
                      </div>
                      <div className="library-reading">
                        <span className="jp-sans">{selected.reading}</span>
                        {selected.romaji && <span> · {selected.romaji}</span>}
                      </div>
                    </div>
                    <div className="library-detail-actions">
                      <button type="button" className="btn btn-secondary btn-sm" onClick={openJisho}>
                        Jisho
                        <ExternalLink size={12} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn library-remove-btn"
                        onClick={handleRemove}
                        aria-label={`Remove ${selected.word} from library`}
                        title="Remove from library"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>

                  <div className="library-meta-row">
                    <span>Saved {formatDate(selected.savedAt)}</span>
                    <i />
                    <span>{sourceLabel(selected)}</span>
                  </div>

                  {view === 'study' ? (
                    <div className="library-study">
                      <div className="library-study-intro">
                        <span className="overline">Standalone study</span>
                        <p>
                          Mnemonics, usage, examples and kanji for this word — built from the word itself, not the
                          passage where you found it. Your own mnemonics stay on this PC.
                        </p>
                      </div>
                      <StudyPanel
                        key={`${selected.id}-${selected.word}|${selected.reading}`}
                        word={selected.word}
                        reading={selected.reading}
                        romaji={selected.romaji}
                        posLabel={selected.posLabel}
                        meanings={studyMeanings}
                        senseiConfigured={senseiConfigured}
                        onOpenSettings={() => onOpenSettings('sensei')}
                        onOpenKanji={(character) => setKanjiChar(character)}
                        variant="page"
                      />
                    </div>
                  ) : (
                    <>
                      {selected.gloss && (
                        <div className="library-context-card">
                          <div className="library-section-label">
                            <Sparkles size={12} />
                            In this sentence
                          </div>
                          <p className="library-gloss">{selected.gloss}</p>
                          {selected.note && <p className="library-note">{selected.note}</p>}
                        </div>
                      )}

                      {(selected.gloss ? dictionaryMeanings.length > 0 : selected.meanings.length > 0) && (
                        <div className="library-section">
                          <h4>{selected.gloss ? 'Also means' : 'Meaning'}</h4>
                          <ol className="library-meanings">
                            {(selected.gloss ? dictionaryMeanings : selected.meanings)
                              .slice(0, 8)
                              .map((meaning, index) => (
                                <li key={index}>
                                  <span>{index + 1}</span>
                                  <p>{meaning}</p>
                                </li>
                              ))}
                          </ol>
                        </div>
                      )}

                      {selected.note && !selected.gloss && (
                        <div className="library-section">
                          <h4>Sensei’s note</h4>
                          <p className="library-note">{selected.note}</p>
                        </div>
                      )}

                      {selected.context && (
                        <div className="library-section">
                          <h4>From your reading</h4>
                          <div className="library-context-quote">
                            <p className="jp">{selected.context}</p>
                            {selected.contextTranslation && (
                              <p className="library-context-en">{selected.contextTranslation}</p>
                            )}
                          </div>
                        </div>
                      )}

                      <div className="library-detail-foot">
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm library-remove-link"
                          onClick={handleRemove}
                        >
                          <Trash2 size={13} />
                          Remove from library
                        </button>
                      </div>
                    </>
                  )}
                </>
              ) : (
                <div className="library-no-select">
                  <SearchX size={26} strokeWidth={1.6} />
                  <h4>No saved word matches that search</h4>
                  <p>Try a different reading, meaning, or clear the search.</p>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setQuery('')}>
                    Clear search
                  </button>
                </div>
              )}
            </section>
          </div>
        )}
      </Modal>
      {kanjiChar && (
        <KanjiModal
          character={kanjiChar}
          senseiConfigured={senseiConfigured}
          onOpenSettings={() => onOpenSettings('sensei')}
          onClose={() => setKanjiChar(null)}
        />
      )}
    </>
  );
}
