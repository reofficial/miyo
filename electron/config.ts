import { app, safeStorage } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import type { PublicSettings, SettingsPatch } from '../shared/types';

interface ConfigFile {
  encryptedApiKey?: string;
  plainApiKey?: string;
  baseUrl: string;
  model: string;
  ocrLanguage: string;
  alwaysOnTop: boolean;
  launchAtLogin: boolean;
  startInTray: boolean;
  readerBounds?: { width: number; height: number };
}

const DEFAULTS: ConfigFile = {
  baseUrl: 'https://api.deepseek.com',
  model: 'deepseek-chat',
  ocrLanguage: 'ja',
  alwaysOnTop: true,
  launchAtLogin: false,
  startInTray: false,
};

export function normalizeBaseUrl(value: string): string {
  let url = value.trim();
  if (!url) return DEFAULTS.baseUrl;
  url = url.replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(url)) {
    url = `https://${url}`;
  }
  // Allow the common convenience of pasting the full chat-completions URL.
  url = url.replace(/\/chat\/completions$/i, '');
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
      const parsed = JSON.parse(raw) as Partial<ConfigFile>;
      return {
        ...DEFAULTS,
        ...parsed,
        baseUrl: normalizeBaseUrl(parsed.baseUrl ?? DEFAULTS.baseUrl),
        model: (parsed.model || DEFAULTS.model).trim(),
        ocrLanguage: parsed.ocrLanguage || DEFAULTS.ocrLanguage,
      };
    } catch {
      return { ...DEFAULTS };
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

  get secretKey(): string | null {
    const envKey = process.env.DEEPSEEK_API_KEY?.trim();
    const stored = this.getStoredKey();
    return stored || envKey || null;
  }

  get keySource(): 'stored' | 'env' | null {
    if (this.getStoredKey()) return 'stored';
    if (process.env.DEEPSEEK_API_KEY?.trim()) return 'env';
    return null;
  }

  private getStoredKey(): string | null {
    if (this.data.encryptedApiKey) {
      try {
        const buf = Buffer.from(this.data.encryptedApiKey, 'base64');
        return safeStorage.decryptString(buf).trim() || null;
      } catch (err) {
        console.error('[config] Could not decrypt stored API key:', err);
        return null;
      }
    }
    if (this.data.plainApiKey) return this.data.plainApiKey.trim() || null;
    return null;
  }

  setApiKey(key: string): void {
    const trimmed = key.trim();
    if (!trimmed) {
      this.clearApiKey();
      return;
    }
    delete this.data.plainApiKey;
    if (safeStorage.isEncryptionAvailable()) {
      this.data.encryptedApiKey = safeStorage.encryptString(trimmed).toString('base64');
    } else {
      // Very rare on Windows, but keep the app usable rather than losing the key.
      this.data.plainApiKey = trimmed;
    }
    this.save();
  }

  clearApiKey(): void {
    delete this.data.encryptedApiKey;
    delete this.data.plainApiKey;
    this.save();
  }

  get apiKeyHint(): string {
    const key = this.secretKey;
    if (!key) return '';
    if (key.length <= 7) return '••••';
    return `••••${key.slice(-4)}`;
  }

  get baseUrl(): string {
    return this.data.baseUrl;
  }

  get model(): string {
    return this.data.model;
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
    if (patch.baseUrl !== undefined) {
      const normalized = normalizeBaseUrl(patch.baseUrl);
      if (!/^https?:\/\/[^\s]+$/i.test(normalized)) {
        throw new Error('Base URL must be a valid http(s) address.');
      }
      this.data.baseUrl = normalized;
    }
    if (patch.model !== undefined) {
      const model = patch.model.trim();
      if (!/^[\w.\-:/]{1,80}$/.test(model)) {
        throw new Error('Model name contains unsupported characters.');
      }
      this.data.model = model || DEFAULTS.model;
    }
    if (patch.alwaysOnTop !== undefined) this.data.alwaysOnTop = !!patch.alwaysOnTop;
    if (patch.launchAtLogin !== undefined) this.data.launchAtLogin = !!patch.launchAtLogin;
    if (patch.startInTray !== undefined) this.data.startInTray = !!patch.startInTray;
    this.save();
  }

  publicSettings(hotkey: string, hotkeyFallback: boolean): PublicSettings {
    return {
      hasApiKey: !!this.secretKey,
      apiKeySource: this.keySource,
      apiKeyHint: this.apiKeyHint,
      baseUrl: this.data.baseUrl,
      model: this.data.model,
      hotkey,
      hotkeyFallback,
      ocrLanguage: this.data.ocrLanguage,
      alwaysOnTop: this.data.alwaysOnTop,
      launchAtLogin: this.data.launchAtLogin,
      startInTray: this.data.startInTray,
      deepseekConfigured: !!this.secretKey,
    };
  }
}
