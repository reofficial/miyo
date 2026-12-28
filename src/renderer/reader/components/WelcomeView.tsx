import {
  AlertTriangle,
  ArrowRight,
  Bookmark,
  ChevronRight,
  ClipboardPaste,
  History,
  ScanText,
  ShieldCheck,
  Sparkles,
  Volume2,
} from 'lucide-react';
import type { OcrStatus, PublicSettings } from '@shared/types';
import type { LastSessionData } from '../hooks/useReadingSession';
import type { SettingsTab } from '../types';
import { compactHotkey, spokenHotkey } from '../lib/hotkey';
import { CloverMark } from '../../shared/CloverMark';

interface WelcomeViewProps {
  settings: PublicSettings;
  ocrStatus: OcrStatus;
  lastSession: LastSessionData | null;
  busy: 'sample' | 'resume' | null;
  onSample: () => void;
  onResume: () => void;
  onPaste: () => void;
  onCapture: () => void;
  onSettings: (tab?: SettingsTab) => void;
}

interface DemoToken {
  text: string;
  pos?: 'noun' | 'verb' | 'particle' | 'adverb' | 'conjunction';
  active?: boolean;
}

const DEMO_SENTENCES: DemoToken[][] = [
  [
    { text: '今日', pos: 'noun' },
    { text: 'は', pos: 'particle' },
    { text: 'ちょっと', pos: 'adverb' },
    { text: '疲れた', pos: 'verb' },
    { text: '。' },
  ],
  [
    { text: 'でも', pos: 'conjunction' },
    { text: '、' },
    { text: '推し', pos: 'noun' },
    { text: 'の', pos: 'particle' },
    { text: '新曲', pos: 'noun' },
    { text: 'を', pos: 'particle' },
    { text: '聴いたら', pos: 'verb' },
    { text: '元気', pos: 'noun' },
    { text: 'が', pos: 'particle' },
    { text: '出た', pos: 'verb' },
    { text: '！' },
  ],
  [
    { text: '明日', pos: 'noun' },
    { text: 'も', pos: 'particle' },
    { text: '頑張ろう', pos: 'verb', active: true },
    { text: '。' },
  ],
];

function Keycaps({ accelerator }: { accelerator: string }) {
  const parts = compactHotkey(accelerator).split('+').filter(Boolean);
  return (
    <span className="keycaps" aria-label={spokenHotkey(accelerator)}>
      {parts.map((part, index) => (
        <span className="keycap-wrap" key={`${part}-${index}`}>
          {index > 0 && <span className="keycap-plus">+</span>}
          <kbd className="keycap">{part}</kbd>
        </span>
      ))}
    </span>
  );
}

