import { app } from 'electron';
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { OcrLine, OcrRawResult, OcrStatus, OcrWord } from '../shared/types';
import { getLocalOcrStatus, recognizeLocalImage } from './ocr-local';

const SCRIPT_NAME = 'ocr.ps1';

function helperPath(): string {
  return app.isPackaged
    ? path.join(process.resourcesPath, 'helpers', SCRIPT_NAME)
    : path.join(app.getAppPath(), 'resources', SCRIPT_NAME);
}

function powershellPath(): string {
  const root = process.env.SystemRoot || 'C:\\Windows';
  return path.join(root, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
}

interface PsResult {
  code: number | null;
  stdout: string;
  stderr: string;
}

function runPowerShell(args: string[], timeoutMs: number): Promise<PsResult> {
  return new Promise((resolve) => {
    if (process.platform !== 'win32') {
      resolve({ code: -1, stdout: '', stderr: 'Windows OCR is only available on Windows.' });
      return;
    }
    let stdout = '';
    let stderr = '';
    let settled = false;
    const child = spawn(
      powershellPath(),
      ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', helperPath(), ...args],
      { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] },
    );
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try {
        child.kill();
      } catch {
        /* ignore */
      }
      resolve({ code: -1, stdout, stderr: stderr || 'OCR timed out.' });
    }, timeoutMs);

    child.stdout.on('data', (chunk) => {
      stdout += String(chunk);
    });
    child.stderr.on('data', (chunk) => {
      stderr += String(chunk);
    });
    child.on('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ code: -1, stdout, stderr: err.message });
    });
    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ code, stdout, stderr });
    });
  });
}

let cachedWindowsStatus: OcrStatus | null = null;

/**
 * Windows OCR (Windows.Media.Ocr via the PowerShell helper) is Miyo's fallback
 * engine. The primary engine is the bundled local PP-OCRv6 model.
 */
async function getWindowsOcrStatus(force = false): Promise<OcrStatus> {
  if (cachedWindowsStatus && !force) return cachedWindowsStatus;
  if (process.platform !== 'win32') {
    cachedWindowsStatus = { available: false, japaneseAvailable: false, languages: [], error: 'Windows OCR is only available on Windows.' };
    return cachedWindowsStatus;
  }
  try {
    if (!fs.existsSync(helperPath())) {
      cachedWindowsStatus = { available: false, japaneseAvailable: false, languages: [], error: 'Windows OCR helper is missing.' };
      return cachedWindowsStatus;
    }
    const { stdout, stderr } = await runPowerShell(['-List'], 20000);
    const start = stdout.indexOf('{');
    const end = stdout.lastIndexOf('}');
    if (start < 0 || end < start) {
      cachedWindowsStatus = {
        available: false,
        japaneseAvailable: false,
        languages: [],
        error: stderr.trim() || 'Windows OCR did not respond.',
      };
      return cachedWindowsStatus;
    }
    const parsed = JSON.parse(stdout.slice(start, end + 1)) as { ok: boolean; languages?: string[]; error?: string };
    if (!parsed.ok) {
      cachedWindowsStatus = {
        available: false,
        japaneseAvailable: false,
        languages: [],
        error: parsed.error || 'Windows OCR is unavailable.',
      };
      return cachedWindowsStatus;
    }
    const languages = parsed.languages || [];
    const japaneseAvailable = languages.some((tag) => tag.toLowerCase() === 'ja' || tag.toLowerCase().startsWith('ja-'));
    cachedWindowsStatus = { available: true, japaneseAvailable, languages };
    return cachedWindowsStatus;
  } catch (err) {
    cachedWindowsStatus = {
      available: false,
      japaneseAvailable: false,
      languages: [],
      error: err instanceof Error ? err.message : 'Windows OCR is unavailable.',
    };
    return cachedWindowsStatus;
  }
}

export async function getOcrStatus(force = false): Promise<OcrStatus> {
  const local = getLocalOcrStatus();
  const windows = await getWindowsOcrStatus(force);
  const localEngineAvailable = local.available;
  const windowsOcrAvailable = windows.available;
  const windowsJapaneseAvailable = windows.japaneseAvailable;
  const available = localEngineAvailable || windowsOcrAvailable;
  const japaneseAvailable = localEngineAvailable || windowsJapaneseAvailable;
  const engine = localEngineAvailable ? 'local' : windowsOcrAvailable ? 'windows' : undefined;
  const localEngineError = local.error || local.lastError;
  const error = available
    ? undefined
    : local.error || windows.error || 'OCR is not available on this PC.';
  return {
    available,
    japaneseAvailable,
    languages: windows.languages,
    ...(error ? { error } : {}),
    ...(engine ? { engine } : {}),
    localEngineAvailable,
    localEngineVersion: local.version,
    ...(localEngineError ? { localEngineError } : {}),
    windowsOcrAvailable,
    windowsJapaneseAvailable,
  };
}

