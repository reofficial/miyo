import { app, net } from 'electron';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { once } from 'node:events';
import type { ConfigStore } from './config';
import {
  TTS_CATALOG,
  getTtsCatalogModel,
  type TtsCatalogFile,
  type TtsCatalogModel,
} from './tts-catalog';
import type { SpeakResult, TtsModelStatus, TtsModelView, TtsState } from '../shared/types';

// Words, a clicked sentence, or a whole captured passage. Supertonic splits
// long input into sentence chunks internally; 3,000 characters keeps whole-
// passage playback practical while still rejecting runaway OCR dumps.
const MAX_TEXT_LENGTH = 3000;
const MAX_CACHE_ENTRIES = 24;
const FILE_TIMEOUT_MS = 10 * 60 * 1000;
const ENGINE_IDLE_MS = 3 * 60 * 1000;

interface SherpaGeneratedAudio {
  samples: Float32Array;
  sampleRate: number;
}

interface SherpaTts {
  numSpeakers: number;
  sampleRate: number;
  generateAsync(options: {
    text: string;
    enableExternalBuffer?: boolean;
    generationConfig?: unknown;
  }): Promise<SherpaGeneratedAudio>;
}

interface SherpaModule {
  OfflineTts: {
    createAsync(config: unknown): Promise<SherpaTts>;
  };
  GenerationConfig: new (options: Record<string, unknown>) => unknown;
}

interface InstallTask {
  controller: AbortController;
  total: number;
  received: number;
  promise: Promise<void>;
}

interface CachedAudio {
  audioBase64: string;
  mime: string;
  durationMs: number;
}

function maxCacheSize(): number {
  return MAX_CACHE_ENTRIES;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Trim Supertonic's fixed leading/trailing silence (about 0.5 s each side). */
function trimSilence(samples: Float32Array, sampleRate: number): Float32Array {
  if (!samples.length) return samples;
  const threshold = 0.007;
  const pad = Math.round(sampleRate * 0.075);
  let start = 0;
  let end = samples.length;
  for (let i = 0; i < samples.length; i += 1) {
    if (Math.abs(samples[i]) > threshold) {
      start = i;
      break;
    }
  }
  for (let i = samples.length - 1; i >= 0; i -= 1) {
    if (Math.abs(samples[i]) > threshold) {
      end = i + 1;
      break;
    }
  }
  if (end <= start) return samples;
  const from = Math.max(0, start - pad);
  const to = Math.min(samples.length, end + pad);
  const out = samples.slice(from, to);
  const fade = Math.min(Math.round(sampleRate * 0.006), Math.floor(out.length / 4));
  for (let i = 0; i < fade; i += 1) {
    const gain = i / fade;
    out[i] *= gain;
    out[out.length - 1 - i] *= gain;
  }
  return out;
}

/** Encode mono float samples as a 16-bit PCM WAV. */
function encodeWav(samples: Float32Array, sampleRate: number): Buffer {
  const dataLength = samples.length * 2;
  const buffer = Buffer.alloc(44 + dataLength);
  buffer.write('RIFF', 0, 'ascii');
  buffer.writeUInt32LE(36 + dataLength, 4);
  buffer.write('WAVE', 8, 'ascii');
  buffer.write('fmt ', 12, 'ascii');
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20); // PCM
  buffer.writeUInt16LE(1, 22); // mono
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36, 'ascii');
  buffer.writeUInt32LE(dataLength, 40);
  let offset = 44;
  for (let i = 0; i < samples.length; i += 1) {
    const value = Math.max(-1, Math.min(1, samples[i]));
    buffer.writeInt16LE(Math.round(value * 32767), offset);
    offset += 2;
  }
  return buffer;
}

