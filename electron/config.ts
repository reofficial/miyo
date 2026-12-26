import { app, safeStorage } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import type { PublicSettings, SettingsPatch } from '../shared/types';
import {
  DEFAULT_AI_PROVIDER,
  envKeyCandidates,
  getProvider,
  inferProvider,
  isProviderId,
  isValidModelId,
  type ProviderId,
} from '../shared/ai-providers';
import { DEFAULT_HOTKEY, normalizeHotkey } from '../shared/hotkey';

interface StoredKeys {
  encryptedApiKeys?: Partial<Record<ProviderId, string>>;
  plainApiKeys?: Partial<Record<ProviderId, string>>;
}

interface LegacyKeys {
  encryptedApiKey?: string;
  plainApiKey?: string;
}

interface ConfigFile extends StoredKeys {
  provider: ProviderId;
  baseUrl: string;
  model: string;
  hotkey: string;
  ocrLanguage: string;
  alwaysOnTop: boolean;
  launchAtLogin: boolean;
  startInTray: boolean;
  ttsModel: string;
  ttsSpeaker: number;
  ttsSpeed: number;
  readerBounds?: { width: number; height: number };
}

const DEFAULT_PROVIDER = getProvider(DEFAULT_AI_PROVIDER);

const DEFAULTS: ConfigFile = {
  provider: DEFAULT_AI_PROVIDER,
  baseUrl: DEFAULT_PROVIDER.baseUrl,
  model: DEFAULT_PROVIDER.defaultModel,
  hotkey: DEFAULT_HOTKEY,
  ocrLanguage: 'ja',
  alwaysOnTop: true,
  launchAtLogin: false,
  startInTray: false,
  ttsModel: '',
  ttsSpeaker: 0,
  ttsSpeed: 1,
  encryptedApiKeys: {},
  plainApiKeys: {},
};

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, number));
}

/** Strip presentation noise from a pasted endpoint. Empty stays empty. */
export function normalizeBaseUrl(value: string, fallback = ''): string {
  let url = value.trim();
  if (!url) return fallback;
  url = url.replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(url)) {
    url = `https://${url}`;
  }
  // Allow the common convenience of pasting the full chat-completions URL.
  url = url.replace(/\/chat\/completions$/i, '');
  return url;
}

function validateBaseUrl(url: string): string {
  if (!url || !/^https?:\/\/[^\s]+$/i.test(url)) {
    throw new Error('Base URL must be a valid http(s) address.');
  }
  return url;
}

export class ConfigStore {
  private configPath: string;
  private data: ConfigFile;

  constructor() {
    this.configPath = path.join(app.getPath('userData'), 'config.json');
    this.data = this.load();
  }

