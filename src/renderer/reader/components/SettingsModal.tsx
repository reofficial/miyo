import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  Eye,
  EyeOff,
  Info,
  KeyRound,
  Languages,
  MonitorUp,
  Palette,
  Pin,
  Power,
  RefreshCw,
  Rocket,
  ScanText,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  SunMoon,
  Timer,
  Type,
  X,
} from 'lucide-react';
import type { OcrStatus, PublicSettings, SettingsPatch } from '@shared/types';
import { HOVER_DELAY_PRESETS, THEME_PRESETS, type ReaderPrefs, type TextSize } from '../lib/storage';
import type { SettingsTab } from '../types';
import { cleanError } from '../lib/errors';
import { compactHotkey, spokenHotkey } from '../lib/hotkey';
import { Seal } from './Seal';
import { Modal } from './Modal';

interface SettingsModalProps {
  initialTab?: SettingsTab;
  settings: PublicSettings;
  ocrStatus: OcrStatus;
  version: string;
  isPackaged: boolean;
  prefs: ReaderPrefs;
  onPrefsChange: (patch: Partial<ReaderPrefs>) => void;
  onSettingsChanged: (settings: PublicSettings) => void;
  onClose: () => void;
}

type TestState = { status: 'idle' | 'testing' | 'ok' | 'error'; message?: string };

const TABS: Array<{ id: SettingsTab; label: string; icon: typeof Sparkles }> = [
  { id: 'sensei', label: 'Sensei', icon: Sparkles },
  { id: 'reading', label: 'Reading', icon: BookOpen },
  { id: 'capture', label: 'Capture & OCR', icon: ScanText },
  { id: 'about', label: 'About', icon: Info },
];

function Keycaps({ accelerator }: { accelerator: string }) {
  const parts = compactHotkey(accelerator).split('+').filter(Boolean);
  if (!parts.length) return null;
  return (
    <span className="keycaps">
      {parts.map((part, index) => (
        <span className="keycap-wrap" key={`${part}-${index}`}>
          {index > 0 && <span className="keycap-plus">+</span>}
          <kbd className="keycap">{part}</kbd>
        </span>
      ))}
    </span>
  );
}

function Switch({
  checked,
  onChange,
  label,
  disabled = false,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      className="switch"
      onClick={() => onChange(!checked)}
    />
  );
}

function openExternal(url: string): void {
  void window.miyo.openExternal(url);
}

