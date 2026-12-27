/**
 * Local Japanese OCR — parent side.
 *
 * The actual PP-OCRv6 pipeline runs in an Electron utility process
 * (`ocr-worker.cjs`). The worker owns onnxruntime-node and its ORT 1.31 DLL,
 * while the main process keeps sherpa-onnx-node's ORT 1.28 DLL for voice. That
 * avoids the DLL load-order conflict between the two runtimes and lets the
 * worker be restarted or fail without affecting the rest of Miyo.
 */
import { app, nativeImage, utilityProcess, type UtilityProcess } from 'electron';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import * as OpenCC from 'opencc-js';
import type { OcrLine, OcrRawResult } from '../shared/types';

export const LOCAL_OCR_LABEL = 'PP-OCRv6 small';

export interface LocalOcrStatus {
  available: boolean;
  version: string;
  error?: string;
  lastError?: string;
}

interface WorkerLine {
  text: string;
  confidence: number;
  vertical?: boolean;
  bbox: [number, number, number, number];
}

interface WorkerResult {
  type: 'result';
  id: number;
  ok: boolean;
  lines?: WorkerLine[];
  timings?: Record<string, number>;
  error?: string;
  pid?: number;
}

interface PendingRequest {
  resolve: (result: WorkerResult) => void;
  reject: (error: Error) => void;
  timer: NodeJS.Timeout;
}

const MODEL_FILES = ['PP-OCRv6_det_small.onnx', 'PP-OCRv6_rec_small.onnx', 'ppocrv6_dict.txt'];
const MODEL_SHA256: Record<string, string> = {
  'PP-OCRv6_det_small.onnx': '090f04abcd9d9a7498bc4ebf677e4cb9bdce1fe4197ddb7e529f1ef44e1ff94f',
  'PP-OCRv6_rec_small.onnx': '6f327246b50388f3c176ae304bd95767ea6dc0c9ae92153ef8cbe210b3c14884',
  'ppocrv6_dict.txt': 'b5f2bfe2bdd9448429e3e82b51c789775d9b42f2403d082b00662eb77e401c5d',
};
const WORKER_READY_TIMEOUT_MS = 45_000;
const OCR_TIMEOUT_MS = 45_000;
const JA_CHAR = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/;

/** Offscreen selections can be huge; keep IPC payloads bounded. */
const MAX_PIXELS = 12_000_000;

let worker: UtilityProcess | null = null;
let workerReady: Promise<void> | null = null;
let pending = new Map<number, PendingRequest>();
let nextRequestId = 1;
let lastWorkerError: string | null = null;
let quitting = false;
let verifiedFiles: { ok: boolean; error?: string } | null = null;

function appRoot(): string {
  return app.getAppPath();
}

function modelDir(): string {
  return app.isPackaged
    ? path.join(process.resourcesPath, 'ocr')
    : path.join(appRoot(), 'resources', 'ocr');
}

function workerScriptPath(): string {
  return app.isPackaged
    ? path.join(process.resourcesPath, 'ocr', 'ocr-worker.cjs')
    : path.join(appRoot(), 'dist', 'main', 'ocr-worker.cjs');
}

function ortModulePath(): string {
  // Resolve through app.asar even in packaged builds: the worker lives outside
  // the archive, and Node's resolution from app.asar.unpacked cannot find
  // onnxruntime-node's dependencies (e.g. onnxruntime-common). Electron's
  // asar-aware loader redirects the native binding and DLL to the unpacked copy.
  return path.join(appRoot(), 'node_modules', 'onnxruntime-node');
}

function missingLocalFiles(): string | null {
  if (verifiedFiles) return verifiedFiles.ok ? null : verifiedFiles.error || null;
  const dir = modelDir();
  for (const name of MODEL_FILES) {
    const file = path.join(dir, name);
    if (!fs.existsSync(file)) {
      verifiedFiles = { ok: false, error: `Local OCR model file is missing: ${name}. Reinstall Miyo.` };
      return verifiedFiles.error ?? null;
    }
    try {
      const digest = crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
      if (digest !== MODEL_SHA256[name]) {
        verifiedFiles = {
          ok: false,
          error: `Local OCR model file failed its integrity check: ${name}. Reinstall Miyo.`,
        };
        return verifiedFiles.error ?? null;
      }
    } catch (err) {
      verifiedFiles = {
        ok: false,
        error: `Could not verify local OCR model ${name}: ${err instanceof Error ? err.message : String(err)}`,
      };
      return verifiedFiles.error ?? null;
    }
  }
  if (!fs.existsSync(workerScriptPath())) {
    verifiedFiles = { ok: false, error: 'Local OCR worker is missing. Reinstall Miyo.' };
    return verifiedFiles.error ?? null;
  }
  if (!fs.existsSync(path.join(ortModulePath(), 'package.json'))) {
    verifiedFiles = { ok: false, error: 'Local OCR runtime is missing. Reinstall Miyo.' };
    return verifiedFiles.error ?? null;
  }
  verifiedFiles = { ok: true };
  return null;
}