function friendlyInstallError(err: unknown): string {
  const message = err instanceof Error ? err.message : String(err ?? '');
  if (/ENOSPC/i.test(message)) return 'There is not enough disk space to install this voice.';
  if (/ENOTFOUND|ETIMEDOUT|EAI_AGAIN|ECONN|socket|fetch failed|network/i.test(message)) {
    return 'Could not reach Hugging Face. Check your connection and try again.';
  }
  if (/checksum|size mismatch/i.test(message)) {
    return 'The download was incomplete or did not match its checksum. Try installing again.';
  }
  if (/abort|cancel/i.test(message)) return 'Install cancelled.';
  const cleaned = message.replace(/\s+/g, ' ').trim();
  return cleaned ? cleaned.slice(0, 200) : 'Could not install that voice model.';
}

function friendlySpeakError(err: unknown): string {
  const message = err instanceof Error ? err.message : String(err ?? '');
  if (/External buffers are not allowed|TTS settlement failed/i.test(message)) {
    return 'The voice engine could not return audio in this build. Try again, or reinstall the voice in Settings → Voice.';
  }
  if (/not found|ENOENT|does not exist/i.test(message)) {
    return 'The voice model files are incomplete. Reinstall the voice in Settings → Voice.';
  }
  const cleaned = message.replace(/\s+/g, ' ').trim();
  return cleaned
    ? `Could not generate speech: ${cleaned.slice(0, 160)}`
    : 'Could not generate speech. Try again or reinstall the voice model.';
}

export class TtsService {
  private readonly modelsDir: string;
  private readonly installs = new Map<string, InstallTask>();
  private readonly errors = new Map<string, string>();
  private readonly audioCache = new Map<string, CachedAudio>();
  private listener: ((state: TtsState) => void) | null = null;
  private addonChecked = false;
  private addonModule: SherpaModule | null = null;
  private addonError = '';
  private engine: { modelId: string; tts: SherpaTts } | null = null;
  private idleTimer: NodeJS.Timeout | null = null;
  private speakQueue: Promise<unknown> = Promise.resolve();

  constructor(private config: ConfigStore) {
    this.modelsDir = path.join(app.getPath('userData'), 'tts', 'models');
    // Remove half-finished installs left by an earlier crash or forced quit.
    try {
      for (const entry of fs.readdirSync(this.modelsDir, { withFileTypes: true })) {
        if (entry.isDirectory() && entry.name.startsWith('.installing-')) {
          fs.rmSync(path.join(this.modelsDir, entry.name), { recursive: true, force: true });
        }
      }
    } catch {
      // The directory may not exist yet; install creates it.
    }
  }

  setStateListener(listener: (state: TtsState) => void): void {
    this.listener = listener;
  }

  private emit(): void {
    this.listener?.(this.getState());
  }

  private addon(): SherpaModule | null {
    if (this.addonChecked) return this.addonModule;
    this.addonChecked = true;
    try {
      // External native addon: kept out of the main bundle and unpacked from asar.
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const mod = require('sherpa-onnx-node') as SherpaModule;
      if (!mod?.OfflineTts || !mod?.GenerationConfig) {
        throw new Error('The voice engine exports are incomplete.');
      }
      this.addonModule = mod;
      this.addonError = '';
      return mod;
    } catch (err) {
      this.addonModule = null;
      this.addonError = err instanceof Error ? err.message : String(err);
      console.error('[tts] Voice engine unavailable:', err);
      return null;
    }
  }

  private modelDir(id: string): string {
    return path.join(this.modelsDir, id);
  }

  private isInstalled(id: string): boolean {
    const model = getTtsCatalogModel(id);
    if (!model) return false;
    const dir = this.modelDir(id);
    try {
      const manifestPath = path.join(dir, 'manifest.json');
      if (!fs.existsSync(manifestPath)) return false;
      const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as {
        id?: string;
        files?: Array<{ name?: string; size?: number }>;
      };
      if (manifest.id !== id || !Array.isArray(manifest.files)) return false;
      for (const file of model.files) {
        const target = path.join(dir, file.name);
        if (!fs.existsSync(target)) return false;
        const stat = fs.statSync(target);
        if (stat.size !== file.size) return false;
      }
      return true;
    } catch {
      return false;
    }
  }

