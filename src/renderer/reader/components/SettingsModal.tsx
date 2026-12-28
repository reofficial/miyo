import { useEffect, useRef, useState } from 'react';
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
  Keyboard,
  Languages,
  MonitorUp,
  MoveHorizontal,
  Palette,
  Pin,
  Power,
  RefreshCw,
  Rocket,
  RotateCcw,
  ScanText,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  SunMoon,
  Timer,
  Type,
  Volume2,
  X,
} from 'lucide-react';
import type { OcrStatus, PublicSettings, SettingsPatch, UpdateState } from '@shared/types';
import { AI_PROVIDERS, CUSTOM_MODEL_VALUE, getProvider, type ProviderId } from '@shared/ai-providers';
import { DEFAULT_HOTKEY, hotkeyFromKeyEvent } from '@shared/hotkey';
import { HOVER_DELAY_PRESETS, THEME_PRESETS, type ReaderPrefs, type TextSize } from '../lib/storage';
import { CARD_WIDTH_PRESETS, cardScalePercent } from '../lib/cardSize';
import type { SettingsTab } from '../types';
import { cleanError } from '../lib/errors';
import { compactHotkey, spokenHotkey } from '../lib/hotkey';
import {
  setNavigationSuppressed,
  useHistoryState,
  useNavController,
} from '../lib/navigation';
import { Seal } from './Seal';
import { Modal } from './Modal';
import { VoiceSettings } from './VoiceSettings';

interface SettingsModalProps {
  initialTab?: SettingsTab;
  settings: PublicSettings;
  ocrStatus: OcrStatus;
  version: string;
  isPackaged: boolean;
  prefs: ReaderPrefs;
  onPrefsChange: (patch: Partial<ReaderPrefs>) => void;
  onSettingsChanged: (settings: PublicSettings) => void;
  notify?: (message: string, kind?: 'success' | 'info' | 'error') => void;
  onClose: () => void;
}

type TestState = { status: 'idle' | 'testing' | 'ok' | 'error'; message?: string };

