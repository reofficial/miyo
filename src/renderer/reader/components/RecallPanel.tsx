import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Lightbulb } from 'lucide-react';
import { smoothScrollTo } from '../lib/smoothScroll';
import { StudyPanel } from './StudyPanel';

interface RecallPanelProps {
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
  onPin: () => void;
  onOpenKanji: (character: string) => void;
}

/**
 * Card trigger for the standalone study panel. Opening it pins the word card;
 * the panel itself never reads sentence context.
 */
export function RecallPanel({
  word,
  surface,
  reading,
  romaji,
  posLabel,
  meanings,
  senseiConfigured,
  dictionaryLoading = false,
  onOpenSettings,
  onPin,
  onOpenKanji,
}: RecallPanelProps) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const toggle = () => {
    if (open) {
      setOpen(false);
      return;
    }
    setOpen(true);
    onPin();
  };

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => {
      const body = triggerRef.current?.closest<HTMLElement>('.hc-body');
      if (body) smoothScrollTo(body, 0);
    }, 30);
    return () => window.clearTimeout(timer);
  }, [open]);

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
          <em>Standalone mnemonics &amp; kanji</em>
        </span>
        {open ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
      </button>

      {open && (
        <div className="hc-recall-body">
          <StudyPanel
            word={word}
            surface={surface}
            reading={reading}
            romaji={romaji}
            posLabel={posLabel}
            meanings={meanings}
            senseiConfigured={senseiConfigured}
            dictionaryLoading={dictionaryLoading}
            onOpenSettings={onOpenSettings}
            onOpenKanji={onOpenKanji}
            variant="card"
          />
        </div>
      )}
    </div>
  );
}