  private load(): ConfigFile {
    try {
      const raw = fs.readFileSync(this.configPath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<ConfigFile> & LegacyKeys;
      let provider: ProviderId = isProviderId(parsed.provider)
        ? parsed.provider
        : inferProvider(parsed.baseUrl ?? DEFAULTS.baseUrl);
      let baseUrl = normalizeBaseUrl(parsed.baseUrl ?? '');
      let model = (parsed.model ?? '').trim();

      // Custom is only valid when it has both an endpoint and a model; repair
      // incomplete/old files by falling back to the default provider.
      if (provider === 'custom' && (!baseUrl || !model || !isValidModelId(model))) {
        provider = DEFAULT_AI_PROVIDER;
      }
      if (provider !== 'custom') {
        const def = getProvider(provider);
        baseUrl = def.baseUrl;
        if (!model || !isValidModelId(model)) model = def.defaultModel;
      }

      // Carry over the single-key layout from earlier versions, keyed to
      // whichever provider that key was configured for.
      const encryptedApiKeys: Partial<Record<ProviderId, string>> = {
        ...(parsed.encryptedApiKeys ?? {}),
      };
      const plainApiKeys: Partial<Record<ProviderId, string>> = {
        ...(parsed.plainApiKeys ?? {}),
      };
      if (parsed.encryptedApiKey && !encryptedApiKeys[provider]) {
        encryptedApiKeys[provider] = parsed.encryptedApiKey;
      }
      if (parsed.plainApiKey && !plainApiKeys[provider]) {
        plainApiKeys[provider] = parsed.plainApiKey;
      }
      // Do not keep writing the legacy single-key fields after migration.
      delete parsed.encryptedApiKey;
      delete parsed.plainApiKey;

      return {
        ...DEFAULTS,
        ...parsed,
        provider,
        baseUrl,
        model,
        hotkey: normalizeHotkey(parsed.hotkey ?? '') ?? DEFAULT_HOTKEY,
        ocrLanguage: parsed.ocrLanguage || DEFAULTS.ocrLanguage,
        ttsModel: typeof parsed.ttsModel === 'string' ? parsed.ttsModel.trim().slice(0, 80) : '',
        ttsSpeaker: Math.round(clampNumber(parsed.ttsSpeaker, 0, 19, 0)),
        ttsSpeed: Math.round(clampNumber(parsed.ttsSpeed, 0.7, 1.5, 1) * 100) / 100,
        encryptedApiKeys,
        plainApiKeys,
      };
    } catch {
      return { ...DEFAULTS, encryptedApiKeys: {}, plainApiKeys: {} };
    }
  }

  private save(): void {
    try {
      fs.mkdirSync(path.dirname(this.configPath), { recursive: true });
      fs.writeFileSync(this.configPath, JSON.stringify(this.data, null, 2), 'utf8');
    } catch (err) {
      console.error('[config] Failed to save config:', err);
    }
  }

  private envKey(): string | null {
    for (const name of envKeyCandidates(this.data.provider)) {
      const value = process.env[name]?.trim();
      if (value) return value;
    }
    return null;
  }

  get secretKey(): string | null {
    return this.getStoredKey() || this.envKey() || null;
  }

  get keySource(): 'stored' | 'env' | null {
    if (this.getStoredKey()) return 'stored';
    if (this.envKey()) return 'env';
    return null;
  }

  private getStoredKey(): string | null {
    const provider = this.data.provider;
    const encrypted = this.data.encryptedApiKeys?.[provider];
    if (encrypted) {
      try {
        const buf = Buffer.from(encrypted, 'base64');
        return safeStorage.decryptString(buf).trim() || null;
      } catch (err) {
        console.error('[config] Could not decrypt stored API key:', err);
        return null;
      }
    }
    const plain = this.data.plainApiKeys?.[provider];
    if (plain) return plain.trim() || null;
    return null;
  }

  setApiKey(key: string): void {
    const trimmed = key.trim();
    if (!trimmed) {
      this.clearApiKey();
      return;
    }
    const provider = this.data.provider;
    this.data.plainApiKeys = { ...(this.data.plainApiKeys ?? {}) };
    delete this.data.plainApiKeys[provider];
    this.data.encryptedApiKeys = { ...(this.data.encryptedApiKeys ?? {}) };
    if (safeStorage.isEncryptionAvailable()) {
      this.data.encryptedApiKeys[provider] = safeStorage.encryptString(trimmed).toString('base64');
    } else {
      // Very rare on Windows, but keep the app usable rather than losing the key.
      this.data.plainApiKeys[provider] = trimmed;
    }
    this.save();
  }

  clearApiKey(): void {
    const provider = this.data.provider;
    if (this.data.encryptedApiKeys) delete this.data.encryptedApiKeys[provider];
    if (this.data.plainApiKeys) delete this.data.plainApiKeys[provider];
    this.save();
  }

  get apiKeyHint(): string {
    const key = this.secretKey;
    if (!key) return '';
    if (key.length <= 7) return '••••';
    return `••••${key.slice(-4)}`;
  }

  get provider(): ProviderId {
    return this.data.provider;
  }

  get baseUrl(): string {
    return this.data.baseUrl;
  }

  get model(): string {
    return this.data.model;
  }

  get hotkey(): string {
    return this.data.hotkey;
  }

  get ocrLanguage(): string {
    return this.data.ocrLanguage;
  }

  get alwaysOnTop(): boolean {
    return this.data.alwaysOnTop;
  }

  get launchAtLogin(): boolean {
    return this.data.launchAtLogin;
  }

  get startInTray(): boolean {
    return this.data.startInTray;
  }

  get ttsModel(): string {
    return this.data.ttsModel;
  }

  get ttsSpeaker(): number {
    return this.data.ttsSpeaker;
  }

  get ttsSpeed(): number {
    return this.data.ttsSpeed;
  }

  get readerBounds(): { width: number; height: number } | undefined {
    return this.data.readerBounds;
  }

  setReaderBounds(bounds: { width: number; height: number }): void {
    this.data.readerBounds = {
      width: Math.round(bounds.width),
      height: Math.round(bounds.height),
    };
    this.save();
  }

  update(patch: SettingsPatch): void {
    let provider = this.data.provider;
    let baseUrl = this.data.baseUrl;
    let model = this.data.model;
    const providerProvided = patch.provider !== undefined;
    if (providerProvided) {
      if (!isProviderId(patch.provider)) throw new Error('Unknown AI provider.');
      provider = patch.provider;
      const def = getProvider(provider);
      baseUrl = def.baseUrl;
      model = provider === 'custom' ? '' : def.defaultModel;
    }

    if (patch.baseUrl !== undefined) {
      if (typeof patch.baseUrl !== 'string') {
        throw new Error('Base URL must be a valid http(s) address.');
      }
      const raw = patch.baseUrl.trim();
      if (provider === 'custom') {
        if (!raw) throw new Error('Enter a base URL for your custom provider.');
        baseUrl = validateBaseUrl(normalizeBaseUrl(raw, ''));
      } else if (!providerProvided) {
        // Programmatic endpoint change (older scripts, tests or manual config):
        // infer the provider from the URL; unknown hosts become custom.
        const normalized = normalizeBaseUrl(raw);
        provider = inferProvider(normalized);
        if (provider === 'custom') {
          if (!normalized) throw new Error('Enter a base URL for your custom provider.');
          baseUrl = validateBaseUrl(normalized);
        } else {
          baseUrl = getProvider(provider).baseUrl;
        }
      }
    }

    if (providerProvided && provider !== 'custom') {
      baseUrl = getProvider(provider).baseUrl;
    }

    if (patch.model !== undefined) {
      if (typeof patch.model !== 'string') throw new Error('Choose a model for Sensei.');
      model = patch.model.trim();
    }

    if (provider === 'custom') {
      if (!baseUrl) throw new Error('Enter a base URL for your custom provider.');
      validateBaseUrl(baseUrl);
      if (!model) throw new Error('Enter a model ID for your custom provider.');
      if (!isValidModelId(model)) throw new Error('Model name contains unsupported characters.');
    } else {
      if (!model) throw new Error('Choose a model for Sensei.');
      if (!isValidModelId(model)) throw new Error('Model name contains unsupported characters.');
      baseUrl = getProvider(provider).baseUrl;
    }

    let hotkey = this.data.hotkey;
    if (patch.hotkey !== undefined) {
      if (typeof patch.hotkey !== 'string') throw new Error('Invalid shortcut.');
      const normalized = normalizeHotkey(patch.hotkey);
      if (!normalized) {
        throw new Error(
          'Choose a shortcut that uses Ctrl, Alt or Shift with a letter or number (or a function key).',
        );
      }
      hotkey = normalized;
    }

    this.data.provider = provider;
    this.data.baseUrl = baseUrl;
    this.data.model = model;
    this.data.hotkey = hotkey;
    if (patch.alwaysOnTop !== undefined) this.data.alwaysOnTop = !!patch.alwaysOnTop;
    if (patch.launchAtLogin !== undefined) this.data.launchAtLogin = !!patch.launchAtLogin;
    if (patch.startInTray !== undefined) this.data.startInTray = !!patch.startInTray;
    if (patch.ttsModel !== undefined) {
      if (typeof patch.ttsModel !== 'string') throw new Error('Choose a voice model.');
      this.data.ttsModel = patch.ttsModel.trim().slice(0, 80);
    }
    if (patch.ttsSpeaker !== undefined) {
      const speaker = Number(patch.ttsSpeaker);
      if (!Number.isInteger(speaker) || speaker < 0 || speaker > 19) throw new Error('Choose a valid voice.');
      this.data.ttsSpeaker = speaker;
    }
    if (patch.ttsSpeed !== undefined) {
      const speed = Number(patch.ttsSpeed);
      if (!Number.isFinite(speed)) throw new Error('Choose a valid speaking speed.');
      this.data.ttsSpeed = Math.round(clampNumber(speed, 0.7, 1.5, 1) * 100) / 100;
    }
    this.save();
  }

  publicSettings(hotkey: string, hotkeyFallback: boolean, hotkeyRequested: string): PublicSettings {
    return {
      hasApiKey: !!this.secretKey,
      apiKeySource: this.keySource,
      apiKeyHint: this.apiKeyHint,
      provider: this.data.provider,
      baseUrl: this.data.baseUrl,
      model: this.data.model,
      hotkey,
      hotkeyRequested,
      hotkeyFallback,
      ocrLanguage: this.data.ocrLanguage,
      alwaysOnTop: this.data.alwaysOnTop,
      launchAtLogin: this.data.launchAtLogin,
      startInTray: this.data.startInTray,
      ttsModel: this.data.ttsModel,
      ttsSpeaker: this.data.ttsSpeaker,
      ttsSpeed: this.data.ttsSpeed,
      aiConfigured: !!this.secretKey,
    };
  }
}
