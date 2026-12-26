import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  Download,
  ExternalLink,
  HardDrive,
  ShieldCheck,
  Trash2,
  Volume2,
} from 'lucide-react';
import type { PublicSettings, SettingsPatch, TtsModelView, TtsState } from '@shared/types';
import { cleanError } from '../lib/errors';
import { SpeakButton } from './SpeakButton';

interface VoiceSettingsProps {
  settings: PublicSettings;
  onSettingsChanged: (settings: PublicSettings) => void;
  notify: (message: string, kind?: 'success' | 'info' | 'error') => void;
}

function formatBytes(bytes: number | undefined): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
  return `${Math.round(bytes / (1024 * 1024))} MB`;
}

function downloadProgress(model: TtsModelView): number {
  return Math.min(100, Math.max(0, Math.round(model.progress ?? 0)));
}

export function VoiceSettings({ settings, onSettingsChanged, notify }: VoiceSettingsProps) {
  const [tts, setTts] = useState<TtsState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);
  const [confirmInstall, setConfirmInstall] = useState<string | null>(null);
  const [speedDraft, setSpeedDraft] = useState(settings.ttsSpeed);

  useEffect(() => {
    let alive = true;
    void window.miyo
      .getTtsState()
      .then((state) => {
        if (alive) {
          setTts(state);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (alive) {
          setError(cleanError(err, 'Could not read the voice setup.'));
          setLoading(false);
        }
      });
    const off = window.miyo.onTtsState((state) => {
      if (alive) setTts(state);
    });
    return () => {
      alive = false;
      off();
    };
  }, []);

  useEffect(() => {
    setSpeedDraft(settings.ttsSpeed);
  }, [settings.ttsSpeed]);

  useEffect(() => {
    if (!confirmInstall) return;
    const timer = window.setTimeout(() => {
      document.querySelector('.voice-consent')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }, 80);
    return () => window.clearTimeout(timer);
  }, [confirmInstall]);

  const applyPatch = async (patch: SettingsPatch) => {
    setError('');
    try {
      const next = await window.miyo.updateSettings(patch);
      onSettingsChanged(next);
    } catch (err) {
      setError(cleanError(err, 'Could not save that voice setting.'));
    }
  };

  const install = async (id: string) => {
    setError('');
    setConfirmInstall(null);
    setBusyId(id);
    try {
      const next = await window.miyo.installTtsModel(id);
      setTts(next);
    } catch (err) {
      setError(cleanError(err, 'Could not install that voice model.'));
    } finally {
      setBusyId(null);
    }
  };

  const cancelInstall = async (id: string) => {
    setError('');
    try {
      setTts(await window.miyo.cancelTtsInstall(id));
    } catch (err) {
      setError(cleanError(err, 'Could not cancel that download.'));
    }
  };

  const remove = async (id: string) => {
    setError('');
    setBusyId(id);
    setConfirmRemove(null);
    try {
      setTts(await window.miyo.removeTtsModel(id));
    } catch (err) {
      setError(cleanError(err, 'Could not remove that voice model.'));
    } finally {
      setBusyId(null);
    }
  };

  const select = async (id: string) => {
    setError('');
    setBusyId(id);
    try {
      setTts(await window.miyo.selectTtsModel(id));
    } catch (err) {
      setError(cleanError(err, 'Could not switch voice models.'));
    } finally {
      setBusyId(null);
    }
  };

  const openHf = (url: string) => {
    void window.miyo.openExternal(url);
  };

  const models = tts?.models ?? [];
  const active = models.find((model) => model.active) ?? null;
  const activeSpeakers = active?.speakers ?? [];
  const speakerValue = Math.min(
    Math.max(0, settings.ttsSpeaker),
    Math.max(0, activeSpeakers.length - 1),
  );
  const installing = tts?.installingId ?? models.find((model) => model.status === 'installing')?.id ?? null;
  const supported = tts?.supported !== false;
  const ttsSalt = `${settings.ttsModel}|${speakerValue}|${settings.ttsSpeed}`;

  return (
    <div className="settings-tab voice-tab">
      <div className="settings-tab-head">
        <h3>Voice</h3>
        <p>
          Hear a word, the sentence you opened on the right, or the whole passage from the left. A natural
          Japanese voice runs on this PC — install a lightweight model from Hugging Face, no AI key or account
          needed.
        </p>
      </div>

      {loading && (
        <div className="voice-loading" role="status">
          <span className="spinner" />
          <span>Checking the local voice engine…</span>
        </div>
      )}

      {!loading && !supported && (
        <div className="callout is-error settings-callout">
          <AlertCircle size={15} />
          <span>
            The local voice engine could not start on this PC.
            {tts?.engineError ? ` ${tts.engineError}` : ' Try restarting Miyo.'}
          </span>
        </div>
      )}

      {!loading && (
        <>
          <div className={`provider-card ${active ? 'is-online' : 'is-offline'}`}>
            <div className="provider-icon">
              {active ? <Volume2 size={18} /> : <HardDrive size={18} />}
            </div>
            <div className="provider-copy">
              <div className="provider-title-row">
                <strong>{active ? 'Local voice ready' : 'No voice installed yet'}</strong>
                <span className={`status-pill ${active ? 'is-on' : 'is-off'}`}>
                  <span className="status-dot" />
                  {active ? 'Ready' : 'Not set up'}
                </span>
              </div>
              <p>
                {active
                  ? `Using ${active.name} · ${activeSpeakers.length} voice${activeSpeakers.length === 1 ? '' : 's'} · runs offline on this PC.`
                  : 'Install a model below. Word, sentence and whole-passage audio will use it automatically.'}
              </p>
            </div>
          </div>

          {active && supported && (
            <div className="voice-control-card">
              <div className="voice-control-row">
                <label className="field-label" htmlFor="tts-speaker">
                  Voice
                </label>
                <div className="voice-control-field">
                  <div className="select-wrap">
                    <select
                      id="tts-speaker"
                      className="text-input select-input"
                      value={speakerValue}
                      onChange={(event) => void applyPatch({ ttsSpeaker: Number(event.target.value) })}
                      disabled={activeSpeakers.length <= 1}
                    >
                      {activeSpeakers.map((label, index) => (
                        <option key={`${active.id}-${index}`} value={index}>
                          {label}
                        </option>
                      ))}
                    </select>
                    <ChevronDown size={14} aria-hidden="true" />
                  </div>
                  <p className="voice-control-hint">
                    F1–F5 and M1–M5 are the model’s upstream voice styles.
                  </p>
                  <div className="voice-control-row voice-speed-row">
                    <label className="field-label" htmlFor="tts-speed">
                      Speed
                    </label>
                    <div className="voice-speed-control">
                      <input
                        id="tts-speed"
                        className="voice-range"
                        type="range"
                        min={0.7}
                        max={1.5}
                        step={0.05}
                        value={speedDraft}
                        onChange={(event) => {
                          const next = Number(event.target.value);
                          setSpeedDraft(next);
                          void applyPatch({ ttsSpeed: next });
                        }}
                        aria-valuetext={`${speedDraft.toFixed(2)} times normal speed`}
                      />
                      <span className="voice-speed-value">{speedDraft.toFixed(2)}×</span>
                    </div>
                  </div>
                  <div className="voice-test-row">
                    <SpeakButton
                      text="日本語の音声をテストしています。"
                      label="Test voice"
                      variant="pill"
                      cacheSalt={ttsSalt}
                      onNeedsVoice={() => setError('Install a voice model first.')}
                      notify={notify}
                    />
                    <span className="voice-test-hint">Plays a short sample with the selected voice.</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {error && (
            <div className="settings-form-error" role="alert">
              <AlertCircle size={14} />
              <span>{error}</span>
            </div>
          )}

          <div className="voice-models-head">
            <div>
              <h4>Voice models from Hugging Face</h4>
              <p>
                Curated, lightweight Japanese voices tested with Miyo’s offline engine. Install once, then they
                work without a connection. More compatible models will be added here as they become available.
              </p>
            </div>
            <button
              type="button"
              className="link-btn voice-browse-link"
              onClick={() =>
                openHf('https://huggingface.co/models?pipeline_tag=text-to-speech&language=ja&sort=downloads')
              }
            >
              Browse Hugging Face
              <ExternalLink size={11} />
            </button>
          </div>

          <div className="voice-models">
            {models.map((model) => {
              const progress = downloadProgress(model);
              const isInstalling = model.status === 'installing' || busyId === model.id;
              const isInstalled = model.installed;
              const isActive = model.active;
              const actionBusy = busyId === model.id;
              return (
                <article
                  className={`voice-model-card ${isActive ? 'is-active' : ''} ${
                    isInstalling ? 'is-installing' : ''
                  }`}
                  key={model.id}
                >
                  <div className="voice-model-head">
                    <div className="voice-model-icon">
                      <Volume2 size={17} />
                    </div>
                    <div className="voice-model-title">
                      <div className="voice-model-name-row">
                        <strong>{model.name}</strong>
                        {model.recommended && <span className="chip voice-rec-chip">Recommended</span>}
                        {isActive && (
                          <span className="chip voice-active-chip">
                            <CheckCircle2 size={11} />
                            In use
                          </span>
                        )}
                      </div>
                      <span className="voice-model-source">
                        {model.author} · Hugging Face
                      </span>
                    </div>
                    <span className="voice-model-size">{formatBytes(model.sizeBytes)}</span>
                  </div>

                  <p className="voice-model-desc">{model.description}</p>

                  <div className="voice-model-meta">
                    <span>{model.speakers.length} voice{model.speakers.length === 1 ? '' : 's'}</span>
                    <i />
                    <span>Japanese</span>
                    <i />
                    <button
                      type="button"
                      className="link-btn voice-license"
                      onClick={() => openHf(model.licenseUrl || model.sourceUrl)}
                    >
                      {model.license}
                    </button>
                    {model.tags.map((tag) => (
                      <span className="voice-model-tag" key={tag}>
                        {tag}
                      </span>
                    ))}
                  </div>

                  {model.attribution && <p className="voice-model-attribution">{model.attribution}</p>}

                  {model.status === 'installing' && (
                    <div className="voice-install-progress">
                      <div className="voice-progress-head">
                        <span>Downloading model…</span>
                        <strong>{progress}%</strong>
                      </div>
                      <div
                        className="about-update-progress voice-progress"
                        role="progressbar"
                        aria-label={`${model.name} download progress`}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={progress}
                      >
                        <i style={{ width: `${progress}%` }} />
                      </div>
                      <div className="voice-progress-foot">
                        <span>
                          {formatBytes(model.installedBytes)} of {formatBytes(model.sizeBytes)}
                        </span>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => void cancelInstall(model.id)}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}

                  {model.status === 'error' && model.error && (
                    <div className="voice-model-error" role="alert">
                      <AlertCircle size={13} />
                      <span>{model.error}</span>
                    </div>
                  )}

                  {confirmInstall === model.id && !isInstalled && model.status !== 'installing' && (
                    <div className="voice-consent">
                      <div className="voice-consent-head">
                        <ShieldCheck size={14} />
                        <strong>Before installing</strong>
                      </div>
                      <p>
                        This downloads about {formatBytes(model.sizeBytes)} from Hugging Face and stores it in
                        Miyo’s app-data folder. The licence is saved alongside the model.
                      </p>
                      <p>
                        By installing, you agree to the {model.license} licence and its use restrictions.{' '}
                        <button
                          type="button"
                          className="link-btn voice-consent-link"
                          onClick={() => openHf(model.licenseUrl || model.sourceUrl)}
                        >
                          Read the licence
                          <ExternalLink size={10} />
                        </button>
                      </p>
                      <div className="voice-consent-actions">
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => void install(model.id)}
                        >
                          <Download size={13} />
                          Install {formatBytes(model.sizeBytes)}
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => setConfirmInstall(null)}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="voice-model-actions">
                    {isInstalled ? (
                      <>
                        {!isActive && (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => void select(model.id)}
                            disabled={actionBusy || !!installing || !supported}
                          >
                            {actionBusy ? <span className="spinner" /> : <CheckCircle2 size={13} />}
                            Use this voice
                          </button>
                        )}
                        {confirmRemove === model.id ? (
                          <span className="voice-confirm">
                            <span>Remove this model?</span>
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              onClick={() => void remove(model.id)}
                              disabled={actionBusy}
                            >
                              {actionBusy ? <span className="spinner" /> : <Trash2 size={12} />}
                              Remove
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => setConfirmRemove(null)}
                            >
                              Keep
                            </button>
                          </span>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm voice-remove"
                            onClick={() => setConfirmRemove(model.id)}
                            disabled={actionBusy || !!installing}
                          >
                            <Trash2 size={12} />
                            Remove
                          </button>
                        )}
                      </>
                    ) : model.status === 'installing' ? null : confirmInstall === model.id ? null : (
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => {
                          setError('');
                          setConfirmInstall(model.id);
                        }}
                        disabled={!!installing || actionBusy || !supported}
                      >
                        {actionBusy ? <span className="spinner" /> : <Download size={13} />}
                        {model.status === 'error' ? 'Try install again' : 'Install'}
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm voice-source-link"
                      onClick={() => openHf(model.sourceUrl)}
                    >
                      <ExternalLink size={12} />
                      View on Hugging Face
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          <div className="callout is-info settings-callout voice-privacy">
            <ShieldCheck size={15} />
            <span>
              Voices run entirely on this PC through the open-source sherpa-onnx engine; your text is never sent
              to a speech service. Models are downloaded from Hugging Face and keep their own licenses. Voice
              files live in Miyo’s app-data folder and can be removed above.
            </span>
          </div>
        </>
      )}
    </div>
  );
}
