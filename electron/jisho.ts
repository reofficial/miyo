import { app, net } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import type { JishoLookupResponse, JishoResult, JishoSense } from '../shared/types';

const JISHO_ENDPOINT = 'https://jisho.org/api/v1/search/words?keyword=';
const USER_AGENT = 'Yomu/1.0 (Japanese reader; local desktop app)';
const MAX_CACHE_ENTRIES = 2500;

interface RawJapanese {
  word?: string;
  reading?: string;
}

interface RawSense {
  english_definitions?: string[];
  parts_of_speech?: string[];
  tags?: string[];
  info?: string[];
  links?: unknown[];
}

interface RawEntry {
  slug?: string;
  is_common?: boolean;
  tags?: string[];
  jlpt?: string[];
  japanese?: RawJapanese[];
  senses?: RawSense[];
  attribution?: { jmdict?: boolean; jmnedict?: boolean; dbpedia?: unknown };
}

interface JishoApiResponse {
  meta?: { status?: number };
  data?: RawEntry[];
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function normalizeQuery(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim();
}

function formatJlpt(raw: string[] | undefined): string[] {
  const out = new Set<string>();
  for (const item of raw || []) {
    const match = /jlpt-n(\d)/i.exec(item);
    if (match) out.add(`N${match[1]}`);
  }
  return [...out].sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)));
}

function pickVariant(entry: RawEntry, query: string): { word: string; reading: string } | null {
  const variants = entry.japanese || [];
  if (!variants.length) return null;
  const exact =
    variants.find((v) => (v.word || '') === query) ||
    variants.find((v) => (v.reading || '') === query) ||
    variants.find((v) => (v.word || '').toLowerCase() === query.toLowerCase()) ||
    variants.find((v) => (v.reading || '').toLowerCase() === query.toLowerCase());
  const chosen = exact || variants[0];
  const word = chosen.word || '';
  const reading = chosen.reading || '';
  return { word: word || reading || query, reading: reading || word || query };
}

function isWikipediaSense(sense: RawSense): boolean {
  return [...(sense.tags || []), ...(sense.parts_of_speech || [])].includes('Wikipedia definition');
}

function scoreEntry(entry: RawEntry, query: string, index: number): number {
  let score = 0;
  const variants = entry.japanese || [];
  const lower = query.toLowerCase();
  if (variants.some((v) => (v.word || '') === query)) score += 100;
  if (variants.some((v) => (v.reading || '') === query)) score += 92;
  if (variants.some((v) => (v.word || '').toLowerCase() === lower)) score += 60;
  if (variants.some((v) => (v.reading || '').toLowerCase() === lower)) score += 55;
  if (entry.is_common) score += 14;
  const senses = entry.senses || [];
  if (senses.length && senses.every(isWikipediaSense)) score -= 35;
  // Earlier results are usually more relevant.
  score += Math.max(0, 8 - index);
  return score;
}

function entryToResult(entry: RawEntry, query: string, matched: boolean): JishoResult | null {
  const variant = pickVariant(entry, query);
  if (!variant) return null;
  const allSenses = entry.senses || [];
  const nonWikipedia = allSenses.filter((s) => !isWikipediaSense(s));
  const source = nonWikipedia.length ? nonWikipedia : allSenses;
  const senses: JishoSense[] = source.slice(0, 8).map((s) => ({
    english: (s.english_definitions || []).filter(Boolean).slice(0, 6),
    partsOfSpeech: (s.parts_of_speech || []).filter((p) => p && p !== 'Wikipedia definition'),
    tags: (s.tags || []).filter((t) => t && t !== 'Wikipedia definition'),
    info: (s.info || []).filter(Boolean).join('; ') || undefined,
  }));
  return {
    query,
    matched,
    word: variant.word,
    reading: variant.reading,
    isCommon: !!entry.is_common,
    jlpt: formatJlpt(entry.jlpt),
    tags: (entry.tags || []).filter(Boolean),
    senses,
    jishoUrl: `https://jisho.org/search/${encodeURIComponent(query)}`,
    fetchedAt: Date.now(),
  };
}

export function parseJishoResponse(query: string, payload: unknown): JishoResult | null {
  const data = (payload as JishoApiResponse)?.data;
  if (!Array.isArray(data) || data.length === 0) return null;
  let bestIndex = 0;
  let bestScore = -Infinity;
  data.slice(0, 12).forEach((entry, index) => {
    const score = scoreEntry(entry, query, index);
    if (score > bestScore) {
      bestScore = score;
      bestIndex = index;
    }
  });
  const entry = data[bestIndex];
  const exact = (entry.japanese || []).some(
    (v) => (v.word || '') === query || (v.reading || '') === query,
  );
  return entryToResult(entry, query, exact);
}

export class JishoService {
  private cache = new Map<string, JishoResult>();
  private cachePath: string;
  private saveTimer: NodeJS.Timeout | null = null;
  private inflight = new Map<string, Promise<JishoLookupResponse>>();
  private queue: string[] = [];
  private queued = new Set<string>();
  private activeWorkers = 0;
  private maxWorkers = 2;
  private onPrefetchResult: ((query: string, result: JishoResult | null) => void) | null = null;

  constructor() {
    this.cachePath = path.join(app.getPath('userData'), 'jisho-cache.json');
    this.loadCache();
  }