export function SettingsModal({
  initialTab,
  settings,
  ocrStatus,
  version,
  isPackaged,
  prefs,
  onPrefsChange,
  onSettingsChanged,
  onClose,
}: SettingsModalProps) {
  const [tab, setTab] = useState<SettingsTab>(initialTab ?? 'sensei');
  const [keyInput, setKeyInput] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [baseUrl, setBaseUrl] = useState(settings.baseUrl);
  const [model, setModel] = useState(settings.model);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [busy, setBusy] = useState<'save' | 'test' | 'clear' | null>(null);
  const [testState, setTestState] = useState<TestState>({ status: 'idle' });
  const [notice, setNotice] = useState('');
  const [formError, setFormError] = useState('');
  const activeTheme = THEME_PRESETS.find((preset) => preset.id === prefs.theme) ?? THEME_PRESETS[0];

  useEffect(() => {
    setTab(initialTab ?? 'sensei');
  }, [initialTab]);

  useEffect(() => {
    setBaseUrl(settings.baseUrl);
    setModel(settings.model);
  }, [settings.baseUrl, settings.model]);

  useEffect(() => {
    if (settings.baseUrl !== 'https://api.deepseek.com' || settings.model !== 'deepseek-chat') {
      setAdvancedOpen(true);
    }
  }, [settings.baseUrl, settings.model]);

  const normalizingDirty =
    keyInput.trim().length > 0 ||
    baseUrl.trim() !== settings.baseUrl ||
    model.trim() !== settings.model;

  const persistConnection = async (): Promise<PublicSettings> => {
    let next = settings;
    if (keyInput.trim()) {
      next = await window.miyo.setApiKey(keyInput.trim());
    }
    const patch: SettingsPatch = {};
    if (baseUrl.trim() !== next.baseUrl) patch.baseUrl = baseUrl.trim();
    if (model.trim() !== next.model) patch.model = model.trim();
    if (Object.keys(patch).length) {
      next = await window.miyo.updateSettings(patch);
    }
    onSettingsChanged(next);
    setBaseUrl(next.baseUrl);
    setModel(next.model);
    setKeyInput('');
    return next;
  };

  const handleSave = async () => {
    if (busy) return;
    setBusy('save');
    setFormError('');
    setNotice('');
    try {
      await persistConnection();
      setNotice('Saved');
      setTestState({ status: 'idle' });
    } catch (error) {
      setFormError(cleanError(error, 'Could not save those settings.'));
    } finally {
      setBusy(null);
    }
  };

  const handleTest = async () => {
    if (busy) return;
    setBusy('test');
    setFormError('');
    setNotice('');
    setTestState({ status: 'testing', message: 'Saving and testing the connection…' });
    try {
      await persistConnection();
      setTestState({ status: 'testing', message: 'Talking to DeepSeek…' });
      const result = await window.miyo.testDeepSeek();
      if (result.ok) {
        setTestState({
          status: 'ok',
          message: `${result.message}${result.latencyMs ? ` (${(result.latencyMs / 1000).toFixed(1)}s)` : ''}`,
        });
      } else {
        setTestState({ status: 'error', message: result.message });
      }
    } catch (error) {
      setTestState({ status: 'error', message: cleanError(error, 'Could not test the connection.') });
    } finally {
      setBusy(null);
    }
  };

  const handleClear = async () => {
    if (busy) return;
    setBusy('clear');
    setFormError('');
    setNotice('');
    setTestState({ status: 'idle' });
    try {
      const next = await window.miyo.clearApiKey();
      onSettingsChanged(next);
      setKeyInput('');
      setNotice(next.hasApiKey ? 'Stored key removed — using the environment key.' : 'Stored key removed.');
    } catch (error) {
      setFormError(cleanError(error, 'Could not remove the stored key.'));
    } finally {
      setBusy(null);
    }
  };

  const applyPatch = async (patch: SettingsPatch) => {
    setFormError('');
    try {
      const next = await window.miyo.updateSettings(patch);
      onSettingsChanged(next);
    } catch (error) {
      setFormError(cleanError(error, 'Could not update that setting.'));
    }
  };

  const keyPlaceholder = settings.hasApiKey
    ? settings.apiKeySource === 'env'
      ? 'Using DEEPSEEK_API_KEY from your environment — enter a key to override'
      : `Saved ${settings.apiKeyHint} — enter a new key to replace`
    : 'sk-…';

  const hotkey = settings.hotkey;
  const hotkeyLabel = spokenHotkey(hotkey);
  const japaneseOcr = ocrStatus.available && ocrStatus.japaneseAvailable;

  const formErrorBlock = formError ? (
    <div className="settings-form-error" role="alert">
      <AlertTriangle size={14} />
      <span>{formError}</span>
    </div>
  ) : null;

  return (
    <Modal onClose={onClose} width="xl" className="settings-modal" ariaLabel="Miyo settings">
      <div className="modal-head">
        <div className="modal-head-copy">
          <div className="modal-head-icon">
            <SlidersHorizontal size={18} />
          </div>
          <div>
            <h2 className="modal-title">Settings</h2>
            <p className="modal-sub">Tune Sensei, reading comfort, and capture.</p>
          </div>
        </div>
        <button type="button" className="icon-btn modal-close" onClick={onClose} aria-label="Close settings">
          <X size={18} />
        </button>
      </div>

      <div className="settings-body">
        <nav className="settings-nav" aria-label="Settings sections">
          {TABS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                className={`settings-nav-item ${tab === item.id ? 'is-active' : ''}`}
                onClick={() => setTab(item.id)}
                aria-current={tab === item.id ? 'page' : undefined}
              >
                <Icon size={15} strokeWidth={1.9} />
                {item.label}
                {item.id === 'sensei' && !settings.hasApiKey && <span className="settings-nav-dot" />}
              </button>
            );
          })}
          <div className="settings-nav-foot">
            <ShieldCheck size={14} />
            <span>Local-first OCR. Your key stays encrypted on this PC.</span>
          </div>
        </nav>

        <div className="settings-content scroll-thin">
          {formErrorBlock}

          {tab === 'sensei' && (
            <div className="settings-tab">
              <div className="settings-tab-head">
                <h3>Sensei</h3>
                <p>Contextual translations, grammar and nuance are powered by DeepSeek using your own API key.</p>
              </div>

              <div className={`provider-card ${settings.hasApiKey ? 'is-online' : 'is-offline'}`}>
                <div className="provider-icon">
                  {settings.hasApiKey ? <Sparkles size={18} /> : <KeyRound size={18} />}
                </div>
                <div className="provider-copy">
                  <div className="provider-title-row">
                    <strong>{settings.hasApiKey ? 'Sensei is ready' : 'Sensei is offline'}</strong>
                    <span className={`status-pill ${settings.hasApiKey ? 'is-on' : 'is-off'}`}>
                      <span className="status-dot" />
                      {settings.hasApiKey ? 'Key saved' : 'No key'}
                    </span>
                  </div>
                  <p>
                    {settings.hasApiKey
                      ? settings.apiKeySource === 'env'
                        ? 'Using the DEEPSEEK_API_KEY from your environment.'
                        : `Using ${settings.model} · key ${settings.apiKeyHint} stored securely for this Windows account.`
                      : 'Add a key to unlock passage translations, sentence breakdowns, slang and tone notes.'}
                  </p>
                </div>
              </div>

              <form
                className="settings-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  void handleSave();
                }}
              >
                <label className="field-label" htmlFor="deepseek-key">
                  DeepSeek API key
                </label>
                <div className="input-group">
                  <input
                    id="deepseek-key"
                    className="text-input"
                    type={showKey ? 'text' : 'password'}
                    value={keyInput}
                    onChange={(event) => {
                      setKeyInput(event.target.value);
                      setNotice('');
                      setTestState({ status: 'idle' });
                    }}
                    placeholder={keyPlaceholder}
                    spellCheck={false}
                    autoComplete="off"
                    autoCapitalize="off"
                  />
                  <button
                    type="button"
                    className="input-affix"
                    onClick={() => setShowKey((value) => !value)}
                    aria-label={showKey ? 'Hide API key' : 'Show API key'}
                    title={showKey ? 'Hide API key' : 'Show API key'}
                  >
                    {showKey ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
                <div className="field-hint-row">
                  <span>
                    Your key is sent only to {settings.baseUrl.replace(/^https?:\/\//, '')} and stored encrypted on
                    this PC.
                  </span>
                  <button
                    type="button"
                    className="link-btn"
                    onClick={() => openExternal('https://platform.deepseek.com/api_keys')}
                  >
                    Get a key
                    <ExternalLink size={11} />
                  </button>
                </div>

                <div className="settings-actions">
                  <button
                    type="submit"
                    className="btn btn-primary btn-sm"
                    disabled={busy !== null || (!normalizingDirty && !settings.hasApiKey)}
                  >
                    {busy === 'save' ? <span className="spinner" /> : <CheckCircle2 size={14} />}
                    Save changes
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => void handleTest()}
                    disabled={busy !== null}
                  >
                    {busy === 'test' ? <span className="spinner" /> : <RefreshCw size={13} />}
                    Test connection
                  </button>
                  {settings.apiKeySource === 'stored' && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm settings-clear-btn"
                      onClick={() => void handleClear()}
                      disabled={busy !== null}
                    >
                      {busy === 'clear' ? <span className="spinner" /> : null}
                      Clear stored key
                    </button>
                  )}
                  {notice && <span className="settings-save-note">{notice}</span>}
                </div>
              </form>

              {testState.status !== 'idle' && (
                <div
                  className={`test-result ${
                    testState.status === 'ok'
                      ? 'is-ok'
                      : testState.status === 'error'
                        ? 'is-error'
                        : 'is-testing'
                  }`}
                  role="status"
                >
                  {testState.status === 'ok' && <CheckCircle2 size={15} />}
                  {testState.status === 'error' && <AlertTriangle size={15} />}
                  {testState.status === 'testing' && <span className="spinner" />}
                  <span>{testState.message}</span>
                </div>
              )}

              <div className="callout is-info settings-privacy">
                <ShieldCheck size={15} />
                <span>
                  Screenshots and OCR never leave your PC. When Sensei analyses a passage, that text is sent to
                  DeepSeek with your key. Words you hover are looked up on jisho.org. Nothing else is collected.
                </span>
              </div>

              <div className={`settings-advanced ${advancedOpen ? 'is-open' : ''}`}>
                <button
                  type="button"
                  className="settings-advanced-toggle"
                  onClick={() => setAdvancedOpen((value) => !value)}
                  aria-expanded={advancedOpen}
                >
                  <ChevronDown size={14} />
                  Advanced connection
                  <span>OpenAI-compatible endpoints &amp; model</span>
                </button>
                {advancedOpen && (
                  <div className="settings-advanced-body">
                    <div className="advanced-field">
                      <label className="field-label" htmlFor="base-url">
                        Base URL
                      </label>
                      <input
                        id="base-url"
                        className="text-input"
                        type="text"
                        value={baseUrl}
                        onChange={(event) => {
                          setBaseUrl(event.target.value);
                          setNotice('');
                        }}
                        placeholder="https://api.deepseek.com"
                        spellCheck={false}
                      />
                      <div className="field-hint">
                        Default is https://api.deepseek.com. Miyo appends /chat/completions.
                      </div>
                    </div>
                    <div className="advanced-field">
                      <label className="field-label" htmlFor="model-name">
                        Model
                      </label>
                      <input
                        id="model-name"
                        className="text-input"
                        type="text"
                        value={model}
                        onChange={(event) => {
                          setModel(event.target.value);
                          setNotice('');
                        }}
                        placeholder="deepseek-chat"
                        spellCheck={false}
                      />
                      <div className="field-hint">
                        deepseek-chat is recommended. Use a model that supports JSON output.
                      </div>
                    </div>
                    {settings.hasApiKey && settings.apiKeySource === 'env' && (
                      <div className="field-hint">
                        The environment variable DEEPSEEK_API_KEY is currently providing the key. Saving a key
                        above will override it.
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'reading' && (
            <div className="settings-tab">
              <div className="settings-tab-head">
                <h3>Reading</h3>
                <p>Make the reading pane feel right for your eyes.</p>
              </div>

              <div className="theme-block">
                <div className="setting-copy">
                  <div className="setting-title-row">
                    <SunMoon size={14} />
                    <span className="setting-title">Theme</span>
                  </div>
                  <div className="setting-desc">
                    {activeTheme.description} Changes apply instantly and are remembered on this PC.
                  </div>
                </div>
                <div className="theme-picker" role="group" aria-label="Colour theme">
                  {THEME_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      className={`theme-option ${prefs.theme === preset.id ? 'is-active' : ''}`}
                      onClick={() => onPrefsChange({ theme: preset.id })}
                      aria-pressed={prefs.theme === preset.id}
                      aria-label={`${preset.label} theme — ${preset.tone}`}
                      title={preset.description}
                    >
                      <span className="theme-preview" data-theme-preview={preset.id} aria-hidden="true">
                        <span className="theme-preview-bar" />
                        <span className="theme-preview-bar is-short" />
                        <span className="theme-preview-dot" />
                      </span>
                      <span className="theme-option-meta">
                        <span className="theme-option-name">{preset.label}</span>
                        <span className="theme-option-tone">{preset.tone}</span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="setting-row">
                <div className="setting-copy">
                  <div className="setting-title-row">
                    <Type size={14} />
                    <span className="setting-title">Text size</span>
                  </div>
                  <div className="setting-desc">Size of the Japanese text in the reading pane.</div>
                </div>
                <div className="segmented" role="group" aria-label="Reading text size">
                  {(
                    [
                      ['sm', 'Small'],
                      ['md', 'Standard'],
                      ['lg', 'Large'],
                    ] as Array<[TextSize, string]>
                  ).map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      className={prefs.textSize === value ? 'is-active' : ''}
                      onClick={() => onPrefsChange({ textSize: value })}
                      aria-pressed={prefs.textSize === value}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="setting-row">
                <div className="setting-copy">
                  <div className="setting-title-row">
                    <Timer size={14} />
                    <span className="setting-title">Word card delay</span>
                  </div>
                  <div className="setting-desc">
                    How long to hover before a word card opens. Clicking a word still opens it instantly.
                    Currently {prefs.hoverDelayMs} ms.
                  </div>
                </div>
                <div className="segmented" role="group" aria-label="Word card hover delay">
                  {HOVER_DELAY_PRESETS.map(({ ms, label }) => (
                    <button
                      key={ms}
                      type="button"
                      className={prefs.hoverDelayMs === ms ? 'is-active' : ''}
                      onClick={() => onPrefsChange({ hoverDelayMs: ms })}
                      aria-pressed={prefs.hoverDelayMs === ms}
                      aria-label={`${label} (${ms} ms)`}
                      title={`${ms} ms`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="setting-row">
                <div className="setting-copy">
                  <div className="setting-title-row">
                    <Palette size={14} />
                    <span className="setting-title">Colour-code parts of speech</span>
                  </div>
                  <div className="setting-desc">
                    Add fine coloured underlines under nouns, verbs, particles and other word types. The legend
                    at the bottom of the reading pane shows the counts.
                  </div>
                </div>
                <Switch
                  checked={prefs.colorize}
                  onChange={(next) => onPrefsChange({ colorize: next })}
                  label="Colour-code parts of speech"
                />
              </div>

              <div className="setting-row">
                <div className="setting-copy">
                  <div className="setting-title-row">
                    <Pin size={14} />
                    <span className="setting-title">Always keep Miyo on top</span>
                  </div>
                  <div className="setting-desc">
                    Keep the reader floating above your game or browser so it stays within reach. You can also
                    hide it to the tray at any time.
                  </div>
                </div>
                <Switch
                  checked={settings.alwaysOnTop}
                  onChange={(next) => void applyPatch({ alwaysOnTop: next })}
                  label="Always keep Miyo on top"
                />
              </div>

              <div className="reading-sample">
                <span className="overline">Preview</span>
                <p className={`reading-sample-jp reading-sample-${prefs.textSize}`}>
                  日本語を、<span className="sample-underline noun">楽しく</span>
                  <span className="sample-underline verb">読もう</span>。
                </p>
                <span className="reading-sample-caption">
                  Medium is the default. Part-of-speech colours look like this.
                </span>
              </div>
            </div>
          )}

          {tab === 'capture' && (
            <div className="settings-tab">
              <div className="settings-tab-head">
                <h3>Capture &amp; OCR</h3>
                <p>Miyo reads text straight off your screen using the OCR engine built into Windows.</p>
              </div>

              <div className="capture-card">
                <div className="capture-card-left">
                  <span className="overline">Capture shortcut</span>
                  {hotkey ? (
                    <Keycaps accelerator={hotkey} />
                  ) : (
                    <span className="capture-missing-shortcut">No shortcut registered</span>
                  )}
                </div>
                <div className="capture-card-right">
                  <p>
                    {hotkey ? (
                      <>
                        Press <strong>{hotkeyLabel}</strong> anywhere, drag over Japanese text, then let go.
                      </>
                    ) : (
                      <>
                        Use the <strong>Capture</strong> button in the title bar or the tray menu.
                      </>
                    )}
                  </p>
                  <span className="capture-card-hint">
                    Press it again while selecting, or press Esc, to cancel.
                  </span>
                </div>
              </div>

              {settings.hotkeyFallback && hotkey && (
                <div className="callout is-warn settings-callout">
                  <AlertTriangle size={15} />
                  <span>
                    Alt+J is being used by another app, so Miyo registered <strong>{hotkeyLabel}</strong>{' '}
                    instead. Close or reconfigure the app holding Alt+J, then restart Miyo to get it back.
                  </span>
                </div>
              )}
              {!hotkey && (
                <div className="callout is-error settings-callout">
                  <AlertTriangle size={15} />
                  <span>
                    Miyo could not register any global shortcut. Another app may be holding Alt+J, Ctrl+Alt+J
                    and Ctrl+Shift+J. Use the Capture button, or close the conflicting app and restart Miyo.
                  </span>
                </div>
              )}

              <div className="ocr-card">
                <div className="ocr-card-head">
                  <div className={`ocr-icon ${japaneseOcr ? 'is-ok' : 'is-error'}`}>
                    <Languages size={18} />
                  </div>
                  <div className="ocr-copy">
                    <div className="ocr-title-row">
                      <strong>Japanese OCR</strong>
                      <span className={`status-pill ${japaneseOcr ? 'is-on' : 'is-error'}`}>
                        <span className="status-dot" />
                        {japaneseOcr ? 'Ready' : 'Not available'}
                      </span>
                    </div>
                    <p>
                      {japaneseOcr
                        ? 'Windows OCR can recognise Japanese on this PC. Text stays local and is read in well under a second.'
                        : ocrStatus.error ||
                          'The Japanese OCR language feature is not installed. Add 日本語 in Windows language settings, then restart Miyo.'}
                    </p>
                  </div>
                </div>
                {japaneseOcr && ocrStatus.languages.length > 0 && (
                  <div className="ocr-langs">
                    <span>Installed OCR languages</span>
                    <div className="ocr-lang-list">
                      {ocrStatus.languages.map((tag) => (
                        <span className="ocr-lang-chip" key={tag}>
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
                {!japaneseOcr && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm ocr-fix-btn"
                    onClick={() => void window.miyo.openLanguageSettings()}
                  >
                    <ExternalLink size={13} />
                    Open Windows language settings
                  </button>
                )}
                <div className="ocr-tips">
                  <strong>For the cleanest reads</strong>
                  <ul>
                    <li>Select just the text, with a little breathing room around it.</li>
                    <li>Small text is automatically upscaled before OCR — select a line or two for the sharpest result.</li>
                    <li>Use borderless windowed mode for games so the overlay can appear over them.</li>
                    <li>Vertical text works too — columns are read right-to-left. In manga, select one speech bubble at a time for the cleanest read.</li>
                  </ul>
                </div>
              </div>

              <div className="settings-toggle-block">
                <div className="setting-row">
                  <div className="setting-copy">
                    <div className="setting-title-row">
                      <Rocket size={14} />
                      <span className="setting-title">Launch Miyo when Windows starts</span>
                    </div>
                    <div className="setting-desc">
                      {isPackaged
                        ? 'Miyo waits quietly in the tray so Alt+J is ready whenever you need it.'
                        : 'Available in the installed app. During development, Windows login items are left untouched.'}
                    </div>
                  </div>
                  <Switch
                    checked={settings.launchAtLogin}
                    onChange={(next) => void applyPatch({ launchAtLogin: next })}
                    label="Launch Miyo when Windows starts"
                    disabled={!isPackaged}
                  />
                </div>
                <div className="setting-row">
                  <div className="setting-copy">
                    <div className="setting-title-row">
                      <MonitorUp size={14} />
                      <span className="setting-title">Start in the system tray</span>
                    </div>
                    <div className="setting-desc">
                      Open Miyo without popping the window up. The tray icon and your global shortcut still work.
                    </div>
                  </div>
                  <Switch
                    checked={settings.startInTray}
                    onChange={(next) => void applyPatch({ startInTray: next })}
                    label="Start in the system tray"
                  />
                </div>
              </div>
            </div>
          )}

          {tab === 'about' && (
            <div className="settings-tab about-tab">
              <div className="about-hero">
                <Seal size="xl" />
                <div>
                  <div className="about-name-row">
                    <h3>Miyo</h3>
                    <span className="about-version">v{version}</span>
                  </div>
                  <p className="about-tagline">見読 — see it. read it.</p>
                </div>
              </div>
              <p className="about-desc">
                Miyo is a floating Japanese reading companion for anything on your screen. Select a word, a
                sentence, or a whole paragraph — hover words for meanings, then click a sentence to let Sensei
                unpack the grammar, slang and nuance. The name is a small{' '}
                <span className="jp-nowrap">見る</span> (see) + <span className="jp-nowrap">読む</span> (read)
                wordplay.
              </p>
              <p className="about-credit-note">
                Name and clover-halo mark are an original homage to Miyo from Blue Archive. Not affiliated with
                NEXON Games; no official artwork is used.
              </p>

              <div className="about-section">
                <h4>Shortcuts &amp; gestures</h4>
                <ul className="about-list about-shortcuts">
                  <li>
                    <span>
                      <kbd>{compactHotkey(hotkey) || 'Capture'}</kbd>
                    </span>
                    <span>Open the capture overlay from any app</span>
                  </li>
                  <li>
                    <span>
                      <kbd>Esc</kbd>
                    </span>
                    <span>Cancel capture or close a word card</span>
                  </li>
                  <li>
                    <span>
                      <kbd>Hover</kbd>
                    </span>
                    <span>Show a word’s meaning and reading</span>
                  </li>
                  <li>
                    <span>
                      <kbd>Click</kbd>
                    </span>
                    <span>Pin the card and open Sensei’s sentence breakdown</span>
                  </li>
                </ul>
              </div>

              <div className="about-section">
                <h4>Built with</h4>
                <ul className="about-credits">
                  <li>
                    <span className="credit-name">Windows OCR</span>
                    <span>Local Japanese text recognition</span>
                  </li>
                  <li>
                    <span className="credit-name">Kuromoji</span>
                    <span>Japanese word segmentation</span>
                  </li>
                  <li>
                    <span className="credit-name">Jisho.org · JMdict</span>
                    <span>Dictionary definitions and readings</span>
                  </li>
                  <li>
                    <span className="credit-name">DeepSeek</span>
                    <span>Sensei’s contextual explanations (optional, your key)</span>
                  </li>
                </ul>
                <div className="about-links">
                  <button type="button" className="link-btn" onClick={() => openExternal('https://jisho.org')}>
                    Jisho.org
                    <ExternalLink size={11} />
                  </button>
                  <button
                    type="button"
                    className="link-btn"
                    onClick={() => openExternal('https://platform.deepseek.com')}
                  >
                    DeepSeek Platform
                    <ExternalLink size={11} />
                  </button>
                </div>
              </div>

              <div className="about-footer-row">
                <p className="about-foot">
                  Your screenshot, OCR text, library and settings stay on this computer. DeepSeek only receives
                  the passage text Sensei is asked to analyse.
                </p>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm about-quit"
                  onClick={() => void window.miyo.quitApp()}
                  title="Quit Miyo completely. The global shortcut stops until you reopen it."
                >
                  <Power size={13} />
                  Quit Miyo
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