export class OcrError extends Error {
  code: string;
  constructor(message: string, code = 'OCR_FAILED') {
    super(message);
    this.name = 'OcrError';
    this.code = code;
  }
}

/** Windows OCR fallback — also used when MIYO_OCR_ENGINE=windows. */
async function recognizeWindowsImageFile(imagePath: string, language = 'ja'): Promise<OcrRawResult> {
  const status = await getWindowsOcrStatus();
  if (!status.available) {
    throw new OcrError(status.error || 'Windows OCR is not available on this PC.', 'OCR_UNAVAILABLE');
  }
  if (language.toLowerCase().startsWith('ja') && !status.japaneseAvailable) {
    throw new OcrError(
      'The Japanese OCR language pack is not installed. Open Windows Settings → Time & language → Language & region → Add a language → 日本語 (Japanese) and include the OCR feature.',
      'OCR_LANGUAGE_MISSING',
    );
  }
  const outputPath = path.join(os.tmpdir(), `miyo-ocr-${crypto.randomUUID()}.json`);
  try {
    const { code, stderr } = await runPowerShell(
      ['-ImagePath', imagePath, '-Language', language, '-OutputPath', outputPath],
      35000,
    );
    let parsed: (OcrRawResult & { ok: boolean; error?: string }) | null = null;
    if (fs.existsSync(outputPath)) {
      try {
        parsed = JSON.parse(fs.readFileSync(outputPath, 'utf8'));
      } catch {
        parsed = null;
      }
    }
    if (!parsed) {
      throw new OcrError(
        stderr.trim() || `Windows OCR exited unexpectedly (code ${code ?? 'unknown'}).`,
        'OCR_FAILED',
      );
    }
    if (!parsed.ok) {
      throw new OcrError(parsed.error || 'Windows OCR failed.', 'OCR_FAILED');
    }
    return {
      text: parsed.text || '',
      width: parsed.width || 0,
      height: parsed.height || 0,
      language: parsed.language || language,
      lines: Array.isArray(parsed.lines) ? parsed.lines : [],
      engine: 'windows',
    };
  } finally {
    try {
      fs.unlinkSync(outputPath);
    } catch {
      /* ignore */
    }
  }
}

/** Explicit escape hatch for tests and troubleshooting: auto | local | windows. */
function ocrEnginePreference(): 'auto' | 'local' | 'windows' {
  const value = (process.env.MIYO_OCR_ENGINE || '').trim().toLowerCase();
  return value === 'local' || value === 'windows' ? value : 'auto';
}

function countJapaneseChars(text: string): number {
  let count = 0;
  for (const ch of text) if (JA_CHAR.test(ch)) count++;
  return count;
}

function localResultAcceptable(raw: OcrRawResult): boolean {
  const text = raw.text.trim();
  if (!raw.lines.length || !text) return false;
  if (countJapaneseChars(text) > 0) return true;
  // A confident Latin/number read is valid; a low-confidence non-Japanese read
  // may be a misread selection, so let Windows OCR have a look.
  return (raw.confidence ?? 1) >= 0.8;
}

function chooseOcrResult(localRaw: OcrRawResult, windowsRaw: OcrRawResult): OcrRawResult {
  const localJapanese = countJapaneseChars(localRaw.text);
  const windowsJapanese = countJapaneseChars(windowsRaw.text);
  if (windowsJapanese > localJapanese) return windowsRaw;
  const localLength = localRaw.text.replace(/\s+/g, '').length;
  const windowsLength = windowsRaw.text.replace(/\s+/g, '').length;
  if (windowsJapanese === localJapanese && windowsLength > localLength * 1.15) return windowsRaw;
  return localRaw;
}

/**
 * Recognise an image file. The bundled local model is primary; Windows OCR is
 * attempted automatically when the local engine is missing, fails, returns
 * nothing, or returns a low-confidence non-Japanese read.
 */