  setPrefetchListener(listener: (query: string, result: JishoResult | null) => void): void {
    this.onPrefetchResult = listener;
  }

  private loadCache(): void {
    try {
      if (!fs.existsSync(this.cachePath)) return;
      const raw = JSON.parse(fs.readFileSync(this.cachePath, 'utf8')) as Record<string, JishoResult>;
      const entries = Object.entries(raw).sort((a, b) => (b[1].fetchedAt || 0) - (a[1].fetchedAt || 0));
      for (const [key, value] of entries.slice(0, MAX_CACHE_ENTRIES)) {
        if (value && Array.isArray(value.senses)) this.cache.set(key, value);
      }
    } catch (err) {
      console.warn('[jisho] Could not read cache:', err);
    }
  }

  private scheduleSave(): void {
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      try {
        const sorted = [...this.cache.entries()]
          .sort((a, b) => (b[1].fetchedAt || 0) - (a[1].fetchedAt || 0))
          .slice(0, MAX_CACHE_ENTRIES);
        const obj: Record<string, JishoResult> = {};
        for (const [key, value] of sorted) obj[key] = value;
        fs.mkdirSync(path.dirname(this.cachePath), { recursive: true });
        fs.writeFileSync(this.cachePath, JSON.stringify(obj), 'utf8');
      } catch (err) {
        console.warn('[jisho] Could not write cache:', err);
      }
    }, 1200);
    this.saveTimer.unref?.();
  }

  private trimCache(): void {
    if (this.cache.size <= MAX_CACHE_ENTRIES) return;
    const sorted = [...this.cache.entries()].sort(
      (a, b) => (a[1].fetchedAt || 0) - (b[1].fetchedAt || 0),
    );
    const remove = this.cache.size - MAX_CACHE_ENTRIES;
    for (let i = 0; i < remove; i++) this.cache.delete(sorted[i][0]);
  }

  async lookup(rawTerm: string): Promise<JishoLookupResponse> {
    const query = normalizeQuery(rawTerm);
    if (!query || query.length > 80) {
      return { ok: false, error: 'That word cannot be looked up.' };
    }
    const cached = this.cache.get(query);
    if (cached) return { ok: true, result: cached };
    const pending = this.inflight.get(query);
    if (pending) return pending;

    const promise = this.fetchFromJisho(query).finally(() => {
      this.inflight.delete(query);
    });
    this.inflight.set(query, promise);
    return promise;
  }

  private async fetchFromJisho(query: string): Promise<JishoLookupResponse> {
    const url = JISHO_ENDPOINT + encodeURIComponent(query);
    let lastError = 'Jisho could not be reached. Check your internet connection.';
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const response = await net.fetch(url, {
          method: 'GET',
          headers: {
            'User-Agent': USER_AGENT,
            Accept: 'application/json',
          },
        });
        if (response.status === 429) {
          lastError = 'Jisho is rate-limiting lookups. Try again in a moment.';
          await sleep(900 * (attempt + 1));
          continue;
        }
        if (!response.ok) {
          lastError = `Jisho returned an error (HTTP ${response.status}).`;
          if (response.status >= 500) {
            await sleep(500);
            continue;
          }
          break;
        }
        const text = await response.text();
        let payload: unknown;
        try {
          payload = JSON.parse(text);
        } catch {
          lastError = 'Jisho returned something unexpected. Try again in a moment.';
          await sleep(600);
          continue;
        }
        const result = parseJishoResponse(query, payload);
        if (!result) {
          const empty: JishoResult = {
            query,
            matched: false,
            word: query,
            reading: '',
            isCommon: false,
            jlpt: [],
            tags: [],
            senses: [],
            jishoUrl: `https://jisho.org/search/${encodeURIComponent(query)}`,
            fetchedAt: Date.now(),
          };
          this.cache.set(query, empty);
          this.scheduleSave();
          return { ok: true, result: empty };
        }
        this.cache.set(query, result);
        this.trimCache();
        this.scheduleSave();
        return { ok: true, result };
      } catch (err) {
        lastError =
          err instanceof Error && err.name === 'AbortError'
            ? 'Jisho took too long to respond.'
            : 'Jisho could not be reached. Check your internet connection.';
        await sleep(400);
      }
    }
    return { ok: false, error: lastError };
  }

  /**
   * Warm the cache in the background. Results are pushed through the prefetch
   * listener so the renderer can update cards without another request.
   */
  prefetch(terms: string[], limit = 28): void {
    let added = 0;
    for (const raw of terms) {
      const term = normalizeQuery(raw);
      if (!term || this.cache.has(term) || this.inflight.has(term) || this.queued.has(term)) continue;
      this.queued.add(term);
      this.queue.push(term);
      added++;
      if (added >= limit) break;
    }
    this.pump();
  }

  private pump(): void {
    while (this.activeWorkers < this.maxWorkers && this.queue.length > 0) {
      const term = this.queue.shift()!;
      this.activeWorkers++;
      this.lookup(term)
        .then((response) => {
          this.onPrefetchResult?.(term, response.ok ? response.result ?? null : null);
        })
        .catch(() => {
          this.onPrefetchResult?.(term, null);
        })
        .finally(() => {
          this.queued.delete(term);
          this.activeWorkers--;
          // A brief pause keeps prefetching polite to jisho.org.
          setTimeout(() => this.pump(), 140);
        });
    }
  }
}
