import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, ArrowRight, ClipboardPaste, PenLine, X } from 'lucide-react';
import { Modal } from './Modal';

interface TextInputModalProps {
  mode: 'paste' | 'edit';
  initialText: string;
  imageDataUrl?: string;
  onSubmit: (text: string) => Promise<{ ok: boolean; error?: string }>;
  onClose: () => void;
}

const PLACEHOLDER =
  '日本語のテキストをここに貼り付けてください。\n\nたとえば、ゲームのセリフやウェブサイトの一文など。';

export function TextInputModal({ mode, initialText, imageDataUrl, onSubmit, onClose }: TextInputModalProps) {
  const [text, setText] = useState(initialText);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const isEdit = mode === 'edit';
  const hasImage = isEdit && !!imageDataUrl;
  const trimmed = text.trim();
  const changed = !isEdit || trimmed !== initialText.trim();

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const el = textareaRef.current;
      if (!el) return;
      el.focus();
      const end = el.value.length;
      el.setSelectionRange(end, end);
    }, 60);
    return () => window.clearTimeout(timer);
  }, []);

  const submit = async () => {
    if (busy) return;
    if (!trimmed) {
      setError('Add some Japanese text first.');
      textareaRef.current?.focus();
      return;
    }
    if (isEdit && !changed) return;
    setBusy(true);
    setError('');
    try {
      const result = await onSubmit(trimmed);
      if (!result.ok) {
        setError(result.error || 'Could not open that text. Try again.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open that text. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      onClose={onClose}
      width={hasImage ? 'lg' : 'md'}
      className="text-modal"
      closeOnBackdrop={false}
      ariaLabel={isEdit ? 'Edit reading text' : 'Paste Japanese text'}
    >
      <div className="modal-head">
        <div className="modal-head-copy">
          <div className="modal-head-icon">
            {isEdit ? <PenLine size={18} /> : <ClipboardPaste size={18} />}
          </div>
          <div>
            <h2 className="modal-title">{isEdit ? 'Edit the text' : 'Paste Japanese text'}</h2>
            <p className="modal-sub">
              {isEdit
                ? 'Fix any OCR slips, then let Sensei read it again.'
                : 'Paste a sentence, a paragraph, or a whole page from anywhere.'}
            </p>
          </div>
        </div>
        <button type="button" className="icon-btn modal-close" onClick={onClose} aria-label="Close">
          <X size={18} />
        </button>
      </div>

      <div className={`text-modal-body ${hasImage ? 'has-image' : ''}`}>
        {hasImage && (
          <div className="text-reference">
            <div className="text-reference-head">
              <span className="overline">Original capture</span>
            </div>
            <div className="text-reference-image">
              <img src={imageDataUrl} alt="Original captured selection" draggable={false} />
            </div>
            <p>Check your selection against the text on the right.</p>
          </div>
        )}

        <form
          className="text-editor"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <label className="field-label" htmlFor="text-input-area">
            {isEdit ? 'Passage text' : 'Japanese text'}
          </label>
          <textarea
            id="text-input-area"
            ref={textareaRef}
            className="text-area text-editor-area jp"
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              if (error) setError('');
            }}
            onKeyDown={(event) => {
              if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
                event.preventDefault();
                void submit();
              }
            }}
            placeholder={isEdit ? '' : PLACEHOLDER}
            spellCheck={false}
            rows={hasImage ? 10 : 8}
          />
          {error && (
            <div className="text-editor-error" role="alert">
              <AlertTriangle size={14} />
              <span>{error}</span>
            </div>
          )}
          <div className="text-editor-foot">
            <div className="text-editor-meta">
              <span>{trimmed.length.toLocaleString()} characters</span>
              <span className="text-editor-dot" />
              <span>
                <kbd>Ctrl</kbd> + <kbd>Enter</kbd> to {isEdit ? 'update' : 'open'}
              </span>
            </div>
            <div className="text-editor-actions">
              <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={busy || !trimmed || (isEdit && !changed)}
              >
                {busy ? <span className="spinner" /> : <ArrowRight size={15} />}
                {isEdit ? 'Update reading' : 'Open reading'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </Modal>
  );
}