export async function recognizeImageFile(imagePath: string, language = 'ja'): Promise<OcrRawResult> {
  const prefer = ocrEnginePreference();
  const localStatus = getLocalOcrStatus();
  let localRaw: OcrRawResult | null = null;
  let localError: unknown = null;

  if (prefer !== 'windows' && localStatus.available) {
    try {
      localRaw = await recognizeLocalImage(imagePath);
    } catch (err) {
      localError = err;
    }
  }
  if (prefer === 'local') {
    if (localRaw) return localRaw;
    throw new OcrError(
      localError instanceof Error ? localError.message : localStatus.error || 'Local OCR failed.',
      'OCR_FAILED',
    );
  }
  if (localRaw && localResultAcceptable(localRaw)) return localRaw;

  let windowsRaw: OcrRawResult | null = null;
  let windowsError: unknown = null;
  try {
    windowsRaw = await recognizeWindowsImageFile(imagePath, language);
  } catch (err) {
    windowsError = err;
  }

  if (prefer === 'windows') {
    if (windowsRaw) return windowsRaw;
    throw windowsError instanceof OcrError
      ? windowsError
      : new OcrError(windowsError instanceof Error ? windowsError.message : 'Windows OCR failed.', 'OCR_FAILED');
  }
  if (windowsRaw) {
    return localRaw ? chooseOcrResult(localRaw, windowsRaw) : windowsRaw;
  }
  if (localRaw) return localRaw;

  if (localStatus.available && localError) {
    const localMessage = localError instanceof Error ? localError.message : 'Local OCR failed.';
    const fallbackMessage = windowsError instanceof Error ? windowsError.message : 'Windows OCR is unavailable.';
    throw new OcrError(
      `Local OCR could not read that selection (${localMessage}). ${fallbackMessage}`,
      windowsError instanceof OcrError ? windowsError.code : 'OCR_FAILED',
    );
  }
  if (windowsError instanceof OcrError) throw windowsError;
  throw new OcrError(
    windowsError instanceof Error ? windowsError.message : 'OCR is unavailable on this PC.',
    'OCR_UNAVAILABLE',
  );
}

/* -------------------------- OCR text reconstruction ------------------------- */

const JA_NO_SPACE = /[\u3000-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uff00-\uffef々〆ヵヶー]/;
const JA_CHAR = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff々〆ヵヶ]/;
const SENTENCE_END = /[。．.!?！？…」』）)\]】〉》”’]$/;

function isJa(ch: string | undefined): boolean {
  return !!ch && JA_NO_SPACE.test(ch);
}

function median(values: number[]): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function buildLineFromWords(words: OcrWord[]): string {
  const sorted = [...words].filter((w) => w && w.text).sort((a, b) => a.x - b.x);
  let out = '';
  let prev: OcrWord | null = null;
  for (const word of sorted) {
    const text = word.text;
    if (!prev) {
      out += text;
      prev = word;
      continue;
    }
    const prevLast = out.slice(-1);
    const curFirst = text.slice(0, 1);
    const gap = word.x - (prev.x + prev.width);
    const heightRef = Math.max(prev.height, word.height, 8);
    const prevCharW = prev.width / Math.max(prev.text.length, 1);
    const curCharW = word.width / Math.max(text.length, 1);
    const widthRef = Math.max(Math.min(prevCharW, curCharW), heightRef * 0.45);
    let addSpace: boolean;
    if (isJa(prevLast) && isJa(curFirst)) {
      // Windows OCR splits Japanese into single-character "words"; the spaces it
      // puts between them are an artifact, not real word boundaries.
      addSpace = false;
    } else if (isJa(prevLast) !== isJa(curFirst)) {
      addSpace = gap > Math.max(0.34 * heightRef, 0.28 * widthRef);
    } else {
      // Latin / digits: join single characters that OCR separated inside a word
      // (e.g. "O C R") but preserve real word spaces.
      addSpace = gap > Math.max(0.3 * heightRef, 0.22 * widthRef);
    }
    if (addSpace) out += ' ';
    out += text;
    prev = word;
  }
  return out.replace(/\s+/g, ' ').trim();
}

/**
 * Vertical Japanese columns are returned by Windows OCR as lines that are much
 * taller than they are wide, with the words ordered top-to-bottom. Build their
 * text along the y axis (no spaces between kana/kanji) rather than the x axis.
 */