export function WelcomeView({
  settings,
  ocrStatus,
  lastSession,
  busy,
  onSample,
  onResume,
  onPaste,
  onCapture,
  onSettings,
}: WelcomeViewProps) {
  const senseiOn = settings.aiConfigured;
  const ocrOn = ocrStatus.available && ocrStatus.japaneseAvailable;
  const voiceOn = !!settings.ttsModel;
  const hotkey = settings.hotkey;
  const hotkeyFallback = settings.hotkeyFallback;
  const resumeSnippet = lastSession
    ? lastSession.text.replace(/\s+/g, ' ').slice(0, 22) + (lastSession.text.length > 22 ? '…' : '')
    : '';

  return (
    <div className="welcome scroll-thin">
      <section className="welcome-copy">
        <div className="overline welcome-overline">
          <span className="overline-rule" />
          見読 — Japanese reader
        </div>

        <h1 className="welcome-title">
          See Japanese?
          <br />
          <em>Read Japanese.</em>
        </h1>

        <p className="welcome-lead">
          Point Miyo at any Japanese on your screen — a game line, a manga panel, a post, a menu. Hover a
          word for its meaning, click it to pin the card, click a sentence to have Sensei unpack the grammar,
          slang and nuance, study kanji with stroke order, or hear it with a local voice.
        </p>

        <div className="welcome-actions">
          <button type="button" className="btn btn-primary btn-lg" onClick={onSample} disabled={busy !== null}>
            {busy === 'sample' ? <span className="spinner" /> : <Sparkles size={16} />}
            Try a sample passage
            {busy !== 'sample' && <ArrowRight size={15} />}
          </button>
          <button type="button" className="btn btn-secondary btn-lg" onClick={onPaste} disabled={busy !== null}>
            <ClipboardPaste size={15} />
            Paste text
          </button>
          {lastSession && (
            <button
              type="button"
              className="btn btn-ghost resume-link"
              onClick={onResume}
              disabled={busy !== null}
              title={lastSession.text.slice(0, 120)}
            >
              {busy === 'resume' ? <span className="spinner" /> : <History size={14} />}
              Resume last reading
              <span className="resume-snippet">{resumeSnippet}</span>
            </button>
          )}
        </div>

        <div className={`hotkey-band ${!hotkey || hotkeyFallback ? 'has-note' : ''}`}>
          {hotkey ? (
            <Keycaps accelerator={hotkey} />
          ) : (
            <span className="hotkey-missing">
              <AlertTriangle size={18} />
            </span>
          )}
          <div className="hotkey-copy">
            <strong>{hotkey ? 'Select Japanese anywhere' : 'Global shortcut unavailable'}</strong>
            <span>
              {hotkey
                ? 'Drag over a word, sentence, or whole paragraph.'
                : `Use the Capture button, or choose a different shortcut for ${compactHotkey(settings.hotkeyRequested) || 'capture'} in Settings.`}
            </span>
          </div>
          {hotkey && (
            <button
              type="button"
              className="btn btn-ghost hotkey-try"
              onClick={onCapture}
              disabled={!ocrOn}
              title={ocrOn ? 'Start a screen capture' : 'Japanese OCR is not available yet'}
            >
              Try it
              <ArrowRight size={13} />
            </button>
          )}
        </div>

        {hotkeyFallback && hotkey && (
          <div className="welcome-note is-warn">
            <AlertTriangle size={13} />
            <span>
              {compactHotkey(settings.hotkeyRequested)} is already taken by another app. Miyo is using{' '}
              <strong>{spokenHotkey(hotkey)}</strong> instead. You can change it in Settings → Capture &amp;
              OCR.
            </span>
          </div>
        )}
        {!hotkey && (
          <div className="welcome-note is-error">
            <AlertTriangle size={13} />
            <span>
              No global shortcut could be registered. Use the Capture button in the title bar (or the tray
              menu).
            </span>
          </div>
        )}

        <div className="welcome-status">
          <button
            type="button"
            className={`status-chip ${senseiOn ? 'is-on' : 'is-off'}`}
            onClick={() => onSettings('sensei')}
          >
            <span className="status-dot" />
            <Sparkles size={13} />
            <span className="status-chip-title">Sensei {senseiOn ? 'online' : 'offline'}</span>
            <span className="status-chip-detail">
              {senseiOn ? 'translations & nuance ready' : 'add an AI key'}
            </span>
            <ChevronRight size={13} />
          </button>
          <button
            type="button"
            className={`status-chip ${ocrOn ? 'is-ok' : 'is-error'}`}
            onClick={() => onSettings('capture')}
          >
            <span className="status-dot" />
            <ScanText size={13} />
            <span className="status-chip-title">
              Japanese OCR {ocrOn ? 'ready' : 'not available'}
            </span>
            {!ocrOn ? (
              <span className="status-chip-detail">how to fix</span>
            ) : (
              <span className="status-chip-detail">
                {ocrStatus.localEngineAvailable ? 'local model' : 'Windows OCR'}
              </span>
            )}
            <ChevronRight size={13} />
          </button>
          <button
            type="button"
            className={`status-chip ${voiceOn ? 'is-ok' : 'is-off'}`}
            onClick={() => onSettings('voice')}
          >
            <span className="status-dot" />
            <Volume2 size={13} />
            <span className="status-chip-title">Local voice {voiceOn ? 'ready' : 'not set up'}</span>
            {!voiceOn && <span className="status-chip-detail">add a voice</span>}
            <ChevronRight size={13} />
          </button>
        </div>

        <div className="welcome-foot">
          <ShieldCheck size={14} />
          <span>
            Screenshots, OCR, kanji, voice and your own mnemonics stay on your PC. Looked-up words go to Jisho;
            passages, sentences and study-sheet words or kanji go to your AI provider only while Sensei is on;
            voice models come from Hugging Face only when you install one.
          </span>
        </div>
      </section>

      <aside className="welcome-visual" aria-hidden="true">
        <div className="visual-sun" />
        <CloverMark className="visual-clover" />
        <span className="visual-glyph">見読</span>
        <svg className="visual-waves" viewBox="0 0 480 220" preserveAspectRatio="xMidYMax slice">
          <defs>
            <pattern id="miyo-seigaiha" width="52" height="26" patternUnits="userSpaceOnUse">
              <g fill="none" stroke="currentColor" strokeWidth="1">
                <circle cx="26" cy="26" r="25" />
                <circle cx="26" cy="26" r="18" />
                <circle cx="26" cy="26" r="11" />
                <circle cx="26" cy="26" r="4" />
                <circle cx="0" cy="13" r="25" />
                <circle cx="52" cy="13" r="25" />
                <circle cx="0" cy="39" r="25" />
                <circle cx="52" cy="39" r="25" />
                <circle cx="26" cy="52" r="25" />
              </g>
            </pattern>
          </defs>
          <rect width="480" height="220" fill="url(#miyo-seigaiha)" />
        </svg>

        <div className="demo-page">
          <div className="demo-page-head">
            <span className="overline">From your screen</span>
            <span className="demo-stats">3 sentences · 20 words</span>
          </div>
          <p className="demo-jp">
            {DEMO_SENTENCES.map((sentence, sIdx) => (
              <span key={sIdx} className={`demo-sentence ${sIdx === 2 ? 'is-selected' : ''}`}>
                {sentence.map((token, tIdx) => (
                  <span
                    key={tIdx}
                    className={`demo-tok ${token.pos ? `pos-${token.pos}` : ''} ${token.pos ? 'has-dot' : ''} ${
                      token.active ? 'is-active' : ''
                    }`}
                  >
                    {token.text}
                  </span>
                ))}
              </span>
            ))}
          </p>
        </div>

        <div className="demo-card word-demo">
          <div className="demo-card-top">
            <span className="chip demo-pos-chip">Verb · volitional</span>
            <span className="demo-save">
              <Bookmark size={14} />
            </span>
          </div>
          <div className="demo-word">頑張ろう</div>
          <div className="demo-reading">
            がんばろう <span>· ganbarou</span>
          </div>
          <div className="demo-divider" />
          <div className="demo-context">
            <span className="demo-context-label">In this sentence</span>
            <span>“Let’s give it our best again tomorrow.”</span>
          </div>
          <div className="demo-note">
            <Sparkles size={12} />
            <span>The volitional form of 頑張る — a warm pep talk to yourself.</span>
          </div>
          <div className="demo-dict">
            <span className="demo-dict-label">Dictionary</span>
            <span>to do one’s best; to persevere; to try hard</span>
          </div>
        </div>

        <div className="demo-floating-label">
          <Sparkles size={12} />
          Hover a word. Sensei fills in the nuance.
        </div>
      </aside>
    </div>
  );
}