const TABS: Array<{ id: SettingsTab; label: string; icon: typeof Sparkles }> = [
  { id: 'sensei', label: 'Sensei', icon: Sparkles },
  { id: 'voice', label: 'Voice', icon: Volume2 },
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
  notify,
  onClose,
}: SettingsModalProps) {
  const {
    value: tab,
    push: pushTab,
    back: tabBack,
    forward: tabForward,
    reset: resetTab,
  } = useHistoryState<SettingsTab>(initialTab ?? 'sensei');
  const contentRef = useRef<HTMLDivElement>(null);
  const [keyInput, setKeyInput] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [providerId, setProviderId] = useState<ProviderId>(settings.provider);
  const [baseUrl, setBaseUrl] = useState(settings.baseUrl);
  const [model, setModel] = useState(settings.model);
  const [busy, setBusy] = useState<'save' | 'test' | 'clear' | null>(null);
  const [testState, setTestState] = useState<TestState>({ status: 'idle' });
  const [notice, setNotice] = useState('');
  const [formError, setFormError] = useState('');
  const [updateState, setUpdateState] = useState<UpdateState | null>(null);
  const [recordingHotkey, setRecordingHotkey] = useState(false);
  const [hotkeyError, setHotkeyError] = useState('');
  const hotkeyRecordingRef = useRef(false);
  const activeTheme = THEME_PRESETS.find((preset) => preset.id === prefs.theme) ?? THEME_PRESETS[0];

  useEffect(
    () => () => {
      if (hotkeyRecordingRef.current) {
        hotkeyRecordingRef.current = false;
        void window.miyo.setHotkeyRecording(false);
      }
    },
    [],
  );

  useEffect(() => {
    resetTab(initialTab ?? 'sensei');
  }, [initialTab, resetTab]);

  useEffect(() => {
    if (contentRef.current) contentRef.current.scrollTop = 0;
  }, [tab]);

  useEffect(() => {
    setNavigationSuppressed(recordingHotkey);
    return () => setNavigationSuppressed(false);
  }, [recordingHotkey]);

  useNavController(true, {
    back: () => {
      if (!tabBack()) onClose();
      return true;
    },
    forward: () => tabForward(),
  });

  useEffect(() => {
    setProviderId(settings.provider);
    setBaseUrl(settings.baseUrl);
    setModel(settings.model);
  }, [settings.provider, settings.baseUrl, settings.model]);

  useEffect(() => {
    let alive = true;
    void window.miyo
      .getUpdateState()
      .then((next) => {
        if (alive) setUpdateState(next);
      })
      .catch(() => undefined);
    const off = window.miyo.onUpdateState((next) => {
      if (alive) setUpdateState(next);
    });
    return () => {
      alive = false;
      off();
    };
  }, []);

  const providerDef = getProvider(providerId);
  const settingsProvider = getProvider(settings.provider);
  const settingsProviderLabel = settings.provider === 'custom' ? 'your custom endpoint' : settingsProvider.label;
  const providerCopyName = providerId === 'custom' ? 'your AI provider' : providerDef.label;
  const isCustomProvider = providerId === 'custom';
  const modelInList = providerDef.models.some((item) => item.id === model);
  const showCustomModel = !isCustomProvider && !modelInList;
  const selectedModelOption = providerDef.models.find((item) => item.id === model);
  const savedForCurrentProvider = providerId === settings.provider;
  const endpointHost = (() => {
    try {
      return new URL(isCustomProvider ? baseUrl : providerDef.baseUrl).hostname;
    } catch {
      return '';
    }
  })();
  const modelHint = isCustomProvider
    ? 'The model ID your endpoint expects. It must support JSON object output.'
    : selectedModelOption
      ? `${selectedModelOption.note ?? 'Selected model'}. Must support JSON object output.`
      : 'Custom model IDs must support JSON object output (response_format).';

  const normalizingDirty =
    keyInput.trim().length > 0 ||
    providerId !== settings.provider ||
    baseUrl.trim() !== settings.baseUrl ||
    model.trim() !== settings.model;

  const persistConnection = async (): Promise<PublicSettings> => {
    if (isCustomProvider && !baseUrl.trim()) {
      throw new Error('Enter a base URL for your custom provider.');
    }
    if (!model.trim()) {
      throw new Error(isCustomProvider ? 'Enter a model ID for your custom provider.' : 'Choose a model for Sensei.');
    }
    let next = settings;
    const patch: SettingsPatch = {};
    if (providerId !== next.provider) patch.provider = providerId;
    if (isCustomProvider && (providerId !== next.provider || baseUrl.trim() !== next.baseUrl)) {
      patch.baseUrl = baseUrl.trim();
    }
    if (providerId !== next.provider || model.trim() !== next.model) {
      patch.model = model.trim();
    }
    // Save provider/model first so a new key is stored under the selected provider.
    if (Object.keys(patch).length) {
      next = await window.miyo.updateSettings(patch);
    }
    if (keyInput.trim()) {
      next = await window.miyo.setApiKey(keyInput.trim());
    }
    onSettingsChanged(next);
    setProviderId(next.provider);
    setBaseUrl(next.baseUrl);
    setModel(next.model);
    setKeyInput('');
    return next;
  };

  const handleProviderChange = (nextId: ProviderId) => {
    const def = getProvider(nextId);
    setProviderId(nextId);
    setBaseUrl(def.baseUrl);
    setModel(def.defaultModel);
    setNotice('');
    setFormError('');
    setTestState({ status: 'idle' });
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
      setTestState({ status: 'testing', message: `Talking to ${providerCopyName}…` });
      const result = await window.miyo.testAi();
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

  const handleCheckUpdates = async () => {
    try {
      const next = await window.miyo.checkForUpdates();
      setUpdateState(next);
    } catch (error) {
      setUpdateState((current) => ({
        status: 'error',
        currentVersion: current?.currentVersion ?? version,
        latestVersion: current?.latestVersion,
        progress: current?.progress,
        canCheck: current?.canCheck ?? false,
        message: cleanError(error, 'Could not check for updates.'),
      }));
    }
  };

  const handleInstallUpdate = async () => {
    try {
      await window.miyo.installUpdate();
    } catch (error) {
      setUpdateState((current) =>
        current
          ? {
              ...current,
              status: 'error',
              message: cleanError(error, 'Could not install the update.'),
            }
          : current,
      );
    }
  };

  const beginHotkeyRecording = async () => {
    setHotkeyError('');
    try {
      await window.miyo.setHotkeyRecording(true);
      hotkeyRecordingRef.current = true;
      setRecordingHotkey(true);
    } catch (error) {
      setHotkeyError(cleanError(error, 'Could not start shortcut recording.'));
    }
  };

  const finishHotkeyRecording = async (next?: string) => {
    hotkeyRecordingRef.current = false;
    setRecordingHotkey(false);
    if (next) {
      try {
        const updated = await window.miyo.updateSettings({ hotkey: next });
        onSettingsChanged(updated);
      } catch (error) {
        setHotkeyError(cleanError(error, 'Could not set that shortcut.'));
      }
    } else {
      setHotkeyError('');
    }
    // Restore global shortcuts (the new one if the update succeeded, otherwise
    // the previous one). This also handles cancelling with Esc.
    try {
      await window.miyo.setHotkeyRecording(false);
    } catch {
      /* registration errors are reflected in settings, not thrown here */
    }
  };

  const resetHotkey = async () => {
    setHotkeyError('');
    try {
      const updated = await window.miyo.updateSettings({ hotkey: DEFAULT_HOTKEY });
      onSettingsChanged(updated);
    } catch (error) {
      setHotkeyError(cleanError(error, 'Could not reset the shortcut.'));
    }
  };

  useEffect(() => {
    if (!recordingHotkey) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (!hotkeyRecordingRef.current) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        void finishHotkeyRecording();
        return;
      }
      if (['Control', 'Alt', 'Shift', 'Meta', 'AltGraph', 'OS', 'Dead'].includes(event.key)) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      const result = hotkeyFromKeyEvent(event);
      if (result.error) {
        setHotkeyError(result.error);
        return;
      }
      if (result.accelerator) void finishHotkeyRecording(result.accelerator);
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
    // finishHotkeyRecording is intentionally read from the current render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recordingHotkey]);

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

  const keyPlaceholder =
    savedForCurrentProvider && settings.hasApiKey
      ? settings.apiKeySource === 'env'
        ? 'Using an environment key — enter a key to override'
        : `Saved ${settings.apiKeyHint} — enter a new key to replace`
      : 'Paste your API key';

  const updater = updateState ?? { status: 'idle' as const, currentVersion: version, canCheck: false };
  let updateTitle = 'Automatic updates';
  let updateDetail =
    'Miyo checks GitHub Releases in the background and installs new versions when you restart.';
  if (updater.status === 'disabled') {
    updateDetail = updater.message ?? 'Automatic updates are enabled in the installed app.';
  } else if (updater.status === 'checking') {
    updateTitle = 'Checking for updates…';
    updateDetail = 'Looking for a newer release on GitHub.';
  } else if (updater.status === 'available' || updater.status === 'downloading') {
    updateTitle = `Downloading Miyo ${updater.latestVersion ?? ''}…`.replace('  ', ' ');
    updateDetail = `You’re on v${updater.currentVersion}. The update downloads in the background and installs when you restart.`;
  } else if (updater.status === 'not-available') {
    updateTitle = 'You’re up to date';
    updateDetail = `Miyo ${updater.currentVersion} is the latest version.`;
  } else if (updater.status === 'downloaded') {
    updateTitle = `Miyo ${updater.latestVersion ?? ''} is ready`;
    updateDetail = 'Restart Miyo to finish installing. It will also install when you quit.';
  } else if (updater.status === 'error') {
    updateTitle = 'Couldn’t check for updates';
    updateDetail = updater.message ?? 'Try again in a moment.';
  }
  const updateBusy =
    updater.status === 'checking' || updater.status === 'downloading' || updater.status === 'available';
  const showUpdateProgress =
    updater.status === 'available' || updater.status === 'downloading' || updater.status === 'downloaded';
  const updateCheckLabel =
    updater.status === 'checking'
      ? 'Checking…'
      : updater.status === 'not-available'
        ? 'Check again'
        : updater.status === 'error'
          ? 'Try again'
          : updater.status === 'downloading' || updater.status === 'available'
            ? 'Downloading…'
            : 'Check for updates';

  const hotkey = settings.hotkey;
  const hotkeyLabel = spokenHotkey(hotkey);
  const japaneseOcr = ocrStatus.available && ocrStatus.japaneseAvailable;
  const localOcr = !!ocrStatus.localEngineAvailable;
  const windowsFallback = !!ocrStatus.windowsJapaneseAvailable || (!localOcr && japaneseOcr);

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
                onClick={() => pushTab(item.id)}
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
            <span>OCR, kanji and voice run locally. Keys stay encrypted on this PC.</span>
          </div>
        </nav>

        <div className="settings-content scroll-thin" ref={contentRef}>
          {formErrorBlock}

          {tab === 'sensei' && (
            <div className="settings-tab">
              <div className="settings-tab-head">
                <h3>Sensei</h3>
                <p>
                  Contextual translations, grammar and nuance are powered by the AI provider and model you choose,
                  using your own API key.
                </p>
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
                      {settings.hasApiKey
                        ? settings.apiKeySource === 'env'
                          ? 'Env key'
                          : 'Key saved'
                        : 'No key'}
                    </span>
                  </div>
                  <p>
                    {settings.hasApiKey
                      ? settings.apiKeySource === 'env'
                        ? `Using an API key from your environment with ${settings.model} via ${settingsProviderLabel}.`
                        : `Using ${settings.model} via ${settingsProviderLabel} · key ${settings.apiKeyHint} stored securely for this Windows account.`
                      : 'Choose a provider and model, then add your API key to unlock passage translations, sentence breakdowns, slang and tone notes.'}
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
                <div className="ai-fields">
                  <div className="ai-field">
                    <label className="field-label" htmlFor="ai-provider">
                      Provider
                    </label>
                    <div className="select-wrap">
                      <select
                        id="ai-provider"
                        className="text-input select-input"
                        value={providerId}
                        onChange={(event) => handleProviderChange(event.target.value as ProviderId)}
                      >
                        {AI_PROVIDERS.map((provider) => (
                          <option key={provider.id} value={provider.id}>
                            {provider.label}
                          </option>
                        ))}
                      </select>
                      <ChevronDown size={14} aria-hidden="true" />
                    </div>
                    <div className="field-hint">
                      {providerDef.description}
                      {!isCustomProvider && ` Requests go to ${providerDef.baseUrl}/chat/completions.`}
                      {!savedForCurrentProvider && ' Save or test to switch.'}
                    </div>
                  </div>

                  {isCustomProvider && (
                    <div className="ai-field">
                      <label className="field-label" htmlFor="ai-base-url">
                        Base URL
                      </label>
                      <input
                        id="ai-base-url"
                        className="text-input"
                        type="text"
                        value={baseUrl}
                        onChange={(event) => {
                          setBaseUrl(event.target.value);
                          setNotice('');
                          setTestState({ status: 'idle' });
                        }}
                        placeholder="https://api.example.com/v1"
                        spellCheck={false}
                      />
                      <div className="field-hint">
                        Miyo appends /chat/completions and sends your key as a Bearer token. The endpoint must
                        speak the OpenAI Chat Completions API and support JSON object output.
                      </div>
                    </div>
                  )}

                  <div className="ai-field">
                    <label className="field-label" htmlFor="ai-model">
                      Model
                    </label>
                    {isCustomProvider ? (
                      <input
                        id="ai-model"
                        className="text-input"
                        type="text"
                        value={model}
                        onChange={(event) => {
                          setModel(event.target.value);
                          setNotice('');
                          setTestState({ status: 'idle' });
                        }}
                        placeholder="e.g. gpt-4.1-mini or my-model"
                        spellCheck={false}
                      />
                    ) : (
                      <>
                        <div className="select-wrap">
                          <select
                            id="ai-model"
                            className="text-input select-input"
                            value={showCustomModel ? CUSTOM_MODEL_VALUE : model}
                            onChange={(event) => {
                              const value = event.target.value;
                              setModel(value === CUSTOM_MODEL_VALUE ? '' : value);
                              setNotice('');
                              setTestState({ status: 'idle' });
                            }}
                          >
                            {providerDef.models.map((option) => (
                              <option key={option.id} value={option.id}>
                                {option.label}
                              </option>
                            ))}
                            <option value={CUSTOM_MODEL_VALUE}>Other model ID…</option>
                          </select>
                          <ChevronDown size={14} aria-hidden="true" />
                        </div>
                        {showCustomModel && (
                          <input
                            id="ai-model-custom"
                            className="text-input ai-custom-model"
                            type="text"
                            value={model}
                            onChange={(event) => {
                              setModel(event.target.value);
                              setNotice('');
                              setTestState({ status: 'idle' });
                            }}
                            placeholder="Enter a model ID"
                            aria-label="Custom model ID"
                            spellCheck={false}
                          />
                        )}
                      </>
                    )}
                    <div className="field-hint">{modelHint}</div>
                  </div>

                  <div className="ai-field">
                    <label className="field-label" htmlFor="ai-key">
                      {isCustomProvider ? 'API key' : `${providerDef.label} API key`}
                    </label>
                    <div className="input-group">
                      <input
                        id="ai-key"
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
                        Sent only to {endpointHost || 'your endpoint'} and stored encrypted on this PC. One key
                        per provider is kept.
                      </span>
                      {providerDef.keyUrl && (
                        <button
                          type="button"
                          className="link-btn"
                          onClick={() => openExternal(providerDef.keyUrl!)}
                        >
                          Get a key
                          <ExternalLink size={11} />
                        </button>
                      )}
                    </div>
                    {savedForCurrentProvider && settings.hasApiKey && settings.apiKeySource === 'env' && (
                      <div className="field-hint">
                        An API key from your environment is currently providing the key. Saving a key above
                        will override it.
                      </div>
                    )}
                  </div>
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
                  Screenshots and OCR never leave your PC. When Sensei analyses a passage, that text is sent to{' '}
                  {providerCopyName} with your key. Words you hover are looked up on jisho.org. Nothing else
                  is collected.
                </span>
              </div>
            </div>
          )}

          {tab === 'voice' && (
            <VoiceSettings
              settings={settings}
              onSettingsChanged={onSettingsChanged}
              notify={notify ?? (() => undefined)}
            />
          )}

          {tab === 'reading' && (
            <div className="settings-tab">
              <div className="settings-tab-head">
                <h3>Reading</h3>
                <p>Make the reading pane and word cards feel right for your eyes.</p>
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
                    <MoveHorizontal size={14} />
                    <span className="setting-title">Word card size</span>
                  </div>
                  <div className="setting-desc">
                    Scales a word card and its text together. Drag the corner of any card to fine-tune, or
                    double-click its grip to reset. Currently {prefs.cardWidth} px ({cardScalePercent(prefs.cardWidth)}%).
                  </div>
                </div>
                <div className="segmented" role="group" aria-label="Word card size">
                  {CARD_WIDTH_PRESETS.map(({ width, label }) => (
                    <button
                      key={width}
                      type="button"
                      className={prefs.cardWidth === width ? 'is-active' : ''}
                      onClick={() => onPrefsChange({ cardWidth: width })}
                      aria-pressed={prefs.cardWidth === width}
                      aria-label={`${label} word card (${width} px)`}
                      title={`${width} px`}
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
                <p>Miyo reads Japanese with a bundled local OCR model, with Windows OCR kept as a fallback.</p>
              </div>

              <div className={`capture-card ${recordingHotkey ? 'is-recording' : ''}`}>
                <div className="capture-card-left">
                  <span className="overline">Capture shortcut</span>
                  {recordingHotkey ? (
                    <span className="capture-recording">Press new shortcut…</span>
                  ) : hotkey ? (
                    <Keycaps accelerator={hotkey} />
                  ) : (
                    <span className="capture-missing-shortcut">No shortcut registered</span>
                  )}
                </div>
                <div className="capture-card-right">
                  <p>
                    {recordingHotkey ? (
                      <>
                        Hold <strong>Ctrl</strong>, <strong>Alt</strong>, <strong>Shift</strong> or{' '}
                        <strong>Win</strong> and press a letter or number — or press a function key.{' '}
                        <strong>Esc</strong> cancels.
                      </>
                    ) : hotkey ? (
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
                    {recordingHotkey
                      ? 'The new shortcut applies as soon as you press it.'
                      : 'Press it again while selecting, or press Esc, to cancel.'}
                  </span>
                </div>
              </div>

              <div className="capture-shortcut-actions">
                {recordingHotkey ? (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => void finishHotkeyRecording()}
                  >
                    <X size={13} />
                    Cancel recording
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => void beginHotkeyRecording()}
                    >
                      <Keyboard size={13} />
                      Change shortcut
                    </button>
                    {settings.hotkeyRequested !== DEFAULT_HOTKEY && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => void resetHotkey()}
                      >
                        <RotateCcw size={13} />
                        Reset to Alt+J
                      </button>
                    )}
                  </>
                )}
                {hotkeyError && (
                  <span className="capture-shortcut-error" role="alert">
                    {hotkeyError}
                  </span>
                )}
              </div>

              {settings.hotkeyFallback && hotkey && (
                <div className="callout is-warn settings-callout">
                  <AlertTriangle size={15} />
                  <span>
                    {compactHotkey(settings.hotkeyRequested)} is being used by another app, so Miyo
                    registered <strong>{hotkeyLabel}</strong> instead. Choose a different shortcut above, or
                    close or reconfigure the app holding {compactHotkey(settings.hotkeyRequested)}.
                  </span>
                </div>
              )}
              {!hotkey && (
                <div className="callout is-error settings-callout">
                  <AlertTriangle size={15} />
                  <span>
                    Miyo could not register {compactHotkey(settings.hotkeyRequested)} or the fallbacks
                    (Alt+J, Ctrl+Alt+J, Ctrl+Shift+J). Choose a different shortcut above, or use the Capture
                    button.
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
                      {localOcr
                        ? `The bundled ${ocrStatus.localEngineVersion || 'PP-OCRv6'} model recognises Japanese on this PC. Screenshots stay local; Windows OCR is used automatically if the local read fails.`
                        : japaneseOcr
                          ? 'Windows OCR can recognise Japanese on this PC. Text stays local and is read in well under a second.'
                          : ocrStatus.error ||
                            'Japanese OCR is not available. Reinstall Miyo or add 日本語 in Windows language settings, then restart Miyo.'}
                    </p>
                  </div>
                </div>
                <div className="ocr-langs">
                  <span>Engines</span>
                  <div className="ocr-lang-list">
                    <span className="ocr-lang-chip">
                      Local model · {localOcr ? ocrStatus.localEngineVersion || 'Ready' : 'Unavailable'}
                    </span>
                    <span className="ocr-lang-chip">
                      Windows fallback · {windowsFallback ? 'Ready' : 'Not installed'}
                    </span>
                  </div>
                </div>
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
                    <li>Small text is automatically upscaled and sharpened before OCR — select a line or two for the sharpest result.</li>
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
                        ? 'Miyo waits quietly in the tray so your capture shortcut is ready whenever you need it.'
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
                sentence, or a whole paragraph — hover words for meanings, click a sentence to let Sensei unpack
                the grammar, slang and nuance, or hear words and sentences aloud with an optional local voice.
                The name is a small{' '}
                <span className="jp-nowrap">見る</span> (see) + <span className="jp-nowrap">読む</span> (read)
                wordplay.
              </p>
              <p className="about-credit-note">
                Name and clover-halo mark are an original homage to Miyo from Blue Archive. Not affiliated with
                NEXON Games; no official artwork is used.
              </p>

              <div className="about-section">
                <h4>Updates</h4>
                <div
                  className={`about-updates ${updater.status === 'error' ? 'is-error' : ''} ${
                    updater.status === 'downloaded' ? 'is-ready' : ''
                  }`}
                  role="status"
                  aria-live="polite"
                >
                  <div className="about-update-head">
                    <div className="about-update-copy">
                      <strong>{updateTitle}</strong>
                      <span>{updateDetail}</span>
                    </div>
                    <div className="about-update-actions">
                      {updater.status === 'downloaded' ? (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => void handleInstallUpdate()}
                        >
                          <Rocket size={13} />
                          Restart &amp; install
                        </button>
                      ) : updater.canCheck && updater.status !== 'disabled' ? (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => void handleCheckUpdates()}
                          disabled={updateBusy}
                        >
                          {updateBusy ? <span className="spinner" /> : <RefreshCw size={13} />}
                          {updateCheckLabel}
                        </button>
                      ) : null}
                    </div>
                  </div>
                  {showUpdateProgress && (
                    <div
                      className="about-update-progress"
                      role="progressbar"
                      aria-label="Update download progress"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={updater.progress ?? 0}
                    >
                      <i style={{ width: `${Math.min(100, Math.max(0, updater.progress ?? 0))}%` }} />
                    </div>
                  )}
                </div>
              </div>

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
                      <kbd>Click word</kbd>
                    </span>
                    <span>Pin its card — Sensei stays where it is</span>
                  </li>
                  <li>
                    <span>
                      <kbd>Click sentence</kbd>
                    </span>
                    <span>Open that sentence’s breakdown in Sensei</span>
                  </li>
                  <li>
                    <span>
                      <kbd>Alt+←</kbd> / <kbd>Backspace</kbd>
                    </span>
                    <span>Go back in menus, kanji parts, tabs and sentences (or close the menu); ignored while typing</span>
                  </li>
                  <li>
                    <span>
                      <kbd>Alt+→</kbd>
                    </span>
                    <span>Go forward again through menus, kanji parts, tabs and sentences</span>
                  </li>
                  <li>
                    <span>
                      <kbd>Speaker</kbd>
                    </span>
                    <span>Card header: word · end of the passage: whole text · opened sentence: Hear sentence</span>
                  </li>
                  <li>
                    <span>
                      <kbd>Card corner</kbd>
                    </span>
                    <span>Drag to resize a word card and its text; double-click the grip to reset</span>
                  </li>
                </ul>
              </div>

              <div className="about-section">
                <h4>Built with</h4>
                <ul className="about-credits">
                  <li>
                    <span className="credit-name">PP-OCRv6 · PaddleOCR</span>
                    <span>Bundled local Japanese OCR</span>
                  </li>
                  <li>
                    <span className="credit-name">Windows OCR</span>
                    <span>Fallback text recognition</span>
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
                    <span className="credit-name">KanjiVG · KANJIDIC2 · KRADFILE</span>
                    <span>Offline kanji readings, parts and stroke order</span>
                  </li>
                  <li>
                    <span className="credit-name">Supertonic 3 · sherpa-onnx</span>
                    <span>Optional local Japanese voice (OpenRAIL-M)</span>
                  </li>
                  <li>
                    <span className="credit-name">AI provider</span>
                    <span>Your chosen LLM and model (optional, your key)</span>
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
                    onClick={() =>
                      openExternal('https://github.com/reofficial/miyo/blob/main/THIRD_PARTY_NOTICES.md')
                    }
                  >
                    Third-party notices
                    <ExternalLink size={11} />
                  </button>
                  {settingsProvider.keyUrl && (
                    <button
                      type="button"
                      className="link-btn"
                      onClick={() => openExternal(settingsProvider.keyUrl!)}
                    >
                      {settingsProvider.label} API keys
                      <ExternalLink size={11} />
                    </button>
                  )}
                </div>
              </div>

              <div className="about-footer-row">
                <p className="about-foot">
                  Your screenshot, OCR text, library, own mnemonics, voice and settings stay on this computer.
                  Your AI provider receives only the passage/sentence text Sensei explains, or the word or kanji,
                  readings, meanings, parts and example words for a study sheet (never the passage around it).
                  Voice models are downloaded from Hugging Face when you choose to install one.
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