function buildVerticalLineFromWords(words: OcrWord[]): string {
  const sorted = [...words].filter((w) => w && w.text).sort((a, b) => a.y - b.y || a.x - b.x);
  let out = '';
  let prev: OcrWord | null = null;
  for (const word of sorted) {
    const text = word.text;
    if (!prev) {
      out += text;
      prev = word;
      continue;
    }
    const prevLast = out.slice(-1);
    const curFirst = text.slice(0, 1);
    const gap = word.y - (prev.y + prev.height);
    const crossRef = Math.max(prev.width, word.width, 8);
    const prevCharH = prev.height / Math.max(prev.text.length, 1);
    const curCharH = word.height / Math.max(text.length, 1);
    const advanceRef = Math.max(Math.min(prevCharH, curCharH), crossRef * 0.45);
    let addSpace: boolean;
    if (isJa(prevLast) && isJa(curFirst)) {
      addSpace = false;
    } else if (isJa(prevLast) !== isJa(curFirst)) {
      addSpace = gap > Math.max(0.34 * crossRef, 0.28 * advanceRef);
    } else {
      addSpace = gap > Math.max(0.3 * crossRef, 0.22 * advanceRef);
    }
    if (addSpace) out += ' ';
    out += text;
    prev = word;
  }
  return out.replace(/\s+/g, ' ').trim();
}

function fallbackLineText(line: OcrLine): string {
  let out = '';
  const text = (line.text || '').replace(/\u3000/g, ' ').replace(/[ \t]+/g, ' ').trim();
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === ' ' && i > 0 && i < text.length - 1) {
      const prev = text[i - 1];
      const next = text[i + 1];
      if (JA_NO_SPACE.test(prev) && JA_NO_SPACE.test(next)) continue;
    }
    out += ch;
  }
  return out.trim();
}

export interface CleanOcrResult {
  text: string;
  lines: string[];
  lineCount: number;
  hasJapanese: boolean;
}

interface CleanLine {
  text: string;
  left: number;
  right: number;
  top: number;
  bottom: number;
  width: number;
  height: number;
  centerX: number;
  centerY: number;
  vertical: boolean;
  words: OcrWord[];
}

/** Join horizontal OCR lines into paragraphs using vertical gaps. */
function paragraphsFromHorizontalLines(lines: CleanLine[]): string[] {
  if (!lines.length) return [];
  const medianHeight = median(lines.map((l) => l.height).filter((h) => h > 0)) || 24;
  const paragraphs: string[] = [];
  let current = lines[0].text;

  for (let i = 1; i < lines.length; i++) {
    const prev = lines[i - 1];
    const line = lines[i];
    const gap = line.top - prev.bottom;
    const prevEnds = SENTENCE_END.test(prev.text);
    const paragraphBreak = gap > 4 * medianHeight || (gap > 2.15 * medianHeight && prevEnds);
    if (paragraphBreak) {
      paragraphs.push(current);
      current = line.text;
    } else {
      const last = current.slice(-1);
      const first = line.text.slice(0, 1);
      const needsSpace = !isJa(last) && !isJa(first) && !/[-\/]$/.test(current);
      current += (needsSpace ? ' ' : '') + line.text;
    }
  }
  paragraphs.push(current);
  return paragraphs;
}

/**
 * Windows OCR occasionally splits one tall vertical column into two
 * overlapping line segments when there is a large gap in the middle (for
 * example after "第一話　"). Merge lines that share almost the same x position
 * and overlap vertically, de-duplicating glyphs recognised twice.
 */