  private installedBytes(id: string): number | undefined {
    if (!this.isInstalled(id)) return undefined;
    return getTtsCatalogModel(id)?.sizeBytes;
  }

  getState(): TtsState {
    const supported = !!this.addon();
    const activeId = this.config.ttsModel;
    const models: TtsModelView[] = TTS_CATALOG.map((model) => {
      const installed = this.isInstalled(model.id);
      const install = this.installs.get(model.id);
      const error = this.errors.get(model.id);
      let status: TtsModelStatus = installed ? 'installed' : error ? 'error' : 'available';
      let progress: number | undefined;
      let received: number | undefined;
      if (install) {
        status = 'installing';
        received = install.received;
        progress = install.total > 0 ? Math.min(100, (install.received / install.total) * 100) : 0;
      }
      const active = installed && activeId === model.id;
      return {
        id: model.id,
        name: model.name,
        author: model.author,
        description: model.description,
        sourceUrl: model.sourceUrl,
        license: model.license,
        licenseUrl: model.licenseUrl,
        sizeBytes: model.sizeBytes,
        speakers: model.speakers,
        tags: model.tags,
        recommended: model.recommended,
        attribution: model.attribution,
        status,
        installed,
        active,
        progress,
        installedBytes: install ? received : this.installedBytes(model.id),
        error: status === 'error' ? error : undefined,
      };
    });
    const active = models.find((model) => model.active) ?? null;
    return {
      supported,
      engineError: supported ? undefined : this.addonError || 'Voice engine unavailable.',
      models,
      activeModelId: active?.id ?? null,
      speaker: this.config.ttsSpeaker,
      speed: this.config.ttsSpeed,
      installingId: this.installs.keys().next().value ?? null,
    };
  }

  private assertModel(id: string): TtsCatalogModel {
    const model = getTtsCatalogModel(id);
    if (!model) throw new Error('Unknown voice model.');
    return model;
  }

  /** Download all files into a temp directory, verify them, then move into place. */
  private async runInstall(model: TtsCatalogModel, task: InstallTask): Promise<void> {
    const finalDir = this.modelDir(model.id);
    const tmpDir = path.join(this.modelsDir, `.installing-${model.id}`);
    fs.rmSync(tmpDir, { recursive: true, force: true });
    fs.mkdirSync(tmpDir, { recursive: true });
    let lastEmit = 0;
    let completed = 0;
    try {
      // Fail early with a clear message rather than halfway through a download.
      try {
        const stats = fs.statfsSync(app.getPath('userData'));
        const free = Number(stats.bavail) * Number(stats.bsize);
        if (Number.isFinite(free) && free < model.sizeBytes * 1.1) {
          this.errors.set(model.id, 'There is not enough free disk space to install this voice.');
          this.emit();
          fs.rmSync(tmpDir, { recursive: true, force: true });
          return;
        }
      } catch {
        // statfs is best-effort; the download itself still reports ENOSPC.
      }
      for (const file of model.files) {
        if (task.controller.signal.aborted) throw new Error('cancelled');
        let lastError: unknown = null;
        for (let attempt = 1; attempt <= 3; attempt += 1) {
          if (task.controller.signal.aborted) throw new Error('cancelled');
          task.received = completed;
          try {
            await this.downloadFile(
              file,
              path.join(tmpDir, file.name),
              (bytes) => {
                task.received += bytes;
                const now = Date.now();
                if (now - lastEmit > 120) {
                  lastEmit = now;
                  this.emit();
                }
              },
              task.controller.signal,
            );
            lastError = null;
            break;
          } catch (err) {
            if (task.controller.signal.aborted) throw err;
            lastError = err;
            if (attempt < 3) {
              await new Promise((resolve) => setTimeout(resolve, 600 * attempt));
            }
          }
        }
        if (lastError) throw lastError;
        completed += file.size;
        task.received = completed;
        this.emit();
        if (task.controller.signal.aborted) throw new Error('cancelled');
      }
      fs.writeFileSync(
        path.join(tmpDir, 'manifest.json'),
        JSON.stringify(
          {
            id: model.id,
            name: model.name,
            version: 1,
            installedAt: Date.now(),
            files: model.files.map((file) => ({ name: file.name, size: file.size, sha256: file.sha256 })),
          },
          null,
          2,
        ),
        'utf8',
      );
      fs.rmSync(finalDir, { recursive: true, force: true });
      fs.renameSync(tmpDir, finalDir);
      this.errors.delete(model.id);
      if (!this.config.ttsModel || !this.isInstalled(this.config.ttsModel)) {
        const speaker = this.config.ttsSpeaker;
        this.config.update({
          ttsModel: model.id,
          ttsSpeaker: speaker < model.speakers.length ? speaker : 0,
        });
      }
    } catch (err) {
      fs.rmSync(tmpDir, { recursive: true, force: true });
      if (task.controller.signal.aborted) {
        // A cancelled install is not an error state.
      } else {
        console.error('[tts] Install failed:', err);
        this.errors.set(model.id, friendlyInstallError(err));
      }
    }
  }