export function getLocalOcrStatus(): LocalOcrStatus {
  const missing = missingLocalFiles();
  if (missing) return { available: false, version: LOCAL_OCR_LABEL, error: missing };
  return {
    available: true,
    version: LOCAL_OCR_LABEL,
    ...(lastWorkerError ? { lastError: lastWorkerError } : {}),
  };
}

function killWorker(reason: string): void {
  const child = worker;
  worker = null;
  workerReady = null;
  if (pending.size) {
    const error = new Error(reason);
    for (const request of pending.values()) {
      clearTimeout(request.timer);
      request.reject(error);
    }
    pending = new Map();
  }
  if (child) {
    try {
      child.kill();
    } catch {
      /* ignore */
    }
  }
}

async function ensureWorker(): Promise<void> {
  if (worker && workerReady) return workerReady;
  const missing = missingLocalFiles();
  if (missing) throw new Error(missing);

  let child: UtilityProcess;
  try {
    child = utilityProcess.fork(workerScriptPath(), [], {
      serviceName: 'Miyo OCR',
      env: {
        ...process.env,
        MIYO_OCR_DIR: modelDir(),
        MIYO_OCR_ORT_MODULE: ortModulePath(),
      },
      stdio: 'pipe',
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    lastWorkerError = message;
    throw new Error(`Could not start the local OCR engine: ${message}`);
  }

  worker = child;
  let resolveReady: () => void;
  let rejectReady: (err: Error) => void;
  let settled = false;
  const readyPromise = new Promise<void>((resolve, reject) => {
    resolveReady = resolve;
    rejectReady = reject;
  });
  workerReady = readyPromise;

  const readyTimer = setTimeout(() => {
    if (settled) return;
    settled = true;
    lastWorkerError = 'OCR engine took too long to start.';
    killWorker(lastWorkerError);
    rejectReady(new Error(lastWorkerError));
  }, WORKER_READY_TIMEOUT_MS);

  const failWorker = (message: string) => {
    lastWorkerError = message;
    if (!settled) {
      settled = true;
      clearTimeout(readyTimer);
      rejectReady(new Error(message));
    }
    if (worker === child) {
      worker = null;
      workerReady = null;
    }
    if (pending.size) {
      for (const request of pending.values()) {
        clearTimeout(request.timer);
        request.reject(new Error(message));
      }
      pending = new Map();
    }
  };

  child.on('message', (message: unknown) => {
    const msg = message as
      | { type: 'ready'; pid?: number; loadTimings?: Record<string, unknown> }
      | { type: 'fatal'; error?: string; pid?: number }
      | WorkerResult
      | null;
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'ready') {
      if (!settled) {
        settled = true;
        clearTimeout(readyTimer);
        lastWorkerError = null;
        resolveReady();
      }
      return;
    }
    if (msg.type === 'fatal') {
      const message = msg.error || 'Local OCR engine failed to start.';
      failWorker(message);
      return;
    }
    if (msg.type === 'result') {
      const request = pending.get(msg.id);
      if (!request) return;
      pending.delete(msg.id);
      clearTimeout(request.timer);
      request.resolve(msg);
    }
  });

  child.on('exit', (code: number) => {
    const message = `Local OCR engine stopped unexpectedly (code ${code}).`;
    if (worker !== child) {
      // Already replaced or intentionally killed.
      if (!settled) {
        settled = true;
        clearTimeout(readyTimer);
        rejectReady(new Error(message));
      }
      return;
    }
    failWorker(message);
  });
  child.on('error', (type: string, location: string) => {
    const message = `Local OCR engine crashed (${type}${location ? ` at ${location}` : ''}).`;
    failWorker(message);
  });

  child.stderr?.on('data', (chunk: Buffer | string) => {
    const text = String(chunk).trim();
    if (text && process.env.MIYO_OCR_DEBUG) console.error('[ocr-worker]', text);
  });

  try {
    await readyPromise;
  } catch (err) {
    if (worker === child) {
      worker = null;
      workerReady = null;
    }
    throw err;
  }
}

function toRgb(imagePath: string): { rgb: Buffer; width: number; height: number } {
  const image = nativeImage.createFromPath(imagePath);
  if (image.isEmpty()) throw new Error('Could not decode the captured image for OCR.');
  const { width, height } = image.getSize();
  if (!width || !height) throw new Error('The captured image was empty.');
  if (width * height > MAX_PIXELS) {
    throw new Error('That selection is too large for the local OCR engine. Select a smaller area.');
  }
  const bgra = image.toBitmap();
  const rgb = Buffer.allocUnsafe(width * height * 3);
  for (let i = 0, j = 0; i + 3 < bgra.length && j + 2 < rgb.length; i += 4, j += 3) {
    rgb[j] = bgra[i + 2];
    rgb[j + 1] = bgra[i + 1];
    rgb[j + 2] = bgra[i];
  }
  return { rgb, width, height };
}

/**
 * The multilingual PP-OCRv6 recogniser occasionally returns a Chinese variant
 * for a Japanese kanji (时間, 攻擊力). This app is Japanese-only, so normalise
 * traditional/simplified forms to Japanese shinjitai after recognition. OpenCC
 * leaves kana, punctuation and existing Japanese text untouched.
 */
let toJapanese: ((text: string) => string) | null = null;
function normalizeJapaneseOrthography(text: string): string {
  if (!text) return text;
  if (!toJapanese) {
    try {
      const t2jp = OpenCC.Converter({ from: 't', to: 'jp' });
      const cn2jp = OpenCC.Converter({ from: 'cn', to: 'jp' });
      toJapanese = (value: string) => cn2jp(t2jp(value));
    } catch {
      toJapanese = (value: string) => value;
    }
  }
  return toJapanese(text);
}

function isNoiseLine(line: WorkerLine): boolean {
  const text = line.text.trim();
  if (!text) return true;
  // A stray single glyph like "1" or "_" from a bubble border or page gutter.
  if (text.length === 1 && !JA_CHAR.test(text)) return true;
  if (text.length <= 2 && !JA_CHAR.test(text) && line.confidence < 0.8) return true;
  return false;
}

/**
 * Recognise an image with the bundled local model. `imagePath` is the
 * prepared capture (already upscaled and sharpened by the capture pipeline).
 */
export async function recognizeLocalImage(imagePath: string): Promise<OcrRawResult> {
  const missing = missingLocalFiles();
  if (missing) throw new Error(missing);
  const { rgb, width, height } = toRgb(imagePath);
  await ensureWorker();
  if (quitting) throw new Error('Miyo is closing.');
  const activeWorker = worker;
  if (!activeWorker) throw new Error('Local OCR engine is not running.');

  const id = nextRequestId++;
  const startedAt = Date.now();
  const result = await new Promise<WorkerResult>((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      lastWorkerError = 'Local OCR timed out.';
      killWorker(lastWorkerError);
      reject(new Error('Local OCR timed out.'));
    }, OCR_TIMEOUT_MS);
    pending.set(id, { resolve, reject, timer });
    activeWorker.postMessage({ type: 'ocr', id, rgb, width, height });
  });

  if (!result.ok) {
    throw new Error(result.error || 'Local OCR failed.');
  }
  lastWorkerError = null;
  const rawLines = Array.isArray(result.lines) ? result.lines : [];
  const lines: OcrLine[] = rawLines
    .filter((line) => !isNoiseLine(line))
    .map((line) => {
      const [x1, y1, x2, y2] = line.bbox || [0, 0, 0, 0];
      const x = Math.min(x1, x2);
      const y = Math.min(y1, y2);
      return {
        text: normalizeJapaneseOrthography(line.text.trim()),
        x,
        y,
        width: Math.abs(x2 - x1),
        height: Math.abs(y2 - y1),
        words: [],
      };
    })
    .filter((line) => line.text.length > 0 && line.width > 0 && line.height > 0);

  let weight = 0;
  let confidence = 0;
  for (const line of rawLines) {
    if (isNoiseLine(line)) continue;
    const w = Math.max(1, line.text.trim().length);
    weight += w;
    confidence += line.confidence * w;
  }

  return {
    text: lines.map((line) => line.text).join('\n'),
    width,
    height,
    language: 'ja',
    lines,
    engine: 'local',
    confidence: weight ? confidence / weight : 0,
    durationMs: Date.now() - startedAt,
  };
}

/** Stop the worker (called on app quit). */
export function shutdownLocalOcr(): void {
  quitting = true;
  killWorker('Miyo is closing.');
}

/** Lets tests inspect startup diagnostics without loading any models. */
export function getLocalOcrLastError(): string | null {
  return lastWorkerError;
}