function mergeVerticalColumnLines(lines: CleanLine[]): CleanLine[] {
  if (lines.length < 2) return lines;
  const thickness = median(lines.map((l) => l.width).filter((w) => w > 0)) || 24;
  const byX = [...lines].sort((a, b) => a.centerX - b.centerX || a.top - b.top);
  const xGroups: CleanLine[][] = [];
  for (const line of byX) {
    const group = xGroups[xGroups.length - 1];
    const anchor = group?.[0];
    if (group && anchor && Math.abs(line.centerX - anchor.centerX) < 0.65 * thickness) {
      group.push(line);
    } else {
      xGroups.push([line]);
    }
  }

  const merged: CleanLine[] = [];
  for (const group of xGroups) {
    group.sort((a, b) => a.top - b.top);
    const segments: CleanLine[][] = [];
    for (const line of group) {
      const seg = segments[segments.length - 1];
      if (seg && line.top - seg[seg.length - 1].bottom <= 0.5 * thickness) {
        seg.push(line);
      } else {
        segments.push([line]);
      }
    }
    for (const seg of segments) {
      if (seg.length === 1) {
        merged.push(seg[0]);
        continue;
      }
      const words = seg.flatMap((l) => l.words);
      if (!words.length) {
        const text = seg.map((l) => l.text).join('');
        const left = Math.min(...seg.map((l) => l.left));
        const right = Math.max(...seg.map((l) => l.right));
        const top = Math.min(...seg.map((l) => l.top));
        const bottom = Math.max(...seg.map((l) => l.bottom));
        merged.push({
          text,
          left,
          right,
          top,
          bottom,
          width: right - left,
          height: bottom - top,
          centerX: (left + right) / 2,
          centerY: (top + bottom) / 2,
          vertical: true,
          words,
        });
        continue;
      }
      // Group words at the same vertical position (often the same glyph read
      // twice, e.g. a component and a whole character) and keep the largest.
      const sortedWords = [...words].sort((a, b) => a.y - b.y || a.x - b.x);
      const wordGroups: OcrWord[][] = [];
      for (const word of sortedWords) {
        const cluster = wordGroups.find((g) =>
          g.some((w) => {
            const overlap = Math.min(w.y + w.height, word.y + word.height) - Math.max(w.y, word.y);
            return overlap > 0.45 * Math.min(w.height, word.height);
          }),
        );
        if (cluster) cluster.push(word);
        else wordGroups.push([word]);
      }
      const chosen = wordGroups
        .map((g) => g.reduce((best, w) => (w.width * w.height > best.width * best.height ? w : best)))
        .sort((a, b) => a.y - b.y || a.x - b.x);
      const text = buildVerticalLineFromWords(chosen);
      const left = Math.min(...chosen.map((w) => w.x));
      const right = Math.max(...chosen.map((w) => w.x + w.width));
      const top = Math.min(...chosen.map((w) => w.y));
      const bottom = Math.max(...chosen.map((w) => w.y + w.height));
      merged.push({
        text,
        left,
        right,
        top,
        bottom,
        width: right - left,
        height: bottom - top,
        centerX: (left + right) / 2,
        centerY: (top + bottom) / 2,
        vertical: true,
        words: chosen,
      });
    }
  }
  return merged;
}

/**
 * Vertical Japanese is read right-to-left, top-to-bottom. Columns that belong
 * to the same speech bubble or paragraph are close together; a wide horizontal
 * gap starts a new block. Wrapped columns inside a block are concatenated in
 * reading order.
 */
function verticalBlocks(lines: CleanLine[]): string[] {
  if (!lines.length) return [];
  const sorted = [...lines].sort((a, b) => b.centerX - a.centerX || a.top - b.top);
  const thickness = median(sorted.map((l) => l.width).filter((w) => w > 0)) || 24;
  const blocks: CleanLine[][] = [];

  for (const line of sorted) {
    const block = blocks[blocks.length - 1];
    if (!block) {
      blocks.push([line]);
      continue;
    }
    const prev = block[block.length - 1];
    const gap = prev.left - line.right;
    const yShift = Math.abs(line.centerY - prev.centerY);
    if (gap > 1.7 * thickness || (gap > 0.9 * thickness && yShift > 4 * thickness)) {
      blocks.push([line]);
    } else {
      block.push(line);
    }
  }

  return blocks.map((block) => {
    let text = '';
    for (const line of block) {
      if (!text) {
        text = line.text;
        continue;
      }
      const last = text.slice(-1);
      const first = line.text.slice(0, 1);
      const needsSpace = /[A-Za-z0-9]/.test(last) && /[A-Za-z0-9]/.test(first);
      text += (needsSpace ? ' ' : '') + line.text;
    }
    return text;
  });
}

/**
 * Rebuild natural Japanese text from Windows OCR's line + word geometry.
 * Horizontal soft-wrapped lines are joined and large vertical gaps become
 * paragraph breaks. Vertical columns (manga, tategaki) are detected from their
 * tall, narrow line boxes, read right-to-left and grouped into blocks.
 */
