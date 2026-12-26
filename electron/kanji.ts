import fs from 'node:fs';
import path from 'node:path';
import type {
  KanjiDetail,
  KanjiExample,
  KanjiInfo,
  KanjiStrokeData,
} from '../shared/types';
import { isKanji } from '../shared/kanji-text';

interface RawKanjiInfo {
  strokes?: number;
  grade?: number | null;
  jlpt?: number | null;
  radical?: string | null;
  radicalNumber?: number | null;
  on?: string[];
  kun?: string[];
  meanings?: string[];
  components?: string[];
  componentsSource?: string;
  examples?: Array<KanjiExample & { common?: boolean }>;
}

interface RawKanjiStroke {
  viewBox?: string;
  paths?: string[];
}

/**
 * Offline kanji details: KANJIDIC2 metadata + KRADFILE/KanjiVG components +
 * KanjiVG stroke paths. Loaded lazily from resources/kanji; nothing leaves
 * the machine.
 */
export class KanjiStore {
  private index: Record<string, RawKanjiInfo> | null = null;
  private strokes: Record<string, RawKanjiStroke> | null = null;
  private loadError = '';
  private attempted = false;

  constructor(private readonly baseDir: string) {}

  private load(): void {
    if (this.attempted) return;
    this.attempted = true;
    try {
      const indexPath = path.join(this.baseDir, 'index.json');
      const strokesPath = path.join(this.baseDir, 'strokes.json');
      if (!fs.existsSync(indexPath) || !fs.existsSync(strokesPath)) {
        throw new Error('Offline kanji data files are missing.');
      }
      this.index = JSON.parse(fs.readFileSync(indexPath, 'utf8')) as Record<string, RawKanjiInfo>;
      this.strokes = JSON.parse(fs.readFileSync(strokesPath, 'utf8')) as Record<string, RawKanjiStroke>;
    } catch (err) {
      this.loadError = err instanceof Error ? err.message : String(err);
      this.index = null;
      this.strokes = null;
      console.error('[kanji] Could not load offline kanji data:', err);
    }
  }

  isAvailable(): boolean {
    this.load();
    return !!this.index && !!this.strokes;
  }

  get(character: string): KanjiDetail | null {
    const chars = Array.from(character ?? '');
    if (chars.length !== 1 || !isKanji(chars[0])) return null;
    const ch = chars[0];
    this.load();
    if (this.loadError) return null;
    const rawInfo = this.index?.[ch];
    const rawStrokes = this.strokes?.[ch];
    if (!rawInfo && !rawStrokes) return null;

    let info: KanjiInfo | null = null;
    if (rawInfo) {
      info = {
        character: ch,
        // Prefer the stroke count that matches the animated paths we show.
        strokes:
          rawStrokes?.paths?.length ??
          (typeof rawInfo.strokes === 'number' ? rawInfo.strokes : 0),
        grade: rawInfo.grade ?? null,
        jlpt: rawInfo.jlpt ?? null,
        radical: rawInfo.radical ?? null,
        on: Array.isArray(rawInfo.on) ? rawInfo.on.filter((item) => typeof item === 'string') : [],
        kun: Array.isArray(rawInfo.kun) ? rawInfo.kun.filter((item) => typeof item === 'string') : [],
        meanings: Array.isArray(rawInfo.meanings)
          ? rawInfo.meanings.filter((item) => typeof item === 'string')
          : [],
        components: Array.isArray(rawInfo.components)
          ? rawInfo.components.filter((item) => typeof item === 'string')
          : [],
        examples: Array.isArray(rawInfo.examples)
          ? rawInfo.examples
              .filter((item) => item && typeof item.word === 'string')
              .map((item) => ({
                word: item.word,
                reading: typeof item.reading === 'string' ? item.reading : '',
                meaning: typeof item.meaning === 'string' ? item.meaning : '',
                ...(item.common ? { common: true } : {}),
              }))
          : [],
      };
    }

    let strokes: KanjiStrokeData | null = null;
    if (rawStrokes && Array.isArray(rawStrokes.paths) && rawStrokes.paths.length > 0) {
      strokes = {
        character: ch,
        viewBox: typeof rawStrokes.viewBox === 'string' && rawStrokes.viewBox ? rawStrokes.viewBox : '0 0 109 109',
        paths: rawStrokes.paths.filter((item) => typeof item === 'string'),
      };
    }

    if (!info && !strokes) return null;
    return { character: ch, info, strokes };
  }
}
