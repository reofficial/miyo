#!/usr/bin/env node
/**
 * Miyo — offline kanji dataset builder.
 *
 * Sources (all open-licensed, downloaded to .scratch/kanji-raw and cached):
 *   - KANJIDIC2       https://www.edrdg.org/kanjidic/kanjidic2.xml.gz
 *                     © James William Breen / EDRDG, CC BY-SA 4.0
 *   - KRADFILE (u)    https://www.edrdg.org/pub/Nihongo/kradfile-u.gz
 *                     © Michael Raine, James Breen, EDRDG, James Rose, KanjiCafe.com, CC BY-SA 4.0
 *   - KanjiVG         https://github.com/KanjiVG/kanjivg/releases/tag/r20260714
 *                     © Ulrich Apel and contributors, CC BY-SA 3.0
 *   - JMdict          https://www.edrdg.org/pub/Nihongo/JMdict_e.gz
 *                     © James William Breen / EDRDG, CC BY-SA 4.0 (only for optional example words)
 *
 * Outputs (resources/kanji/):
 *   index.json   compact map kanji -> metadata/components/examples
 *   strokes.json compact map kanji -> { viewBox, paths[] } (KanjiVG stroke order)
 *   meta.json    source versions/hashes, coverage, license pointers, validation summary
 *
 * Usage:
 *   node scripts/build-kanji-data.mjs              # build (cache first, download if needed)
 *   node scripts/build-kanji-data.mjs --refresh    # re-download all sources, then build
 *   node scripts/build-kanji-data.mjs --offline    # never download; fail if cache is missing
 *   node scripts/build-kanji-data.mjs --no-examples# skip JMdict/example words (faster)
 *   node scripts/build-kanji-data.mjs --help
 *
 * Node >= 20 (uses built-in fetch, zlib, crypto; no npm dependencies).
 * The app itself never runs this script: it only reads the generated JSON files.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CACHE_DIR = path.join(ROOT, ".scratch", "kanji-raw");
const OUT_DIR = path.join(ROOT, "resources", "kanji");
const LOCK_FILE = path.join(CACHE_DIR, "sources.lock.json");

const ARGS = new Set(process.argv.slice(2));
if (ARGS.has("--help") || ARGS.has("-h")) {
  console.log(`Miyo kanji dataset builder

Usage: node scripts/build-kanji-data.mjs [options]

  --refresh       Re-download all source archives (default: reuse .scratch/kanji-raw cache)
  --offline       Never access the network; fail if a cached source is missing
  --no-examples   Skip JMdict example words (metadata, components and strokes only)
  --help, -h      Show this help

Sources are cached in .scratch/kanji-raw/ with a sources.lock.json (URL, SHA-256, retrieval date).
Outputs are written to resources/kanji/: index.json, strokes.json, meta.json.
See resources/kanji/README.md and .scratch/kanji-report.md for schema, coverage and licenses.`);
  process.exit(0);
}
const REFRESH = ARGS.has("--refresh");
const OFFLINE = ARGS.has("--offline");
const EXAMPLES_ENABLED = !ARGS.has("--no-examples");
const UNKNOWN_ARGS = [...ARGS].filter((a) => !["--refresh", "--offline", "--no-examples", "--help", "-h"].includes(a));
if (UNKNOWN_ARGS.length) {
  console.error(`Unknown option(s): ${UNKNOWN_ARGS.join(" ")} (try --help)`);
  process.exit(2);
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------
const KVG_VIEWBOX = "0 0 109 109";
const KANJIVG_RELEASE = {
  tag: "r20260714",
  commit: "d95a97627fd9fe5b2c8d06ca81e38149609c0c1e",
  released: "2026-07-14",
};

const SOURCE_DEFS = [
  {
    id: "kanjidic2",
    file: "kanjidic2.xml.gz",
    url: "https://www.edrdg.org/kanjidic/kanjidic2.xml.gz",
    title: "KANJIDIC2",
    publisher: "Electronic Dictionary Research and Development Group (EDRDG)",
    copyright: "© James William Breen and the Electronic Dictionary Research and Development Group (EDRDG)",
    license: "CC BY-SA 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
    upstream: "https://www.edrdg.org/wiki/index.php/KANJIDIC_Project",
    usedFor: "readings (on/kun), English meanings, grade, legacy JLPT level, stroke count, classical radical number",
  },
  {
    id: "kradfile",
    file: "kradfile-u.gz",
    url: "https://www.edrdg.org/pub/Nihongo/kradfile-u.gz",
    title: "KRADFILE (kradfile-u, 13,108-character merger of kradfile, kradfile2 and 952 JIS X 0213 decompositions)",
    publisher: "Electronic Dictionary Research and Development Group (EDRDG)",
    copyright: "© 2001–2009 Michael Raine, James Breen, EDRDG (Monash University), James Rose, KanjiCafe.com",
    license: "CC BY-SA 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
    upstream: "https://www.edrdg.org/edrdg/licence.html",
    usedFor: "component fallback when KanjiVG has no usable component hierarchy (mostly atomic kanji and KANJIDIC2-only characters)",
  },
  {
    id: "kanjivg",
    file: "kanjivg-20260714.xml.gz",
    url: "https://github.com/KanjiVG/kanjivg/releases/download/r20260714/kanjivg-20260714.xml.gz",
    title: "KanjiVG (legacy single-file XML release)",
    publisher: "KanjiVG project — Ulrich Apel and contributors",
    copyright: "© 2009–2026 Ulrich Apel and KanjiVG contributors",
    license: "CC BY-SA 3.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/3.0/",
    upstream: "https://kanjivg.tagaini.net/",
    releaseTag: KANJIVG_RELEASE.tag,
    releaseCommit: KANJIVG_RELEASE.commit,
    releaseDate: KANJIVG_RELEASE.released,
    usedFor: "stroke-order paths, per-kanji viewBox, and the primary top-level component hierarchy (kvg:element groups)",
  },
  {
    id: "jmdict",
    file: "JMdict_e.gz",
    url: "https://www.edrdg.org/pub/Nihongo/JMdict_e.gz",
    title: "JMdict (English edition)",
    publisher: "Electronic Dictionary Research and Development Group (EDRDG)",
    copyright: "© James William Breen and the Electronic Dictionary Research and Development Group (EDRDG)",
    license: "CC BY-SA 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
    upstream: "https://www.edrdg.org/wiki/index.php/JMdict-EDICT_Dictionary_Project",
    usedFor: "optional common example words (word + reading + short English gloss)",
  },
];

// Canonical Kangxi radical glyphs, derived from Unicode's Kangxi Radicals block
// (U+2F00–U+2FD5 = radicals 1–214 in order), NFKC-normalized to unified ideographs.
const RADICAL_CHARS = Array.from({ length: 214 }, (_, i) => String.fromCodePoint(0x2f00 + i).normalize("NFKC"));
for (const r of RADICAL_CHARS) {
  if ([...r].length !== 1) throw new Error(`Radical table is malformed: ${JSON.stringify(r)}`);
}

// KanjiVG and KRADFILE sometimes use CJK Radicals Supplement / kana-shaped glyphs
// for components (e.g. ⻖ for 阝, ⺤ for 爪, マ for the 予-top shape). These are real
// source components; equivalent shapes are mapped to their unified CJK glyphs for
// consistent display, while shape-only kana/stroke components (マ, コ, ⺌, ⺍, ⺄,
// ㇁, ㇆, …) are kept as used by the sources. Documented in README/report.
const KVG_NORMALIZE = {
  "⺕": "彐",
  "⺤": "爪",
  "⺨": "犭",
  "⻖": "阝",
  "⻏": "阝",
  "⻌": "辶",
  "⻞": "飠",
  "⺦": "丬",
  "⺗": "心",
  "⺷": "羊",
  "⺶": "羊",
  "⺅": "亻",
  "⺾": "艹",
  "辶": "辶",
  "㇒": "丿",
};
// A few KanjiVG component glyphs are not present in Noto Sans JP (the app's JP
// font) nor in the usual Windows CJK fallbacks (Yu Gothic, Microsoft YaHei,
// SimSun, Meiryo) — mostly Ext-B/C/D/E component-only characters. For those we
// descend one level into their KanjiVG children (still source-derived, and
// renderable), e.g. 幸: 土 + 𢆉 -> 土 + 䒑 + 干; 傷: 亻 + 𬀷 -> 亻 + 𠂉 + 昜. If
// the component has no children (友's 𠂇), the kanji falls back to KRADFILE.
const FONT_UNSAFE_COMPONENTS = new Set([
  "𬀷", "𣬉", "𢆶", "𠫯", "𠂇", "𤴡", "𤕻", "𢆉",
  "𪪷", "𣶒", "𦔮", "𡰪", "𠩺", "𡕰", "𩾏", "𥝢",
]);
// KRADFILE additionally writes some strokes as katakana (ノ, ハ, ヨ) or ｜.
const KRAD_NORMALIZE = {
  ...KVG_NORMALIZE,
  "｜": "丨",
  "扎": "扌",
  "𠆢": "人",
  "ノ": "丿",
  "ハ": "八",
  "ヨ": "彐",
};

// JMdict priority tags. nf01 = 500 most frequent news words, nf48 = least frequent band.
const PRIORITY_WEIGHTS = { ichi1: 100, ichi2: 60, news1: 70, news2: 40, spec1: 55, spec2: 50, gai1: 55, gai2: 35 };
const EXCLUDED_SENSE_MISC = new Set([
  "arch", "obs", "obsc", "rare", "sl", "vulg", "derog", "col", "poet", "dated",
  "joc", "sens", "chn", "bra", "m-sl", "net-sl", "male", "female",
]);
const BAD_KANJI_FORM_INFO = new Set(["iK", "oK", "rK", "sK"]); // irregular/old/rare/search-only spellings
const KANA_READING_RE = /^[\u3040-\u30ff\u31f0-\u31ff\u30fc\u30fb]+$/;
// KANJIDIC2 kun readings use "." for okurigana and "-" for affixes (e.g. かたく.な, -び).
const KANJIDIC2_READING_RE = /^[\u3040-\u30ff\u31f0-\u31ff\u30fc\u30fb.\-]+$/;

const SAMPLES = ["頑", "張", "推", "新", "曲", "読", "日", "本", "語", "食"];
const SAMPLE_EXPECTATIONS = {
  頑: {
    strokes: 13, paths: 13, radical: "頁", radicalNumber: 181, grade: 8, jlpt: 1,
    on: ["ガン"], kun: ["かたく.な"], meanings: ["stubborn", "foolish", "firmly"],
    components: ["元", "頁"], examplesInclude: ["頑張る"],
  },
  張: { strokes: 11, paths: 11, radical: "弓", radicalNumber: 57, components: ["弓", "長"], examplesIncludeAny: ["主張", "緊張", "出張", "頑張る"] },
  推: { strokes: 11, paths: 11, radical: "手", radicalNumber: 64, components: ["扌", "隹"], examplesIncludeAny: ["推進", "推薦", "推定", "推す"] },
  新: { strokes: 13, paths: 13, radical: "斤", radicalNumber: 69, components: ["立", "木", "斤"], examplesIncludeAny: ["新聞", "新しい", "新た", "新人"] },
  曲: { strokes: 6, paths: 6, radical: "曰", radicalNumber: 73, components: ["日", "廾"], examplesIncludeAny: ["作曲", "曲", "戯曲"] },
  読: { strokes: 14, paths: 14, radical: "言", radicalNumber: 149, components: ["言", "売"], examplesIncludeAny: ["読む", "読書", "読者"] },
  日: {
    strokes: 4, paths: 4, radical: "日", radicalNumber: 72, grade: 1, jlpt: 4,
    on: ["ニチ", "ジツ"], kun: ["ひ", "-び", "-か"],
    meanings: ["day", "sun", "Japan", "counter for days"], components: ["日"],
    examplesIncludeAny: ["毎日", "今日", "日本", "日頃"],
  },
  本: { strokes: 5, paths: 5, radical: "木", radicalNumber: 75, components: ["木"], examplesIncludeAny: ["基本", "本当", "本", "日本"] },
  語: { strokes: 14, paths: 14, radical: "言", radicalNumber: 149, components: ["言", "吾"], examplesIncludeAny: ["日本語", "英語", "物語", "言語"] },
  食: { strokes: 9, paths: 9, radical: "食", radicalNumber: 184, components: ["食"], examplesIncludeAny: ["食べる", "食事", "食品", "食料"] },
};

// ---------------------------------------------------------------------------
// Small utilities
// ---------------------------------------------------------------------------
const log = (...a) => console.log(...a);
const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");
const todayUtc = () => new Date().toISOString().slice(0, 10);
const cpOrder = (a, b) => {
  const ca = a.codePointAt(0);
  const cb = b.codePointAt(0);
  return ca - cb;
};
const cjkRanges = [[0x3400, 0x4dbf], [0x4e00, 0x9fff], [0xf900, 0xfaff], [0x20000, 0x2fa1f]];
function isCjkGlyph(ch) {
  if ([...ch].length !== 1) return false;
  const cp = ch.codePointAt(0);
  return cjkRanges.some(([a, b]) => cp >= a && cp <= b);
}
// Components may legitimately be CJK Radicals Supplement (⺌ ⻖ …), CJK Strokes
// (㇁ ㇒ …), or shape-only katakana used by KanjiVG/KRADFILE (マ コ …).
function isComponentGlyph(ch) {
  if ([...ch].length !== 1) return false;
  if (isCjkGlyph(ch)) return true;
  const cp = ch.codePointAt(0);
  return (cp >= 0x2e80 && cp <= 0x2fdf) || (cp >= 0x30a0 && cp <= 0x30ff) || (cp >= 0x31c0 && cp <= 0x31ef);
}
function normalizeComponent(ch, map) {
  return map[ch] ?? ch;
}
function xmlDecode(s) {
  return s.replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (_, e) => {
    if (e[0] === "#") {
      return String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
    }
    return { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" }[e.toLowerCase()] ?? "";
  });
}
function parseAttrs(s) {
  const out = {};
  for (const m of s.matchAll(/([A-Za-z_:][\w:.-]*)="([^"]*)"/g)) out[m[1]] = m[2];
  return out;
}
function firstMatch(re, s) {
  const m = re.exec(s);
  return m ? m[1] : null;
}
function normalizeText(s) {
  return s.replace(/\s+/g, " ").trim();
}
function cleanGloss(s) {
  return normalizeText(xmlDecode(s));
}

// ---------------------------------------------------------------------------
// Download / cache
// ---------------------------------------------------------------------------
async function download(url, dest) {
  log(`  ↓ ${url}`);
  let res;
  try {
    res = await fetch(url, {
      redirect: "follow",
      signal: AbortSignal.timeout(180_000),
      headers: { "user-agent": "miyo-kanji-build/1.0 (+https://github.com/reofficial/miyo)" },
    });
  } catch (err) {
    throw new Error(`Download failed for ${url}: ${err.message}`);
  }
  if (!res.ok) throw new Error(`Download failed for ${url}: HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (!buf.length) throw new Error(`Downloaded empty file from ${url}`);
  const tmp = `${dest}.part`;
  writeFileSync(tmp, buf);
  renameSync(tmp, dest);
  return buf;
}

async function ensureSources(defs) {
  mkdirSync(CACHE_DIR, { recursive: true });
  let lock = { sources: {} };
  if (existsSync(LOCK_FILE)) {
    try {
      lock = JSON.parse(readFileSync(LOCK_FILE, "utf8"));
      if (!lock.sources) lock.sources = {};
    } catch {
      log(`! Unreadable cache lock ${path.relative(ROOT, LOCK_FILE)}; rebuilding it`);
      lock = { sources: {} };
    }
  }
  const result = new Map();
  for (const def of defs) {
    const dest = path.join(CACHE_DIR, def.file);
    let downloaded = false;
    if (REFRESH || !existsSync(dest)) {
      if (OFFLINE) {
        throw new Error(`--offline was given but ${path.relative(ROOT, dest)} is not cached. Run without --offline once to download the sources.`);
      }
      await download(def.url, dest);
      downloaded = true;
    }
    const buf = readFileSync(dest);
    const hash = sha256(buf);
    const prev = lock.sources[def.id];
    let retrieved;
    if (!downloaded && prev && prev.sha256 === hash && prev.url === def.url && prev.retrievedAt) {
      retrieved = prev.retrievedAt;
    } else if (!downloaded && prev && prev.sha256 !== hash && prev.url === def.url) {
      log(`! Cache ${def.file} changed on disk; recording its SHA-256 and file date`);
      retrieved = statSync(dest).mtime.toISOString().slice(0, 10);
    } else if (!downloaded) {
      retrieved = statSync(dest).mtime.toISOString().slice(0, 10);
    } else {
      retrieved = todayUtc();
    }
    lock.sources[def.id] = { url: def.url, file: def.file, sha256: hash, bytes: buf.length, retrievedAt: retrieved };
    result.set(def.id, { def, path: dest, sha256: hash, bytes: buf.length, retrievedAt: retrieved });
    log(`  ✓ ${def.file} (${(buf.length / 1024).toFixed(0)} KiB, sha256 ${hash.slice(0, 12)}…, retrieved ${retrieved})`);
  }
  writeFileSync(LOCK_FILE, `${JSON.stringify(lock, null, 2)}\n`);
  return result;
}

function gunzipText(file) {
  return gunzipSync(readFileSync(file)).toString("utf8");
}

// ---------------------------------------------------------------------------
// KANJIDIC2 parser
// ---------------------------------------------------------------------------
function parseKanjidic2(xml) {
  const header = {
    fileVersion: firstMatch(/<file_version>([^<]+)<\/file_version>/, xml),
    databaseVersion: firstMatch(/<database_version>([^<]+)<\/database_version>/, xml),
    dateOfCreation: firstMatch(/<date_of_creation>([^<]+)<\/date_of_creation>/, xml),
  };
  const entries = new Map();
  for (const m of xml.matchAll(/<character>([\s\S]*?)<\/character>/g)) {
    const b = m[1];
    const literal = xmlDecode(firstMatch(/<literal>([\s\S]*?)<\/literal>/, b) ?? "").trim();
    if (!literal) throw new Error("KANJIDIC2 entry without <literal>");
    const on = [];
    const kun = [];
    for (const r of b.matchAll(/<reading r_type="ja_on">([\s\S]*?)<\/reading>/g)) on.push(xmlDecode(r[1]).trim());
    for (const r of b.matchAll(/<reading r_type="ja_kun">([\s\S]*?)<\/reading>/g)) kun.push(xmlDecode(r[1]).trim());
    const meanings = [];
    for (const mm of b.matchAll(/<meaning([^>]*)>([\s\S]*?)<\/meaning>/g)) {
      const lang = firstMatch(/m_lang="([^"]+)"/, mm[1]);
      if (lang && lang !== "en") continue;
      const text = normalizeText(xmlDecode(mm[2]));
      if (text) meanings.push(text);
    }
    const misc = firstMatch(/<misc>([\s\S]*?)<\/misc>/, b) ?? "";
    const gradeM = /<grade>(\d+)<\/grade>/.exec(misc);
    const jlptM = /<jlpt>(\d+)<\/jlpt>/.exec(misc);
    const strokes = [...misc.matchAll(/<stroke_count>(\d+)<\/stroke_count>/g)].map((x) => Number(x[1]));
    const freqM = /<freq>(\d+)<\/freq>/.exec(misc);
    const radM = /<rad_value rad_type="classical">(\d+)<\/rad_value>/.exec(b);
    const radicalNumber = radM ? Number(radM[1]) : null;
    const strokeCount = strokes.length ? strokes[0] : null;
    if (strokeCount == null) throw new Error(`KANJIDIC2 ${literal}: missing <stroke_count>`);
    if (radicalNumber == null || radicalNumber < 1 || radicalNumber > 214) {
      throw new Error(`KANJIDIC2 ${literal}: missing/invalid classical radical (${radicalNumber})`);
    }
    entries.set(literal, {
      on,
      kun,
      meanings,
      grade: gradeM ? Number(gradeM[1]) : null,
      jlpt: jlptM ? Number(jlptM[1]) : null,
      strokeCount,
      strokeCountsAll: strokes,
      radicalNumber,
      frequency: freqM ? Number(freqM[1]) : null,
    });
  }
  return { header, entries };
}

// ---------------------------------------------------------------------------
// KRADFILE parser
// ---------------------------------------------------------------------------
function parseKradfile(text) {
  const entries = new Map();
  let headerLines = [];
  for (const line of text.split(/\r?\n/)) {
    if (line.startsWith("#")) {
      if (headerLines.length < 30) headerLines.push(line.replace(/^#\s?/, "").trimEnd());
      continue;
    }
    if (!line.trim()) continue;
    const m = /^(\S+)\s*:\s*(.*)$/.exec(line);
    if (!m) continue;
    entries.set(m[1], m[2].trim().split(/\s+/).filter(Boolean));
  }
  return { entries, headerLines: headerLines.filter(Boolean) };
}

// ---------------------------------------------------------------------------
// KanjiVG parser (tree for components + flat stroke paths in document order)
// ---------------------------------------------------------------------------
function buildKvgTree(inner) {
  const tokens = inner.match(/<g\b[^>]*>|<\/g>|<path\b[^>]*\/?>/g) ?? [];
  const top = { attrs: {}, children: [], pathCount: 0 };
  const stack = [top];
  for (const t of tokens) {
    if (t.startsWith("<g")) {
      const node = { attrs: parseAttrs(t), children: [], pathCount: 0 };
      stack[stack.length - 1].children.push(node);
      stack.push(node);
    } else if (t === "</g>") {
      if (stack.length <= 1) throw new Error("KanjiVG: unbalanced </g>");
      stack.pop();
    } else {
      stack[stack.length - 1].pathCount++;
    }
  }
  if (stack.length !== 1) throw new Error("KanjiVG: unbalanced <g>");
  if (top.children.length !== 1) throw new Error(`KanjiVG: expected one root <g>, got ${top.children.length}`);
  return top.children[0];
}

function kvgComponents(root, self) {
  const comps = [];
  let weird = false;
  const isIds = (s) => /^[\u2ff0-\u2ffb]/.test(s);
  const isPlaceholder = (s) => /^CDP-/.test(s) || isIds(s);
  const add = (el) => {
    const mapped = normalizeComponent(el, KVG_NORMALIZE);
    if (mapped !== self && isComponentGlyph(mapped) && !comps.includes(mapped)) comps.push(mapped);
  };
  // One-level descent for a component glyph that common fonts cannot render:
  // collect its direct child elements (and the elements of unnamed wrappers).
  const childElements = (group) => {
    const out = [];
    for (const c of group.children) {
      const el = c.attrs["kvg:element"];
      if (el) {
        const mapped = normalizeComponent(el, KVG_NORMALIZE);
        if (mapped !== self && isComponentGlyph(mapped)) out.push(mapped);
      } else {
        for (const cc of c.children) {
          const el2 = cc.attrs["kvg:element"];
          if (el2) {
            const mapped = normalizeComponent(el2, KVG_NORMALIZE);
            if (mapped !== self && isComponentGlyph(mapped)) out.push(mapped);
          }
        }
      }
    }
    return [...new Set(out)];
  };
  const handleGroup = (c) => {
    const el = c.attrs["kvg:element"];
    if (!el) {
      scan(c);
      return;
    }
    const mapped = normalizeComponent(el, KVG_NORMALIZE);
    if (FONT_UNSAFE_COMPONENTS.has(el) || FONT_UNSAFE_COMPONENTS.has(mapped)) {
      const kids = childElements(c);
      if (kids.length) for (const k of kids) add(k);
      else weird = true; // no renderable children -> KRADFILE fallback for the kanji
    } else if (isComponentGlyph(mapped)) {
      add(el);
    } else if (isPlaceholder(el)) {
      weird = true;
    } else {
      scan(c); // unlabeled/non-component wrapper; look inside
    }
  };
  const scan = (node) => {
    for (const c of node.children) handleGroup(c);
  };
  for (const c of root.children) handleGroup(c);
  return { comps, weird };
}

function parseKanjiVG(xml) {
  const entries = new Map();
  let total = 0;
  let skippedNonCjk = 0;
  let badPathOrder = [];
  let rootElementMismatch = [];
  let totalPaths = 0;
  let totalPathBytes = 0;
  for (const m of xml.matchAll(/<kanji id="kvg:kanji_([0-9a-f]+)">([\s\S]*?)<\/kanji>/g)) {
    total++;
    const ch = String.fromCodePoint(parseInt(m[1], 16));
    if (!isCjkGlyph(ch)) {
      skippedNonCjk++;
      continue;
    }
    const inner = m[2];
    const tree = buildKvgTree(inner);
    const pathAttrs = [...inner.matchAll(/<path\b([^>]*?)\/?>/g)].map((pm) => parseAttrs(pm[1]));
    const ids = pathAttrs.map((a) => a.id ?? "").filter(Boolean);
    let orderOk = true;
    for (let i = 0; i < ids.length; i++) {
      const idm = /-s(\d+)$/.exec(ids[i]);
      if (!idm || Number(idm[1]) !== i + 1) {
        orderOk = false;
        break;
      }
    }
    if (!orderOk || ids.length !== pathAttrs.length) badPathOrder.push(ch);
    const paths = pathAttrs.map((a) => a.d ?? "").filter(Boolean);
    if (paths.length !== pathAttrs.length) throw new Error(`KanjiVG ${ch}: path without d attribute`);
    const { comps, weird } = kvgComponents(tree, ch);
    const rootEl = tree.attrs["kvg:element"];
    if (rootEl && rootEl !== ch) rootElementMismatch.push(`${ch}≠${rootEl}`);
    entries.set(ch, { paths, comps, weird, rootEl: rootEl ?? null, ungroupedRootPaths: tree.pathCount });
    totalPaths += paths.length;
    for (const d of paths) totalPathBytes += d.length;
  }
  return { entries, stats: { total, skippedNonCjk, badPathOrder, rootElementMismatch, totalPaths, totalPathBytes } };
}

// ---------------------------------------------------------------------------
// Path-data validation (M/m, C/c, S/s, plus L/H/V/Q/T/A/Z for completeness)
// KanjiVG currently uses only M/m/C/c/S/s. Returns absolute coordinate bounds.
// ---------------------------------------------------------------------------
function parsePathData(d) {
  if (typeof d !== "string" || !d.trim()) throw new Error("empty path data");
  if (!/^[Mm]/.test(d)) throw new Error("path does not start with M/m");
  if (/[^MmLlHhVvCcSsQqTtAaZz0-9eE+\-.,\s]/.test(d)) throw new Error(`unexpected character in path: ${JSON.stringify(d.slice(0, 60))}`);
  const tokens = d.match(/[MmLlHhVvCcSsQqTtAaZz]|-?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/g) ?? [];
  let i = 0;
  let cmd = null;
  let x = 0, y = 0, sx = 0, sy = 0;
  let lastC2x = null, lastC2y = null, lastQx = null, lastQy = null;
  let prev = null;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  let segments = 0;
  const track = (px, py) => {
    if (!Number.isFinite(px) || !Number.isFinite(py)) throw new Error("non-finite coordinate");
    if (px < minX) minX = px;
    if (px > maxX) maxX = px;
    if (py < minY) minY = py;
    if (py > maxY) maxY = py;
  };
  const take = () => {
    if (i >= tokens.length || /[A-Za-z]/.test(tokens[i])) throw new Error("path command is missing arguments");
    const n = Number(tokens[i++]);
    if (!Number.isFinite(n)) throw new Error("invalid number");
    return n;
  };
  while (i < tokens.length) {
    if (/[A-Za-z]/.test(tokens[i])) {
      cmd = tokens[i++];
    } else if (!cmd) {
      throw new Error("number before first command");
    }
    const upper = cmd.toUpperCase();
    const rel = cmd !== upper;
    switch (upper) {
      case "M": {
        const nx = take() + (rel ? x : 0);
        const ny = take() + (rel ? y : 0);
        x = nx; y = ny; sx = x; sy = y;
        track(x, y);
        cmd = rel ? "l" : "L";
        prev = "M";
        break;
      }
      case "L": {
        x = take() + (rel ? x : 0);
        y = take() + (rel ? y : 0);
        track(x, y);
        prev = "L";
        break;
      }
      case "H": {
        x = take() + (rel ? x : 0);
        track(x, y);
        prev = "H";
        break;
      }
      case "V": {
        y = take() + (rel ? y : 0);
        track(x, y);
        prev = "V";
        break;
      }
      case "C": {
        const c1x = take() + (rel ? x : 0), c1y = take() + (rel ? y : 0);
        const c2x = take() + (rel ? x : 0), c2y = take() + (rel ? y : 0);
        const nx = take() + (rel ? x : 0), ny = take() + (rel ? y : 0);
        track(c1x, c1y); track(c2x, c2y); track(nx, ny);
        x = nx; y = ny; lastC2x = c2x; lastC2y = c2y;
        prev = "C";
        break;
      }
      case "S": {
        const c1x = prev === "C" || prev === "S" ? 2 * x - lastC2x : x;
        const c1y = prev === "C" || prev === "S" ? 2 * y - lastC2y : y;
        const c2x = take() + (rel ? x : 0), c2y = take() + (rel ? y : 0);
        const nx = take() + (rel ? x : 0), ny = take() + (rel ? y : 0);
        track(c1x, c1y); track(c2x, c2y); track(nx, ny);
        x = nx; y = ny; lastC2x = c2x; lastC2y = c2y;
        prev = "S";
        break;
      }
      case "Q": {
        const qx = take() + (rel ? x : 0), qy = take() + (rel ? y : 0);
        const nx = take() + (rel ? x : 0), ny = take() + (rel ? y : 0);
        track(qx, qy); track(nx, ny);
        x = nx; y = ny; lastQx = qx; lastQy = qy;
        prev = "Q";
        break;
      }
      case "T": {
        const qx = prev === "Q" || prev === "T" ? 2 * x - lastQx : x;
        const qy = prev === "Q" || prev === "T" ? 2 * y - lastQy : y;
        const nx = take() + (rel ? x : 0), ny = take() + (rel ? y : 0);
        track(qx, qy); track(nx, ny);
        x = nx; y = ny; lastQx = qx; lastQy = qy;
        prev = "T";
        break;
      }
      case "A": {
        take(); take(); take(); take(); take();
        x = take() + (rel ? x : 0);
        y = take() + (rel ? y : 0);
        track(x, y);
        prev = "A";
        break;
      }
      case "Z": {
        x = sx; y = sy;
        prev = "Z";
        if (i < tokens.length && !/[A-Za-z]/.test(tokens[i])) throw new Error("numbers after Z");
        break;
      }
      default:
        throw new Error(`unsupported path command ${cmd}`);
    }
    segments++;
  }
  if (!segments) throw new Error("path has no segments");
  return { minX, maxX, minY, maxY };
}

// ---------------------------------------------------------------------------
// Component resolution: KanjiVG top-level elements first, KRADFILE fallback
// ---------------------------------------------------------------------------
function kradToComponents(ch, rawParts) {
  const normalized = rawParts.map((p) => normalizeComponent(p, KRAD_NORMALIZE)).filter(Boolean);
  let parts = normalized.filter((p) => p !== ch);
  if (!parts.length) parts = normalized; // atomic kanji: KRADFILE returns the kanji itself; keep it
  const out = [];
  for (const p of parts) if (!out.includes(p)) out.push(p);
  return out;
}

function resolveComponents(ch, kvgEntry, kradParts) {
  let source = "none";
  let comps = [];
  if (kvgEntry && !kvgEntry.weird && kvgEntry.comps.length) {
    comps = kvgEntry.comps.slice();
    source = "kanjivg";
  } else {
    const k = kradToComponents(ch, kradParts ?? []);
    if (k.length) {
      comps = k;
      source = "kradfile";
    }
  }
  return { components: comps, componentsSource: source };
}

// ---------------------------------------------------------------------------
// JMdict example-word selection
// ---------------------------------------------------------------------------
const PRIORITY_RE = /^(ichi1|ichi2|news1|news2|spec1|spec2|gai1|gai2|nf\d+)$/;

function priorityScore(tags) {
  let score = 0;
  let common = false;
  for (const t of tags) {
    if (PRIORITY_WEIGHTS[t]) {
      score += PRIORITY_WEIGHTS[t];
      common = true;
    } else if (/^nf\d+$/.test(t)) {
      const band = Number(t.slice(2));
      score += band >= 1 && band <= 48 ? 49 - band : 0;
      common = true;
    }
  }
  return { score, common };
}

function pickMeaning(glosses) {
  let out = glosses[0];
  if (glosses[1] && `${out}; ${glosses[1]}`.length <= 60) out = `${out}; ${glosses[1]}`;
  return out;
}

function buildExamples(jmdictXml, targetSet) {
  const candidates = new Map(); // kanji -> Map(word -> candidate)
  let entriesParsed = 0;
  let entriesWithTargets = 0;

  const addCandidate = (ch, cand) => {
    let m = candidates.get(ch);
    if (!m) candidates.set(ch, (m = new Map()));
    const prev = m.get(cand.word);
    if (!prev || cand.score > prev.score) m.set(cand.word, cand);
  };

  for (const em of jmdictXml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
    entriesParsed++;
    const b = em[1];
    // Cheap prefilter: skip entries that contain none of our kanji.
    let hasTarget = false;
    for (const ch of b) {
      if (targetSet.has(ch)) {
        hasTarget = true;
        break;
      }
    }
    if (!hasTarget) continue;
    entriesWithTargets++;

    const kEles = [...b.matchAll(/<k_ele>([\s\S]*?)<\/k_ele>/g)].map((m) => {
      const kb = m[1];
      return {
        word: cleanGloss(firstMatch(/<keb>([\s\S]*?)<\/keb>/, kb) ?? ""),
        pri: [...kb.matchAll(/<ke_pri>([^<]+)<\/ke_pri>/g)].map((x) => x[1]),
        inf: [...kb.matchAll(/<ke_inf>&([^;]+);<\/ke_inf>/g)].map((x) => x[1]),
      };
    }).filter((k) => k.word);
    if (!kEles.length) continue;

    const rEles = [...b.matchAll(/<r_ele>([\s\S]*?)<\/r_ele>/g)].map((m) => {
      const rb = m[1];
      return {
        reading: cleanGloss(firstMatch(/<reb>([\s\S]*?)<\/reb>/, rb) ?? ""),
        pri: [...rb.matchAll(/<re_pri>([^<]+)<\/re_pri>/g)].map((x) => x[1]),
        inf: [...rb.matchAll(/<re_inf>&([^;]+);<\/re_inf>/g)].map((x) => x[1]),
      };
    }).filter((r) => r.reading);
    if (!rEles.length) continue;

    const senses = [...b.matchAll(/<sense>([\s\S]*?)<\/sense>/g)].map((m) => m[1]);
    if (!senses.length) continue;
    const s0 = senses[0];
    const misc = [...s0.matchAll(/<misc>&([^;]+);<\/misc>/g)].map((x) => x[1]);
    if (misc.some((t) => EXCLUDED_SENSE_MISC.has(t))) continue;

    const glosses = [...s0.matchAll(/<gloss([^>]*)>([\s\S]*?)<\/gloss>/g)].map((m) => ({
      text: cleanGloss(m[2]),
      gtype: firstMatch(/g_type="([^"]+)"/, m[1]),
    })).filter((g) => g.text);
    if (!glosses.length) continue;
    let plain = glosses.filter((g) => !g.gtype || g.gtype === "lit" || g.gtype === "fig").map((g) => g.text);
    if (!plain.length) plain = glosses.filter((g) => g.gtype !== "expl" && g.gtype !== "tm").map((g) => g.text);
    if (!plain.length) continue;
    const meaning = pickMeaning(plain);
    if (meaning.length > 90) continue;

    // Reading: prefer the first priority-tagged reading without outdated/rare/search-only kana.
    const goodReadings = rEles.filter((r) => !r.inf.some((t) => t === "ok" || t === "rk" || t === "sk"));
    const pool = goodReadings.length ? goodReadings : rEles;
    const r = pool.find((x) => x.pri.length) ?? pool[0];
    if (!KANA_READING_RE.test(r.reading)) continue;
    if (r.reading.length > 12) continue;

    for (const k of kEles) {
      if (k.inf.some((t) => BAD_KANJI_FORM_INFO.has(t))) continue;
      const chars = [...new Set([...k.word].filter((c) => targetSet.has(c)))];
      if (!chars.length) continue;
      const wordLen = [...k.word].length;
      if (wordLen > 6) continue; // keep examples short and scannable
      if (k.word.includes("〇")) continue; // skip numeric notation such as 一〇〇 (not useful kanji examples)
      const pri = priorityScore([...new Set([...k.pri, ...r.pri])]);
      const readingLen = [...r.reading].length;
      let score = pri.score;
      if (wordLen === 2) score += 12;
      else if (wordLen === 3) score += 9;
      else if (wordLen === 4) score += 6;
      else if (wordLen === 1) score += 2;
      else if (wordLen === 5) score -= 2;
      else if (wordLen > 5) score -= 6;
      if (readingLen <= 4) score += 2;
      else if (readingLen > 9) score -= 4;
      if (misc.includes("uk")) score -= 35; // usually written in kana
      if (misc.includes("abbr")) score -= 12;
      if (misc.includes("yoji")) score -= 4;
      if (misc.includes("proverb")) score -= 4;
      if (misc.includes("hist")) score -= 10;
      if (misc.includes("id")) score -= 6;
      const cand = {
        word: k.word,
        reading: r.reading,
        meaning,
        common: pri.common,
        score,
        wordLen,
        readingLen,
      };
      for (const ch of chars) addCandidate(ch, cand);
    }
  }

  // Pick up to 3 examples per kanji; avoid duplicate (reading, meaning) pairs.
  const examples = new Map();
  let totalExamples = 0;
  let commonExamples = 0;
  let kanjiWithExamples = 0;
  let kanjiWithThree = 0;
  let kanjiWithAtLeastOneCommon = 0;
  let kanjiWithThreeCommon = 0;
  for (const ch of targetSet) {
    const m = candidates.get(ch);
    if (!m) continue;
    const sorted = [...m.values()].sort((a, b) =>
      b.score - a.score ||
      a.wordLen - b.wordLen ||
      (a.word < b.word ? -1 : a.word > b.word ? 1 : 0) ||
      (a.reading < b.reading ? -1 : a.reading > b.reading ? 1 : 0)
    );
    const seen = new Set();
    const picked = [];
    for (const c of sorted) {
      const key = `${c.reading}\u0000${c.meaning}`;
      if (seen.has(key)) continue;
      seen.add(key);
      picked.push(c);
      if (picked.length === 3) break;
    }
    if (!picked.length) continue;
    const out = picked.map((c) => ({ word: c.word, reading: c.reading, meaning: c.meaning, common: c.common }));
    examples.set(ch, out);
    kanjiWithExamples++;
    totalExamples += out.length;
    const nCommon = out.filter((e) => e.common).length;
    commonExamples += nCommon;
    if (nCommon >= 1) kanjiWithAtLeastOneCommon++;
    if (out.length === 3) kanjiWithThree++;
    if (out.length === 3 && nCommon === 3) kanjiWithThreeCommon++;
  }
  return {
    examples,
    stats: {
      entriesParsed,
      entriesWithTargets,
      targets: targetSet.size,
      kanjiWithExamples,
      kanjiWithThree,
      totalExamples,
      commonExamples,
      nonCommonExamples: totalExamples - commonExamples,
      kanjiWithAtLeastOneCommon,
      kanjiWithThreeCommon,
    },
  };
}

// ---------------------------------------------------------------------------
// Build dataset
// ---------------------------------------------------------------------------
function buildDataset({ kd, kvg, krad, jmdict }) {
  const allChars = new Set([...kd.entries.keys(), ...kvg.entries.keys()]);
  const sortedChars = [...allChars].sort(cpOrder);
  const index = {};
  const strokes = {};
  const componentSources = { kanjivg: 0, kradfile: 0, none: 0 };
  const strokeStats = {
    entries: 0,
    totalPaths: 0,
    pathDataBytes: 0,
    kdCovered: 0,
    strokeCountMatches: 0,
    strokeCountMismatches: 0,
    strokeCountMismatchExamples: [],
    pathCountDeltas: {},
  };

  for (const ch of sortedChars) {
    const k = kd.entries.get(ch);
    const v = kvg.entries.get(ch);
    const kr = krad.entries.get(ch);
    const { components, componentsSource } = resolveComponents(ch, v, kr);
    componentSources[componentsSource]++;
    const examples = jmdict && jmdict.examples.get(ch) ? jmdict.examples.get(ch) : [];
    index[ch] = {
      strokes: k ? k.strokeCount : v.paths.length,
      grade: k ? k.grade : null,
      jlpt: k ? k.jlpt : null,
      radical: k ? RADICAL_CHARS[k.radicalNumber - 1] : null,
      radicalNumber: k ? k.radicalNumber : null,
      on: k ? k.on : [],
      kun: k ? k.kun : [],
      meanings: k ? k.meanings : [],
      components,
      componentsSource,
      examples,
    };
    if (v) {
      strokes[ch] = { viewBox: KVG_VIEWBOX, paths: v.paths };
      strokeStats.entries++;
      strokeStats.totalPaths += v.paths.length;
      for (const d of v.paths) strokeStats.pathDataBytes += d.length;
      if (k) {
        strokeStats.kdCovered++;
        if (v.paths.length === k.strokeCount) strokeStats.strokeCountMatches++;
        else {
          strokeStats.strokeCountMismatches++;
          const delta = v.paths.length - k.strokeCount;
          strokeStats.pathCountDeltas[delta] = (strokeStats.pathCountDeltas[delta] ?? 0) + 1;
          strokeStats.strokeCountMismatchExamples.push({ char: ch, kanjidic2: k.strokeCount, kanjivg: v.paths.length });
        }
      }
    }
  }

  return { index, strokes, sortedChars, componentSources, strokeStats };
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------
function validateDataset({ index, strokes, kd, kvg, krad, jmdict, componentSources }) {
  const errors = [];
  const warnings = [];
  let checks = 0;
  const fail = (msg) => errors.push(msg);
  const check = (cond, msg) => {
    checks++;
    if (!cond) fail(msg);
  };
  const chars = Object.keys(index);

  // --- Coverage / structural invariants ---
  check(kd.entries.size === 13108, `KANJIDIC2 entry count ${kd.entries.size} != 13108`);
  check(krad.entries.size === 13108, `KRADFILE entry count ${krad.entries.size} != 13108`);
  check(kvg.stats.badPathOrder.length === 0, `KanjiVG path order problems: ${kvg.stats.badPathOrder.join(" ")}`);
  // Known upstream quirk: the root kvg:element of 橅 (U+6A45) says 機 even though its
  // child groups are 木 + 無 (correct for 橅). The component extraction uses child
  // groups, so this label mismatch is harmless; record it instead of failing.
  if (kvg.stats.rootElementMismatch.length) {
    warnings.push(`KanjiVG root kvg:element != codepoint (upstream quirk; child components still used): ${kvg.stats.rootElementMismatch.join(", ")}`);
  }
  check(chars.length === new Set([...kd.entries.keys(), ...kvg.entries.keys()]).size, "index does not contain the union of KANJIDIC2 and KanjiVG characters");
  check(JSON.stringify(chars) === JSON.stringify([...chars].sort(cpOrder)), "index keys are not sorted deterministically");
  check(Object.keys(strokes).length === kvg.entries.size, `strokes entries ${Object.keys(strokes).length} != KanjiVG CJK entries ${kvg.entries.size}`);
  for (const ch of kvg.entries.keys()) check(ch in index, `KanjiVG character ${ch} missing from index`);
  for (const ch of Object.keys(strokes)) check(ch in index, `stroke-only character ${ch} missing from index`);
  for (const ch of kd.entries.keys()) check(ch in index, `KANJIDIC2 character ${ch} missing from index`);

  // --- Per-entry field validation + sample assertions ---
  let nonCjkComponents = new Set();
  let selfOnlyComponents = 0;
  let exampleCount = 0;
  let exampleCommon = 0;
  let examplesNotContainingKey = 0;
  let nonKanaReadings = 0;
  let maxMeaningLen = 0;
  let badHtmlText = 0;
  let radicalMismatch = 0;
  let kdMetadataMismatch = 0;
  let unknownComponentSource = 0;
  for (const ch of chars) {
    const e = index[ch];
    const k = kd.entries.get(ch);
    if (!e || typeof e !== "object") {
      fail(`${ch}: index entry is not an object`);
      continue;
    }
    check(Number.isInteger(e.strokes) && e.strokes > 0, `${ch}: invalid strokes ${e.strokes}`);
    check(e.grade === null || (Number.isInteger(e.grade) && e.grade >= 1 && e.grade <= 10), `${ch}: invalid grade`);
    check(e.jlpt === null || (Number.isInteger(e.jlpt) && e.jlpt >= 1 && e.jlpt <= 4), `${ch}: invalid jlpt`);
    check(e.radical === null || ([...e.radical].length === 1 && isCjkGlyph(e.radical)), `${ch}: invalid radical ${JSON.stringify(e.radical)}`);
    check(e.radicalNumber === null || (Number.isInteger(e.radicalNumber) && e.radicalNumber >= 1 && e.radicalNumber <= 214), `${ch}: invalid radicalNumber`);
    check(Array.isArray(e.on) && Array.isArray(e.kun) && Array.isArray(e.meanings), `${ch}: readings/meanings must be arrays`);
    check(Array.isArray(e.components) && Array.isArray(e.examples), `${ch}: components/examples must be arrays`);
    check(e.componentsSource === "kanjivg" || e.componentsSource === "kradfile" || e.componentsSource === "none", `${ch}: bad componentsSource`);
    if (e.componentsSource === "none") unknownComponentSource++;
    if (e.components.length === 1 && e.components[0] === ch) selfOnlyComponents++;
    check(new Set(e.components).size === e.components.length, `${ch}: duplicate components`);
    for (const c of e.components) {
      check(typeof c === "string" && [...c].length === 1 && !/\s/.test(c) && !/[<>&]/.test(c), `${ch}: bad component ${JSON.stringify(c)}`);
      if (!isCjkGlyph(c) && !/^[\u30a0-\u30ff\u2e80-\u2eff\u31c0-\u31ef]$/.test(c)) nonCjkComponents.add(c);
    }
    // Metadata must mirror KANJIDIC2 for KD-covered kanji.
    if (k) {
      const same =
        e.strokes === k.strokeCount &&
        e.grade === k.grade &&
        e.jlpt === k.jlpt &&
        e.radicalNumber === k.radicalNumber &&
        JSON.stringify(e.on) === JSON.stringify(k.on) &&
        JSON.stringify(e.kun) === JSON.stringify(k.kun) &&
        JSON.stringify(e.meanings) === JSON.stringify(k.meanings);
      if (!same) kdMetadataMismatch++;
      if (e.radical !== RADICAL_CHARS[k.radicalNumber - 1]) radicalMismatch++;
    } else {
      // KanjiVG-only characters: minimal metadata, stroke count from path count.
      check(e.on.length === 0 && e.kun.length === 0 && e.meanings.length === 0, `${ch}: non-KD character should have empty readings/meanings`);
      check(e.grade === null && e.jlpt === null && e.radical === null, `${ch}: non-KD character should have null grade/jlpt/radical`);
      check(e.strokes === kvg.entries.get(ch).paths.length, `${ch}: KVG-only strokes should equal path count`);
    }
    const s = strokes[ch];
    if (s) {
      check(s.viewBox === KVG_VIEWBOX, `${ch}: unexpected viewBox ${s.viewBox}`);
      check(Array.isArray(s.paths) && s.paths.length > 0, `${ch}: stroke paths missing`);
      check(s.paths.length === kvg.entries.get(ch).paths.length, `${ch}: stroke path count mismatch`);
      if (k) check(s.paths.length === k.strokeCount || Math.abs(s.paths.length - k.strokeCount) <= 4, `${ch}: stroke/path count mismatch too large (${k.strokeCount} vs ${s.paths.length})`);
    }
    // Text fields: no HTML, no control characters.
    for (const t of [...e.on, ...e.kun, ...e.meanings, ...e.components, ...e.examples.flatMap((x) => [x.word, x.reading, x.meaning])]) {
      check(typeof t === "string" && t.length > 0, `${ch}: empty/non-string text field`);
      check(!/\u0000|[\u0001-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(t), `${ch}: control character in ${JSON.stringify(t.slice(0, 30))}`);
      if (/<\/?[a-z][^>]*>/i.test(t)) badHtmlText++;
    }
    // Examples
    check(e.examples.length <= 3, `${ch}: more than 3 examples`);
    const seenWords = new Set();
    for (const ex of e.examples) {
      exampleCount++;
      if (ex.common) exampleCommon++;
      check(typeof ex.word === "string" && ex.word.includes(ch), `${ch}: example word ${JSON.stringify(ex.word)} does not contain the kanji`);
      check(typeof ex.reading === "string" && KANA_READING_RE.test(ex.reading), `${ch}: example reading is not kana: ${JSON.stringify(ex.reading)}`);
      check(typeof ex.meaning === "string" && ex.meaning.length > 0, `${ch}: example has no meaning`);
      check(typeof ex.common === "boolean", `${ch}: example common flag missing`);
      check(!seenWords.has(ex.word), `${ch}: duplicate example word ${ex.word}`);
      seenWords.add(ex.word);
      if (!ex.word.includes(ch)) examplesNotContainingKey++;
      if (!KANA_READING_RE.test(ex.reading)) nonKanaReadings++;
      maxMeaningLen = Math.max(maxMeaningLen, ex.meaning.length);
    }
    for (const x of [...e.on, ...e.kun]) if (!KANJIDIC2_READING_RE.test(x)) nonKanaReadings++;
  }
  check(kdMetadataMismatch === 0, `${kdMetadataMismatch} KANJIDIC2 metadata mismatches in index`);
  check(radicalMismatch === 0, `${radicalMismatch} radical mapping mismatches`);
  check(examplesNotContainingKey === 0, `${examplesNotContainingKey} examples do not contain their kanji`);
  check(nonKanaReadings === 0, `${nonKanaReadings} readings are not kana`);
  check(badHtmlText === 0, `${badHtmlText} text fields look like HTML`);
  if (nonCjkComponents.size) warnings.push(`Non-CJK component glyphs (KRADFILE kana/radical notation): ${[...nonCjkComponents].join(" ")}`);

  // --- Stroke path validation (all paths) ---
  let pathsChecked = 0;
  let pathCharsBad = 0;
  let pathsOutsideBox = 0;
  let globalMinX = Infinity, globalMaxX = -Infinity, globalMinY = Infinity, globalMaxY = -Infinity;
  let worstLow = { v: Infinity, ch: null, d: "" };
  let worstHigh = { v: -Infinity, ch: null, d: "" };
  for (const [ch, s] of Object.entries(strokes)) {
    for (const d of s.paths) {
      pathsChecked++;
      if (!/^[Mm][MmCcSs0-9eE+\-.,\s]+$/.test(d)) pathCharsBad++;
      let b;
      try {
        b = parsePathData(d);
      } catch (err) {
        fail(`${ch}: invalid path data: ${err.message}`);
        continue;
      }
      globalMinX = Math.min(globalMinX, b.minX);
      globalMaxX = Math.max(globalMaxX, b.maxX);
      globalMinY = Math.min(globalMinY, b.minY);
      globalMaxY = Math.max(globalMaxY, b.maxY);
      if (b.minX < worstLow.v) worstLow = { v: b.minX, ch, d: d.slice(0, 60) };
      if (b.maxX > worstHigh.v) worstHigh = { v: b.maxX, ch, d: d.slice(0, 60) };
      if (b.minX < -20 || b.minY < -20 || b.maxX > 130 || b.maxY > 130) pathsOutsideBox++;
    }
  }
  check(pathCharsBad === 0, `${pathCharsBad} stroke paths contain unexpected characters`);
  check(pathsOutsideBox === 0, `${pathsOutsideBox} stroke paths have coordinates far outside the 109×109 viewBox`);
  if (globalMinX < 0 || globalMinY < 0 || globalMaxX > 109 || globalMaxY > 109) {
    warnings.push(`Some stroke control points lie slightly outside 0..109 (x ${globalMinX.toFixed(2)}..${globalMaxX.toFixed(2)}, y ${globalMinY.toFixed(2)}..${globalMaxY.toFixed(2)})`);
  }

  // --- Sample character assertions ---
  const sampleResults = [];
  for (const ch of SAMPLES) {
    const exp = SAMPLE_EXPECTATIONS[ch];
    const e = index[ch];
    const s = strokes[ch];
    if (!e || !s) {
      fail(`sample ${ch}: missing from index or strokes`);
      continue;
    }
    const ok = {
      present: true,
      strokes: e.strokes === exp.strokes,
      pathCount: s.paths.length === exp.paths,
      pathsMatchStrokes: s.paths.length === e.strokes,
      radical: e.radical === exp.radical && e.radicalNumber === exp.radicalNumber,
      components: JSON.stringify(e.components) === JSON.stringify(exp.components),
      examples: true,
    };
    if (exp.grade !== undefined) ok.grade = e.grade === exp.grade;
    if (exp.jlpt !== undefined) ok.jlpt = e.jlpt === exp.jlpt;
    if (exp.on !== undefined) ok.on = JSON.stringify(e.on) === JSON.stringify(exp.on);
    if (exp.kun !== undefined) ok.kun = JSON.stringify(e.kun) === JSON.stringify(exp.kun);
    if (exp.meanings !== undefined) ok.meanings = JSON.stringify(e.meanings) === JSON.stringify(exp.meanings);
    if (exp.examplesInclude !== undefined) ok.examples = exp.examplesInclude.every((w) => e.examples.some((x) => x.word === w));
    if (exp.examplesIncludeAny !== undefined) ok.examples = exp.examplesIncludeAny.some((w) => e.examples.some((x) => x.word === w));
    if (!EXAMPLES_ENABLED) ok.examples = true;
    for (const [k, v] of Object.entries(ok)) if (v !== true) fail(`sample ${ch}: failed check "${k}" (got strokes=${e.strokes}, paths=${s.paths.length}, radical=${e.radical}/${e.radicalNumber}, components=${JSON.stringify(e.components)}, examples=${JSON.stringify(e.examples.map((x) => x.word))})`);
    sampleResults.push({ char: ch, ...ok, got: { strokes: e.strokes, paths: s.paths.length, grade: e.grade, jlpt: e.jlpt, radical: e.radical, components: e.components, examples: e.examples.map((x) => x.word) } });
  }

  // Report-only stats
  const strokeCountMismatchExamples = [];
  for (const ch of kvg.entries.keys()) {
    const k = kd.entries.get(ch);
    const v = kvg.entries.get(ch);
    if (k && k.strokeCount !== v.paths.length) strokeCountMismatchExamples.push({ char: ch, kanjidic2: k.strokeCount, kanjivg: v.paths.length });
  }

  return {
    errors,
    warnings,
    summary: {
      checks,
      sampleCharacters: SAMPLES.length,
      samplesPassed: sampleResults.filter((r) => Object.entries(r).every(([k, v]) => ["char", "got"].includes(k) || v === true)).length,
      sampleResults,
      pathsChecked,
      pathDataGlobalBounds: { minX: +globalMinX.toFixed(2), maxX: +globalMaxX.toFixed(2), minY: +globalMinY.toFixed(2), maxY: +globalMaxY.toFixed(2) },
      worstLow, worstHigh,
      nonCjkComponents: [...nonCjkComponents].sort(),
      selfOnlyComponents,
      componentsSourceCounts: componentSources,
      examples: {
        enabled: EXAMPLES_ENABLED,
        total: exampleCount,
        common: exampleCommon,
        nonCommon: exampleCount - exampleCommon,
        notContainingKey: examplesNotContainingKey,
        nonKanaReadings,
        maxMeaningLength: maxMeaningLen,
      },
      strokeCountMismatches: { count: strokeCountMismatchExamples.length, examples: strokeCountMismatchExamples.slice(0, 120) },
    },
  };
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
async function main() {
  log("Miyo kanji dataset build");
  log(`  cache: ${path.relative(ROOT, CACHE_DIR)}`);
  log(`  output: ${path.relative(ROOT, OUT_DIR)}`);
  log(`  mode: ${REFRESH ? "refresh" : "cache-first"}${EXAMPLES_ENABLED ? "" : ", no examples"}${OFFLINE ? ", offline" : ""}`);

  const defs = SOURCE_DEFS.filter((d) => EXAMPLES_ENABLED || d.id !== "jmdict");
  let sources;
  try {
    sources = await ensureSources(defs);
  } catch (err) {
    console.error(`\n✗ ${err.message}`);
    process.exit(1);
  }

  log("\nParsing sources…");
  const t0 = Date.now();
  const kd = parseKanjidic2(gunzipText(sources.get("kanjidic2").path));
  log(`  KANJIDIC2: ${kd.entries.size} characters (file ${kd.header.fileVersion}, database ${kd.header.databaseVersion}, created ${kd.header.dateOfCreation})`);
  const krad = parseKradfile(gunzipText(sources.get("kradfile").path));
  log(`  KRADFILE: ${krad.entries.size} characters`);
  const kvgXml = gunzipText(sources.get("kanjivg").path);
  const kvg = parseKanjiVG(kvgXml);
  log(`  KanjiVG: ${kvg.stats.total} entries (${kvg.entries.size} CJK kanji, ${kvg.stats.skippedNonCjk} kana/symbol entries skipped), ${kvg.stats.totalPaths} stroke paths, ${(kvg.stats.totalPathBytes / 1024 / 1024).toFixed(2)} MiB of path data`);

  let jmdict = null;
  if (EXAMPLES_ENABLED) {
    const jmXml = gunzipText(sources.get("jmdict").path);
    const jmVersion = {
      created: firstMatch(/<!-- JMdict created: ([\d-]+) -->/, jmXml),
      revision: firstMatch(/<!-- Rev (\d+\.\d+)/, jmXml),
    };
    const jmEntries = (jmXml.match(/<entry>/g) ?? []).length;
    const targetSet = new Set([...kd.entries.keys(), ...kvg.entries.keys()]);
    log(`  JMdict: ${jmEntries} entries (created ${jmVersion.created}, Rev ${jmVersion.revision}); selecting example words…`);
    const jmBuild = buildExamples(jmXml, targetSet);
    jmdict = { ...jmBuild, version: jmVersion, entriesParsed: jmBuild.stats.entriesParsed };
    log(`  examples: ${jmdict.stats.totalExamples} words for ${jmdict.stats.kanjiWithExamples} kanji (${jmdict.stats.commonExamples} common, ${jmdict.stats.nonCommonExamples} non-common; ${jmdict.stats.kanjiWithThree} kanji have 3)`);
  } else {
    log("  JMdict: skipped (--no-examples)");
  }

  log("\nBuilding dataset…");
  const built = buildDataset({ kd, kvg, krad, jmdict });
  log(`  index: ${built.sortedChars.length} kanji (${kd.entries.size} KANJIDIC2 + ${kvg.entries.size} KanjiVG-covered, union)`);
  log(`  strokes: ${built.strokeStats.entries} kanji, ${built.strokeStats.totalPaths} paths; KANJIDIC2 stroke-count vs KanjiVG path-count mismatches: ${built.strokeStats.strokeCountMismatches}`);
  log(`  components: KanjiVG ${built.componentSources.kanjivg}, KRADFILE fallback ${built.componentSources.kradfile}, none ${built.componentSources.none}`);

  log("\nValidating…");
  const validation = validateDataset({ ...built, kd, kvg, krad, jmdict });
  for (const w of validation.warnings) log(`  ! ${w}`);
  if (validation.errors.length) {
    console.error(`\n✗ Validation failed with ${validation.errors.length} error(s):`);
    for (const e of validation.errors.slice(0, 40)) console.error(`  - ${e}`);
    if (validation.errors.length > 40) console.error(`  … and ${validation.errors.length - 40} more`);
    process.exit(1);
  }
  log(`  ✓ ${validation.summary.checks} structural checks, ${validation.summary.pathsChecked} stroke paths parsed, ${validation.summary.sampleCharacters} sample characters passed`);
  log(`  stroke path bounds (all control points): x ${validation.summary.pathDataGlobalBounds.minX}..${validation.summary.pathDataGlobalBounds.maxX}, y ${validation.summary.pathDataGlobalBounds.minY}..${validation.summary.pathDataGlobalBounds.maxY}`);

  // --- Write outputs ---
  mkdirSync(OUT_DIR, { recursive: true });
  const indexJson = JSON.stringify(built.index);
  const strokesJson = JSON.stringify(built.strokes);
  const indexBytes = Buffer.byteLength(indexJson);
  const strokesBytes = Buffer.byteLength(strokesJson);

  const kdSrc = sources.get("kanjidic2");
  const kradSrc = sources.get("kradfile");
  const kvgSrc = sources.get("kanjivg");
  const jmSrc = sources.get("jmdict");

  const kvgGenerated = firstMatch(/This file was generated on ([\d-]+)/, kvgXml);
  const jmVersion = jmdict?.version ?? null;
  const sourceMeta = [
    {
      id: "kanjidic2",
      title: "KANJIDIC2",
      url: kdSrc.def.url,
      upstream: kdSrc.def.upstream,
      license: kdSrc.def.license,
      licenseUrl: kdSrc.def.licenseUrl,
      copyright: kdSrc.def.copyright,
      sha256: kdSrc.sha256,
      bytes: kdSrc.bytes,
      retrievedAt: kdSrc.retrievedAt,
      version: kd.header,
      usedFor: kdSrc.def.usedFor,
    },
    {
      id: "kradfile",
      title: "KRADFILE (kradfile-u)",
      url: kradSrc.def.url,
      upstream: kradSrc.def.upstream,
      license: kradSrc.def.license,
      licenseUrl: kradSrc.def.licenseUrl,
      copyright: kradSrc.def.copyright,
      sha256: kradSrc.sha256,
      bytes: kradSrc.bytes,
      retrievedAt: kradSrc.retrievedAt,
      version: { coverage: "13,108 characters (kradfile + kradfile2 + 952 JIS X 0213 decompositions), last upstream data 2009" },
      usedFor: kradSrc.def.usedFor,
    },
    {
      id: "kanjivg",
      title: "KanjiVG",
      url: kvgSrc.def.url,
      upstream: kvgSrc.def.upstream,
      license: kvgSrc.def.license,
      licenseUrl: kvgSrc.def.licenseUrl,
      copyright: kvgSrc.def.copyright,
      sha256: kvgSrc.sha256,
      bytes: kvgSrc.bytes,
      retrievedAt: kvgSrc.retrievedAt,
      version: {
        releaseTag: KANJIVG_RELEASE.tag,
        releaseCommit: KANJIVG_RELEASE.commit,
        releaseDate: KANJIVG_RELEASE.released,
        xmlGeneratedOn: kvgGenerated,
        format: "legacy single-file XML release (non-variant SVGs); 109×109 viewBox",
        entriesTotal: kvg.stats.total,
        entriesCjk: kvg.entries.size,
        entriesKanaSymbolsSkipped: kvg.stats.skippedNonCjk,
        strokePaths: kvg.stats.totalPaths,
      },
      usedFor: kvgSrc.def.usedFor,
    },
  ];
  if (jmdict && jmSrc) {
    sourceMeta.push({
      id: "jmdict",
      title: "JMdict (English edition)",
      url: jmSrc.def.url,
      upstream: jmSrc.def.upstream,
      license: jmSrc.def.license,
      licenseUrl: jmSrc.def.licenseUrl,
      copyright: jmSrc.def.copyright,
      sha256: jmSrc.sha256,
      bytes: jmSrc.bytes,
      retrievedAt: jmSrc.retrievedAt,
      version: { created: jmVersion.created, revision: jmVersion.revision, entries: jmdict.stats.entriesParsed },
      usedFor: jmSrc.def.usedFor,
    });
  }

  const examples = jmdict
    ? {
        enabled: true,
        source: "JMdict (English edition), EDRDG, CC BY-SA 4.0",
        selection:
          "Up to 3 words per kanji containing that kanji. Candidates are ordinary JMdict entries: first sense only; archaic/obsolete/rare/slang/vulgar/derogatory/colloquial/poetic/dated/sensitive/children's/gendered/slang senses and iK/oK/rK/sK spellings are excluded. Words longer than 6 characters and numeric notation containing 〇 (e.g. 一〇〇) are skipped. Scores prefer JMdict priority tags (ichi1/2, news1/2, spec1/2, gai1/2, nf01–nf48), short words and short readings; usually-kana (uk), abbreviations, yojijukugo, proverbs, historical/idiomatic senses are penalised. Reading = first priority-tagged reading (gikun allowed; ok/rk/sk readings avoided). Gloss = first sense, up to 2 plain glosses joined with '; ' (max 60 chars, explanatory/trademark glosses excluded, hard cap 90). Duplicate (reading, meaning) pairs are removed. 'common' means at least one JMdict priority tag on the chosen kanji form or reading. Non-common examples are only likely for rare kanji.",
        ...jmdict.stats,
        examplesWithCommonFlag: true,
      }
    : {
        enabled: false,
        note: "Built with --no-examples; all examples arrays are empty.",
      };

  const meta = {
    schemaVersion: 1,
    dataset: "miyo-kanji",
    generator: "scripts/build-kanji-data.mjs",
    files: {
      index: {
        file: "index.json",
        description: "map kanji -> { strokes, grade, jlpt, radical, radicalNumber, on, kun, meanings, components, componentsSource, examples }",
        bytes: indexBytes,
        sha256: sha256(Buffer.from(indexJson)),
      },
      strokes: {
        file: "strokes.json",
        description: "map kanji -> { viewBox, paths[] } in KanjiVG stroke order",
        bytes: strokesBytes,
        sha256: sha256(Buffer.from(strokesJson)),
      },
    },
    counts: {
      indexEntries: built.sortedChars.length,
      kanjidic2Entries: kd.entries.size,
      kanjivgEntriesTotal: kvg.stats.total,
      kanjivgKanji: kvg.entries.size,
      kanjivgInKanjidic2: built.strokeStats.kdCovered,
      kanjivgOnly: kvg.entries.size - built.strokeStats.kdCovered,
      kanjidic2Only: built.sortedChars.length - kvg.entries.size,
      withStrokeOrder: built.strokeStats.entries,
      withGrade: [...kd.entries.values()].filter((x) => x.grade !== null).length,
      withLegacyJlpt: [...kd.entries.values()].filter((x) => x.jlpt !== null).length,
      withRadical: [...kd.entries.values()].filter((x) => x.radicalNumber !== null).length,
      withOnReading: [...kd.entries.values()].filter((x) => x.on.length > 0).length,
      withKunReading: [...kd.entries.values()].filter((x) => x.kun.length > 0).length,
      withMeanings: [...kd.entries.values()].filter((x) => x.meanings.length > 0).length,
      componentsFromKanjivg: built.componentSources.kanjivg,
      componentsFromKradfile: built.componentSources.kradfile,
      componentsEmpty: built.componentSources.none,
      componentsSelfOnly: validation.summary.selfOnlyComponents,
    },
    strokes: {
      viewBox: KVG_VIEWBOX,
      strokePaths: built.strokeStats.totalPaths,
      pathDataBytes: built.strokeStats.pathDataBytes,
      strokeOrderSource: "KanjiVG r20260714",
      strokeCountSource: "KANJIDIC2 (KANJIDIC2 stroke_count; KVG-only kanji use KanjiVG path count)",
      kanjidic2VsKanjivgPathCount: {
        compared: built.strokeStats.kdCovered,
        matching: built.strokeStats.strokeCountMatches,
        mismatching: built.strokeStats.strokeCountMismatches,
        deltas: built.strokeStats.pathCountDeltas,
        note: "Disagreements are variant-glyph stroke-count differences between KANJIDIC2 and KanjiVG. index.json 'strokes' is KANJIDIC2's count. For animation/stroke-count labels, use strokes[kanji].paths.length when stroke order exists so the label and animation agree.",
        examples: validation.summary.strokeCountMismatches.examples,
      },
    },
    components: {
      primary: "KanjiVG top-level kvg:element groups (direct child groups of the per-kanji root; unnamed wrappers are descended; the kanji itself is never listed)",
      fallback: "KRADFILE (kradfile-u) when KanjiVG has no usable component hierarchy or contains only IDS/CDP placeholders (e.g. 原, 武, 穆, 暹); self-references are dropped unless the kanji is atomic, and equivalent kana/radical shapes are normalised to unified glyphs",
      fontUnsafeComponents: {
        glyphs: [...FONT_UNSAFE_COMPONENTS],
        handling: "Glyphs that are absent from Noto Sans JP and the common Windows CJK fallbacks are replaced by their direct KanjiVG children (e.g. 幸 -> 土 + 䒑 + 干; 傷 -> 亻 + 𠂉 + 昜); if there are no children (友), the kanji uses KRADFILE instead. Other Noto-missing component glyphs (e.g. 业, 龶, 戋, 习, 显) are kept as KanjiVG writes them and require a Windows CJK fallback font in the component-chip style (see README).",
      },
      normalisation: { kanjivg: KVG_NORMALIZE, kradfile: KRAD_NORMALIZE },
      caveat:
        "Components are visual parts, not an exhaustive stroke decomposition. KanjiVG may leave simple strokes ungrouped (e.g. 本 -> 木, with 一 an ungrouped stroke; 曲 -> 日 + 廾; 語 -> 言 + 吾). Atomic kanji can yield [the kanji itself] from KRADFILE (e.g. 日, 食). Components are single glyphs; a few rare kanji use CJK Radicals Supplement or Ext-B shapes.",
      selfOnlyExamples: charsSelfOnlyExamples(built.index),
    },
    examples,
    radicals: {
      source: "Kangxi radical number from KANJIDIC2 (<rad_value rad_type=\"classical\">), mapped to the canonical radical glyph via Unicode Kangxi Radicals U+2F00–U+2FD5 NFKC-normalised to unified ideographs",
      tableSize: 214,
    },
    jlpt: {
      note: "KANJIDIC2's jlpt field is the legacy 4-level JLPT (1 = most advanced … 4 = most elementary). It is not the post-2010 N1–N5 scale. Only 2,230 of 13,108 KANJIDIC2 kanji carry it; most KanjiVG-covered kanji are missing it. 頑 is level 1 in KANJIDIC2 (the illustrative task example said 2); 日 is level 4.",
    },
    grade: {
      note: "KANJIDIC2 grade: 1–6 = kyōiku (elementary school year), 8 = remaining jōyō (junior high), 9/10 = jinmeiyō variants. null = not in those lists.",
    },
    licenses: {
      dataset: "CC BY-SA 4.0 (combined work). KanjiVG-derived stroke paths are also available under CC BY-SA 3.0; CC BY-SA 4.0 is permitted for adaptations of CC BY-SA 3.0 material (later BY-SA version).",
      files: [
        "licenses/CC-BY-SA-4.0.txt",
        "licenses/CC-BY-SA-3.0.txt",
        "licenses/KanjiVG-COPYING.txt",
        "licenses/EDRDG-LICENCE.txt",
      ],
      attribution: "See README.md and the license files in this directory. EDRDG requires attribution and links to its licence; KanjiVG requires attribution to Ulrich Apel / KanjiVG and share-alike.",
    },
    validation: {
      ok: true,
      checks: validation.summary.checks,
      strokePathsParsed: validation.summary.pathsChecked,
      pathDataGlobalBounds: validation.summary.pathDataGlobalBounds,
      sampleCharacters: SAMPLES,
      samplesPassed: validation.summary.samplesPassed,
      selfOnlyComponents: validation.summary.selfOnlyComponents,
      nonCjkComponents: validation.summary.nonCjkComponents,
      examples: validation.summary.examples,
      warnings: validation.warnings,
    },
  };

  writeFileSync(path.join(OUT_DIR, "index.json"), indexJson);
  writeFileSync(path.join(OUT_DIR, "strokes.json"), strokesJson);
  writeFileSync(path.join(OUT_DIR, "meta.json"), `${JSON.stringify(meta, null, 2)}\n`);

  // --- Report ---
  log("\nOutputs:");
  log(`  resources/kanji/index.json    ${(indexBytes / 1024).toFixed(1)} KiB (${(indexBytes / 1024 / 1024).toFixed(2)} MiB)`);
  log(`  resources/kanji/strokes.json  ${(strokesBytes / 1024).toFixed(1)} KiB (${(strokesBytes / 1024 / 1024).toFixed(2)} MiB)`);
  log(`  resources/kanji/meta.json     ${(Buffer.byteLength(JSON.stringify(meta, null, 2) + "\n") / 1024).toFixed(1)} KiB`);
  log(`  JSON total (index+strokes):   ${((indexBytes + strokesBytes) / 1024 / 1024).toFixed(2)} MiB uncompressed`);
  log(`  build time: ${((Date.now() - t0) / 1000).toFixed(1)}s`);

  if (jmdict) {
    log("\nExample coverage:");
    log(`  ${jmdict.stats.kanjiWithExamples} kanji have examples; ${jmdict.stats.kanjiWithThree} have 3; ${jmdict.stats.kanjiWithAtLeastOneCommon} have ≥1 common example; ${jmdict.stats.kanjiWithThreeCommon} have 3 common examples`);
    log(`  ${jmdict.stats.totalExamples} example words total: ${jmdict.stats.commonExamples} common, ${jmdict.stats.nonCommonExamples} non-common`);
  }

  log("\nSample characters:");
  for (const ch of SAMPLES) {
    log(`  ${ch}: ${JSON.stringify(built.index[ch])}`);
    const s = built.strokes[ch];
    if (s) log(`     strokes.json: ${s.paths.length} paths; first: ${s.paths[0].slice(0, 100)}${s.paths[0].length > 100 ? "…" : ""}`);
  }

  log(`\n✓ Wrote ${path.relative(ROOT, OUT_DIR)}/ (validation passed)`);
}

function charsSelfOnlyExamples(index) {
  return ["日", "食", "一", "人", "木", "本", "山", "川", "口", "手", "目", "耳"]
    .filter((ch) => index[ch] && index[ch].components.length === 1 && index[ch].components[0] === ch)
    .map((ch) => `${ch}: ${JSON.stringify(index[ch].components)}`);
}

main().catch((err) => {
  console.error(`\n✗ Build failed: ${err.stack || err.message}`);
  process.exit(1);
});