export function cleanOcrResult(raw: OcrRawResult): CleanOcrResult {
  const lines = (raw.lines || [])
    .map((line): CleanLine | null => {
      const words = Array.isArray(line.words) ? line.words : [];
      let left = line.x || 0;
      let top = line.y || 0;
      let width = line.width || 0;
      let height = line.height || 0;

      if (words.length) {
        const ws = words.filter((w) => w.width > 0 || w.height > 0);
        if (ws.length) {
          left = Math.min(...ws.map((w) => w.x));
          top = Math.min(...ws.map((w) => w.y));
          const right = Math.max(...ws.map((w) => w.x + w.width));
          const bottom = Math.max(...ws.map((w) => w.y + w.height));
          width = right - left;
          height = bottom - top;
        }
      }
      const verticalShape = width > 0 && height > 0 && height > width * 1.35;
      const text = words.length
        ? verticalShape
          ? buildVerticalLineFromWords(words)
          : buildLineFromWords(words)
        : fallbackLineText(line);
      if (!text) return null;
      return {
        text,
        left,
        right: left + width,
        top,
        bottom: top + height,
        width,
        height,
        centerX: left + width / 2,
        centerY: top + height / 2,
        vertical: verticalShape && text.length > 1,
        words,
      };
    })
    .filter((line): line is CleanLine => line !== null);

  if (!lines.length) {
    return { text: '', lines: [], lineCount: 0, hasJapanese: false };
  }

  const verticalLines = lines.filter((l) => l.vertical);
  const horizontalLines = lines.filter((l) => !l.vertical);
  const totalChars = lines.reduce((n, l) => n + l.text.length, 0);
  const verticalChars = verticalLines.reduce((n, l) => n + l.text.length, 0);
  const verticalLayout = verticalLines.length > 0 && verticalChars >= totalChars * 0.5;
  const mergedVerticalLines = mergeVerticalColumnLines(verticalLines);

  let paragraphs: string[];
  if (verticalLayout) {
    const thickness = median(mergedVerticalLines.map((l) => l.width).filter((w) => w > 0)) || 24;
    const verticalTop = Math.min(...mergedVerticalLines.map((l) => l.top));
    const sortedHorizontal = [...horizontalLines].sort((a, b) => a.top - b.top);
    // A horizontal heading above the columns is read first; anything else that
    // was recognised horizontally is kept after the columns.
    const heading = sortedHorizontal.filter((l) => l.centerY < verticalTop + thickness);
    const trailing = sortedHorizontal.filter((l) => l.centerY >= verticalTop + thickness);
    paragraphs = [
      ...paragraphsFromHorizontalLines(heading),
      ...verticalBlocks(mergedVerticalLines),
      ...paragraphsFromHorizontalLines(trailing),
    ];
  } else {
    paragraphs = paragraphsFromHorizontalLines(horizontalLines);
    if (mergedVerticalLines.length) paragraphs.push(...verticalBlocks(mergedVerticalLines));
  }

  const joined = paragraphs.filter((p) => p.trim()).join('\n\n');
  const text = tidyOcrJapanesePunctuation(joined);
  return {
    text,
    lines: lines.map((l) => l.text),
    lineCount: lines.length,
    hasJapanese: JA_CHAR.test(text),
  };
}

const JA_PUNCTUATION = /[。、，．！？!?…「」『』（）()【】〈〉《》〔〕“”‘’・]/;

/**
 * Windows OCR sometimes leaves spaces around punctuation and renders Japanese
 * "？" / "！" as ASCII. Tidy both without touching intentional spaces between
 * Japanese and Latin words.
 */
export function tidyOcrJapanesePunctuation(input: string): string {
  return input
    .split('\n')
    .map((line) => {
      const chars = Array.from(line);
      for (let i = 0; i < chars.length; i++) {
        if (chars[i] !== '?' && chars[i] !== '!') continue;
        let prevIndex = i - 1;
        while (prevIndex >= 0 && /[ \u3000]/.test(chars[prevIndex])) prevIndex--;
        let nextIndex = i + 1;
        while (nextIndex < chars.length && /[ \u3000]/.test(chars[nextIndex])) nextIndex++;
        const nearJapanese = isJa(chars[prevIndex]) || isJa(chars[nextIndex]);
        if (nearJapanese) chars[i] = chars[i] === '?' ? '？' : '！';
      }
      const converted = chars.join('');
      let out = '';
      for (let i = 0; i < converted.length; i++) {
        const ch = converted[i];
        if (ch !== ' ' && ch !== '\u3000') {
          out += ch;
          continue;
        }
        let j = i;
        while (j < converted.length && (converted[j] === ' ' || converted[j] === '\u3000')) j++;
        const prev = out.slice(-1);
        const next = converted[j];
        const dropSpace =
          !!prev &&
          !!next &&
          ((isJa(prev) && isJa(next)) ||
            (isJa(prev) && JA_PUNCTUATION.test(next)) ||
            (JA_PUNCTUATION.test(prev) && isJa(next)));
        if (!dropSpace) out += ' ';
        i = j - 1;
      }
      return out;
    })
    .join('\n');
}

export function hasJapanese(text: string): boolean {
  return JA_CHAR.test(text);
}