  private async downloadFile(
    file: TtsCatalogFile,
    dest: string,
    onBytes: (bytes: number) => void,
    signal: AbortSignal,
  ): Promise<void> {
    if (signal.aborted) throw new Error('cancelled');
    const timeout = AbortSignal.timeout(FILE_TIMEOUT_MS);
    const combined = AbortSignal.any([signal, timeout]);
    const response = await net.fetch(file.url, {
      signal: combined,
      headers: { 'User-Agent': 'Miyo/1.2' },
    });
    if (!response.ok || !response.body) {
      throw new Error(`Hugging Face returned HTTP ${response.status} for ${file.name}.`);
    }
    const out = fs.createWriteStream(dest);
    const hash = crypto.createHash('sha256');
    let size = 0;
    try {
      const reader = response.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (combined.aborted) throw new Error(signal.aborted ? 'cancelled' : 'download timed out');
        const chunk = Buffer.from(value);
        hash.update(chunk);
        size += chunk.length;
        onBytes(chunk.length);
        if (!out.write(chunk)) await once(out, 'drain');
      }
      await new Promise<void>((resolve, reject) => {
        out.end((err?: Error | null) => (err ? reject(err) : resolve()));
      });
    } catch (err) {
      out.destroy();
      fs.rmSync(dest, { force: true });
      throw err;
    }
    if (size !== file.size) {
      throw new Error(`Size mismatch for ${file.name}: expected ${file.size}, received ${size}.`);
    }
    if (hash.digest('hex') !== file.sha256) {
      throw new Error(`Checksum mismatch for ${file.name}.`);
    }
  }

  async install(id: string): Promise<TtsState> {
    const model = this.assertModel(id);
    if (this.isInstalled(id)) {
      if (!this.isInstalled(this.config.ttsModel)) {
        this.config.update({ ttsModel: id, ttsSpeaker: 0 });
      }
      this.emit();
      return this.getState();
    }
    const existing = this.installs.get(id);
    if (existing) {
      await existing.promise;
      return this.getState();
    }
    this.errors.delete(id);
    const task: InstallTask = {
      controller: new AbortController(),
      total: model.sizeBytes,
      received: 0,
      promise: Promise.resolve(),
    };
    this.installs.set(id, task);
    this.emit();
    task.promise = this.runInstall(model, task).finally(() => {
      this.installs.delete(id);
      this.emit();
    });
    await task.promise;
    return this.getState();
  }

  async cancelInstall(id: string): Promise<TtsState> {
    const task = this.installs.get(id);
    if (task) {
      task.controller.abort();
      await task.promise.catch(() => undefined);
    }
    return this.getState();
  }

  async remove(id: string): Promise<TtsState> {
    this.assertModel(id);
    const task = this.installs.get(id);
    if (task) {
      task.controller.abort();
      await task.promise.catch(() => undefined);
    }
    this.errors.delete(id);
    const wasActive = this.config.ttsModel === id;
    if (this.engine?.modelId === id) this.disposeEngine();
    fs.rmSync(this.modelDir(id), { recursive: true, force: true });
    if (wasActive) {
      const next = TTS_CATALOG.find((model) => model.id !== id && this.isInstalled(model.id));
      this.config.update({ ttsModel: next?.id ?? '', ttsSpeaker: 0 });
    }
    this.emit();
    return this.getState();
  }

  async select(id: string): Promise<TtsState> {
    const model = this.assertModel(id);
    if (!this.isInstalled(id)) throw new Error('Install this voice model before using it.');
    this.errors.delete(id);
    const speaker = this.config.ttsSpeaker;
    this.config.update({
      ttsModel: id,
      ttsSpeaker: speaker < model.speakers.length ? speaker : 0,
    });
    if (this.engine?.modelId !== id) this.disposeEngine();
    this.emit();
    return this.getState();
  }

  private disposeEngine(): void {
    if (this.idleTimer) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
    this.engine = null;
  }

  private scheduleIdleUnload(): void {
    if (this.idleTimer) clearTimeout(this.idleTimer);
    this.idleTimer = setTimeout(() => {
      this.idleTimer = null;
      this.engine = null;
    }, ENGINE_IDLE_MS);
    this.idleTimer.unref?.();
  }

  private buildEngineConfig(model: TtsCatalogModel, dir: string): unknown {
    const abs = (name: string) => path.join(dir, name);
    const files = model.engineConfig;
    if (model.engine === 'supertonic') {
      return {
        model: {
          supertonic: {
            durationPredictor: abs(files.durationPredictor),
            textEncoder: abs(files.textEncoder),
            vectorEstimator: abs(files.vectorEstimator),
            vocoder: abs(files.vocoder),
            ttsJson: abs(files.ttsJson),
            unicodeIndexer: abs(files.unicodeIndexer),
            voiceStyle: abs(files.voiceStyle),
          },
          debug: false,
          numThreads: 4,
          provider: 'cpu',
        },
        maxNumSentences: 1,
      };
    }
    if (model.engine === 'vits') {
      return {
        model: {
          vits: {
            model: abs(files.model),
            tokens: abs(files.tokens),
            lexicon: abs(files.lexicon),
          },
          debug: false,
          numThreads: 4,
          provider: 'cpu',
        },
        maxNumSentences: 1,
      };
    }
    throw new Error('Unsupported voice engine.');
  }

  private async getEngine(model: TtsCatalogModel): Promise<SherpaTts> {
    if (this.engine?.modelId === model.id) return this.engine.tts;
    this.disposeEngine();
    const addon = this.addon();
    if (!addon) throw new Error(this.addonError || 'Voice engine unavailable.');
    if (!this.isInstalled(model.id)) throw new Error('Voice model files are missing.');
    const tts = await addon.OfflineTts.createAsync(this.buildEngineConfig(model, this.modelDir(model.id)));
    this.engine = { modelId: model.id, tts };
    return tts;
  }

  private async synthesize(clean: string): Promise<SpeakResult> {
    const model = getTtsCatalogModel(this.config.ttsModel);
    if (!model) {
      return {
        ok: false,
        code: 'NO_VOICE',
        error: 'No voice model is installed yet. Add one in Settings → Voice.',
      };
    }
    if (!this.isInstalled(model.id)) {
      return {
        ok: false,
        code: 'NOT_INSTALLED',
        error: 'The selected voice model is missing. Reinstall it in Settings → Voice.',
      };
    }
    const speaker = clamp(this.config.ttsSpeaker, 0, Math.max(0, model.speakers.length - 1));
    const speed = clamp(this.config.ttsSpeed, 0.7, 1.5);
    const cacheKey = `${model.id}|${speaker}|${speed}|${clean}`;
    const cached = this.audioCache.get(cacheKey);
    if (cached) {
      this.audioCache.delete(cacheKey);
      this.audioCache.set(cacheKey, cached);
      return { ok: true, ...cached, cached: true };
    }
    try {
      const addon = this.addon();
      if (!addon) {
        return {
          ok: false,
          code: 'ENGINE',
          error: 'The local voice engine is unavailable. Reinstall Miyo or check Settings → Voice.',
        };
      }
      const tts = await this.getEngine(model);
      const generationOptions: Record<string, unknown> = { sid: speaker, speed };
      if (model.generation.numSteps) generationOptions.numSteps = model.generation.numSteps;
      if (model.generation.lang) {
        // Stable seed -> byte-identical replays and a reliable in-memory cache.
        const seed = crypto.createHash('sha256').update(cacheKey).digest().readUInt32BE(0) & 0x7fffffff;
        generationOptions.extra = { lang: model.generation.lang, seed };
      }
      const generationConfig = new addon.GenerationConfig(generationOptions);
      const audio = await tts.generateAsync({
        text: clean,
        // Electron's N-API environment disallows external ArrayBuffers; the
        // addon defaults this to true, so it must be set explicitly.
        enableExternalBuffer: false,
        generationConfig,
      });
      if (!audio?.samples?.length || !audio.sampleRate) {
        throw new Error('The voice engine returned no audio.');
      }
      const trimmed = trimSilence(audio.samples, audio.sampleRate);
      const wav = encodeWav(trimmed, audio.sampleRate);
      const entry: CachedAudio = {
        audioBase64: wav.toString('base64'),
        mime: 'audio/wav',
        durationMs: Math.round((trimmed.length / audio.sampleRate) * 1000),
      };
      this.audioCache.set(cacheKey, entry);
      while (this.audioCache.size > maxCacheSize()) {
        const oldest = this.audioCache.keys().next().value;
        if (oldest === undefined) break;
        this.audioCache.delete(oldest);
      }
      this.scheduleIdleUnload();
      return { ok: true, ...entry };
    } catch (err) {
      console.error('[tts] Synthesis failed:', err);
      this.disposeEngine();
      return { ok: false, code: 'ENGINE', error: friendlySpeakError(err) };
    }
  }

  /**
   * Serialize synthesis requests: one OfflineTts handle must never generate
   * concurrently. Rapid clicks wait their turn; the renderer ignores stale
   * responses. Cached clips bypass the queue entirely.
   */
  async speak(text: string): Promise<SpeakResult> {
    const clean = text.replace(/\s+/g, ' ').trim();
    if (!clean) return { ok: false, code: 'TEXT', error: 'Nothing to read aloud.' };
    if (clean.length > MAX_TEXT_LENGTH) {
      return { ok: false, code: 'TEXT', error: 'That passage is too long to read aloud at once.' };
    }
    const model = getTtsCatalogModel(this.config.ttsModel);
    if (!model) {
      return {
        ok: false,
        code: 'NO_VOICE',
        error: 'No voice model is installed yet. Add one in Settings → Voice.',
      };
    }
    if (!this.isInstalled(model.id)) {
      return {
        ok: false,
        code: 'NOT_INSTALLED',
        error: 'The selected voice model is missing. Reinstall it in Settings → Voice.',
      };
    }
    const speaker = clamp(this.config.ttsSpeaker, 0, Math.max(0, model.speakers.length - 1));
    const speed = clamp(this.config.ttsSpeed, 0.7, 1.5);
    const cached = this.audioCache.get(`${model.id}|${speaker}|${speed}|${clean}`);
    if (cached) return this.synthesize(clean);
    const run = this.speakQueue.then(
      () => this.synthesize(clean),
      () => this.synthesize(clean),
    );
    this.speakQueue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }
}
