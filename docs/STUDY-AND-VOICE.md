# Study, navigation, cards & sound — implementation notes (through 1.6.0)

This document covers the study, navigation, card-sizing and audio work through Miyo 1.6.0:

1. **How to recall** — a standalone, Renshuu-inspired study sheet: multiple mnemonics, a usage note, standalone examples, per-kanji mnemonics, related words and your own mnemonics. It is deliberately **context-free**.
2. **Library → Study** — the same sheet for saved words, alongside the existing Details view.
3. **Kanji sheet** — offline readings, meanings, components, KanjiVG stroke order, browser-like part history and its own **How to recall** panel (reading tip, mnemonics for one kanji and separate own notes).
4. **Local voice** — a word speaker, one whole-passage speaker at the end of the reading text, and a sentence-only speaker after you explicitly open a sentence.
5. **Navigation & scrolling** — Backspace / Alt+← / Alt+→ history for menus and drill-downs, plus eased wheel scrolling throughout the reader.
6. **Word-card size & readability** — resizable floating cards whose typography scales with the card, a larger default, presets in Settings, keyboard/reset controls and the UX reasoning for choosing width-linked sizing.

For user-facing instructions see the [README](../README.md). For full licence texts see [`THIRD_PARTY_NOTICES.md`](../THIRD_PARTY_NOTICES.md) and [`licenses/`](../licenses/).

## How to recall

The goal is a study page you could use without ever seeing the passage again. The design is inspired by the multi-angle vocabulary entries on [Renshuu](https://www.renshuu.org/) — usage notes, more than one mnemonic, examples, per-kanji notes, related words and learner-written notes — but Miyo is not affiliated with Renshuu and does **not** include its content or a full SRS.

### Flow

- The trigger lives at the top of every word card. Opening it pins the card (`onPin`) and mounts `StudyPanel`; closing the card unmounts the panel, while the AI response stays in a module-level renderer cache so reopening it is instant.
- The panel waits for the card's dictionary data (`dictionaryLoading`, which now refers only to Jisho/meaning availability) before starting the AI request. It never waits for, reads or sends the sentence breakdown. A quick open still gets the current word identity and meanings; the offline kanji rows, related words and own notes render immediately.
- The component is keyed by the displayed word/reading, and the request is rebuilt whenever word, surface, reading, POS or meanings change, so a stale hook can never sit under a corrected headword. Responses are cached by word identity rather than by card instance.
- **Sections:** how it's used (usage note); mnemonics (AI + yours); examples; kanji rows with on/kun readings, clickable parts and per-kanji mnemonics; related words from the local JMdict examples. A footer explains that the sheet is built from the word/reading/kanji, not a passage, and carries **Regenerate**.
- With no AI key, the panel still shows the offline kanji/parts, related words, your own mnemonics and a CTA that opens **Settings → Sensei**. No request is made.
- AI requests are serialized in the main process (`ai.recall`). The renderer keeps a module-level cache keyed by word identity; the main process keeps a true LRU of 80 responses keyed by `[word, reading, surface, lowercased POS, normalised meanings]`. **Regenerate** bypasses both; failures are not cached.
- The AI call can fail independently of the offline data; errors show the message, **Try again** and **Check Settings** (for auth issues). Existing study content remains visible during a failed refresh. The local kanji rows and own notes stay available.
- **Regenerate** keeps the previous content on screen while the new request runs and swaps it when a valid result arrives, so the card doesn't collapse or jump back to a spinner-only state.
- **Kanji-sheet mode:** `KanjiModal` mounts the same `StudyPanel` with `mode="kanji"` inside a collapsed **How to recall** trigger. Opening it sends a kanji-only request (no examples requested, no per-kanji hook row) and displays a **Reading & usage** note, the three mnemonic angles and the learner's kanji notes. Because the sheet already shows readings, parts and common words, the word-only examples, related-words and kanji-row blocks are hidden in this mode. Notes use a separate `kanji::時` key; going back closes recall first and part navigation resets it.

### What is sent (context-free)

The main process builds the request from the renderer input plus local kanji data. It explicitly strips/ignores any context fields first (older renderer builds may still send them):

```json
{
  "word": "推し",
  "surface": "推し",
  "reading": "おし",
  "romaji": "oshi",
  "partOfSpeech": "noun",
  "meanings": ["favourite (idol, character, etc.)", "push (for)", "support"],
  "kanji": [
    {
      "character": "推",
      "components": [
        { "character": "扌", "meaning": "hand" },
        { "character": "隹", "meaning": "bird" },
        { "character": "手", "meaning": "hand" }
      ],
      "meanings": ["conjecture", "infer", "guess", "suppose", "support", "push (for)"],
      "on": ["スイ"],
      "kun": ["お.す"]
    }
  ]
}
```

Notes:

- There is **no `context`, `contextSentence`, `contextTranslation`, `sentence` or passage field** anywhere in the outgoing body or prompt. A capture-proxy regression test sends decoy context fields with every request and asserts they never leave the renderer; it also checks the raw bodies contain no decoy or passage text.
- Components come from the local dataset; the kanji's radical is added when it is not already a component (推 → 手), so the model can use a plain-English gloss. Parts without a gloss are passed as bare characters, never fabricated meanings.
- Up to 8 meanings are sent and up to 8 meanings per kanji. Kanji meanings from KANJIDIC2 may start with a less common sense (推 starts with “conjecture”); sending the full list lets the prompt fit the word rather than anchoring on the first gloss.
- The vocabulary's part of speech is normalised (e.g. `partOfSpeech: "noun"`), and meanings are trimmed/normalised before both the cache key and the payload.
- The request is a separate request from passage/sentence analysis. A request is only sent when **How to recall** is opened with a key configured and the identity is not cached; **Regenerate** forces a new call.
- The cache key deliberately includes reading, surface, POS and meanings, so 推し (noun) and 推す (verb) never share hooks, and same-word different-sense entries do not reuse stale content.
- A kanji-sheet request sets `mode: "kanji"`. Its payload still carries no sentence/passage: the renderer sends the kanji with a representative reading and its meanings, and the main process adds the kanji's components, on/kun readings and up to six dictionary example words. Example words are used only for the reading/usage tip and are not echoed back as examples:

```json
{
  "mode": "kanji",
  "word": "時",
  "surface": "時",
  "reading": "とき",
  "partOfSpeech": "Kanji",
  "meanings": ["time", "hour"],
  "kanji": [
    {
      "character": "時",
      "components": [
        { "character": "日", "meaning": "day, sun" },
        { "character": "寺", "meaning": "Buddhist temple" }
      ],
      "meanings": ["time", "hour"],
      "on": ["ジ"],
      "kun": ["とき", "-どき"],
      "exampleWords": [
        { "word": "時間", "reading": "じかん", "meaning": "time" },
        { "word": "時計", "reading": "とけい", "meaning": "watch; clock" }
      ]
    }
  ]
}
```

- The main-process LRU key is `[mode, word, reading, surface, lowercased POS, normalised meanings]`; the renderer cache key includes `mode` too. A word entry and a kanji entry for the same characters therefore never collide.

### Prompt and schema

- Prompt: a standalone dictionary/study entry. It instructs the model to produce a general usage note, 2–4 word mnemonics covering `parts` / `sound` / `scene`, 1–2 standalone example sentences with English, and 1–2 mnemonics for each supplied kanji using only the supplied parts, readings and meanings. It states verbatim that the model must never refer to “this sentence / passage / the reading context”. It also forbids inventing components, presenting creative associations as etymology or history, referencing other learning services, and offensive/NSFW content.
- Kanji-sheet prompt: a separate branch for one kanji. It asks for a 1–2 sentence reading/usage note (on/kun patterns and typical compounds), 2–4 mnemonics covering `parts` / `sound` / `scene`, and `"kanji": []`. The same standalone, no-etymology, no-other-services and no-NSFW rules apply. `normalizeRecall` runs with no expected kanji hooks, so the three mnemonics become the top-level entry for the kanji and no duplicate per-kanji row is produced.
- JSON object mode, `max_tokens: 1600`, temperature `0.8`.
- Response contract in [`shared/types.ts`](../shared/types.ts):

```ts
type RecallMode = 'word' | 'kanji';
type RecallMnemonicStyle = 'parts' | 'sound' | 'scene';
interface RecallMnemonic { style: RecallMnemonicStyle; text: string; }
interface RecallKanjiHook { character: string; mnemonics: RecallMnemonic[]; hook?: string; }
interface RecallExample { ja: string; en: string; }
interface WordRecall {
  usage?: string;
  mnemonics: RecallMnemonic[];
  examples: RecallExample[];
  kanji: RecallKanjiHook[];
  // Deprecated mirrors kept only for older consumers; the 1.4.0 UI ignores them.
  wordHook?: string; soundHook?: string; remember?: string;
}
```

- `normalizeRecall` validates styles (with sensible aliases/fallback), deduplicates, caps at 4 word mnemonics, 3 per kanji and 3 examples, trims overlong strings (560/380/520/200/260 code points), requires both Japanese and English for examples, and maps one kanji entry per expected kanji in order. It lifts legacy `wordHook`/`soundHook`/`remember`/`hook` fields into the new shape so an older or partially compliant response still works. A response with only a usage note is rejected as `BAD_RESPONSE`; the UI shows a retryable error.
- `RecallRequest` retains optional `context?`/`contextTranslation?` only for old-renderer compile compatibility; the current renderer never sends them and `ai.recall` ignores them. Legacy `WordRecall` mirrors are transitional and ignored by the UI. `mode: 'kanji'` must name exactly one kanji; its reading may be empty in the main-process validator.
- A capture-proxy test verified the real payload from the running app: corrected word/reading (推し / おし), meanings, kanji components including 扌/隹/手 and all six 推 meanings; 17 calls produced 12 provider requests and 5 cache hits; decoy context never appeared in any request.

### Memory-aid rules

Mnemonics are creative aids, **not etymology**. The prompt forbids inventing extra components or presenting associations as historical facts; the UI labels each style (`Parts story`, `Sound-alike`, `Meaning picture`) and tells the reader that examples/usage are study aids. No WaniKani/Koohii content is used. This is not a full SRS: there is no review queue, scheduling, grading or quiz in 1.6.0. Renshuu is a design reference only.

### Your own mnemonics

- Stored locally in `localStorage` under `miyo-study-notes-v1`, keyed by `word|reading` for words and `kanji::時` for kanji sheets; up to 8 notes per subject, 600 characters each, newest first.
- Add, save and delete from the card or from **Library → Study**. The panel shows a `Yours` mnemonic card with a delete control; `Add your own mnemonic` opens a small textarea with a character count and inline validation.
- Own notes are never sent to an AI provider and do not depend on a key. They load even when the AI section is loading or has failed.
- Because the key is the word/reading, a note written for 推し shows up in both the card and Library → Study.
- Kanji-sheet notes are kept separately from word notes; a note written on 時's sheet belongs to 時, not to a word such as 時間. The panel title says **Yours** in both cases.

### Library → Study

- `LibraryModal` now has two views per saved word: **Details** (sentence context, gloss, Sensei note, source) and **Study** (the same standalone sheet). The tab strip is sticky inside the detail pane; switching views resets the detail scroll to the top.
- Study uses the saved word's reading, romaji, POS and meanings (`gloss` plus dictionary senses, deduplicated). It works after the original passage is gone and does not read the saved context.
- Kanji rows open the same `KanjiModal` as the card, nested over the Library. Closing the kanji sheet at its root returns to Library → Study; the Library's own back/forward history is independent of the kanji sheet's history.
- Kanji sheets opened over Library → Study carry the same **How to recall** panel; its notes and AI entry work over the Library, and `Backspace` closes recall, then the sheet, then returns to Study.
- A short hint in the sticky tab strip reminds users of `Alt+← / Backspace` and `Alt+→`.

### Tests

- `scripts/e2e-study.mjs` — standalone panel, multiple word mnemonics, usage, examples, per-kanji hooks, related words, no passage references in hooks/usage, own-note creation + persistence across close/reopen, two-kanji words, kanji part history/Alt+Left/Right/Backspace, root Back closing the sheet while the pinned study panel remains.
- `scripts/e2e-kanji-recall.mjs` — kanji-sheet trigger; no-key CTA + own kanji note + Settings return; AI reading tip and Parts story / Sound-alike / Meaning picture cards for 時; note and AI persistence across reopen; no duplicate example/related/kanji rows; Regenerate; Backspace closing recall before modal history; part navigation resetting recall; own-note deletion and storage under `kanji::時`.
- `scripts/e2e-recall-states.mjs` — no-key offline state + CTA, bad-key error + Settings link, recovery with a good key, header-kanji click keeping the card pinned, kana-only words, no per-sentence clutter.
- `scripts/e2e-nav.mjs` — Library Details ↔ Study history, own note in Library Study, nested kanji sheet history over the Library, sentence breakdown history, Settings tab history and recording/typing safety.
- `.scratch/recall-backend-test.mjs` (throwaway capture-proxy test) — 124 checks: decoy context never leaves the renderer, payload/key correctness, 12 requests for 17 calls, refresh/legacy/messy normalization, error handling. Summary in `.scratch/recall-backend-report.md`.
- `scripts/capture-docs.mjs` uses the mock recall endpoint for `docs/screenshots/recall.png` and captures `docs/screenshots/library-study.png`.

## Kanji sheet

### Data and build

The dataset is generated by [`scripts/build-kanji-data.mjs`](../scripts/build-kanji-data.mjs) and committed under [`resources/kanji/`](../resources/kanji/). The app only reads the JSON; the build script is not run at install or launch.

| Output | Size | Contents |
| --- | ---: | --- |
| `index.json` | 4.24 MiB | kanji → `{ strokes, grade, jlpt, radical, radicalNumber, on, kun, meanings, components, componentsSource, examples }` |
| `strokes.json` | 6.42 MiB | kanji → `{ viewBox, paths[] }` (KanjiVG path data, one path per stroke) |
| `meta.json` | 18.9 KB | sources, versions, hashes, coverage, selection rules, validation, output hashes |
| `README.md` | 25.5 KB | schema, coverage, licensing and integration notes |
| `licenses/` | — | CC BY-SA 4.0, CC BY-SA 3.0, EDRDG licence, KanjiVG copying |

Coverage in this snapshot (2026-12-26 UTC):

- 13,122 entries (KANJIDIC2 13,108; KanjiVG 6,431 kanji; union with 14 KanjiVG-only).
- 6,431 with stroke order and 79,194 paths; 6,691 KANJIDIC2-only entries have no stroke animation.
- 5,228 kanji have example words (13,525 examples, 7,359 marked common).
- Components: 6,302 KanjiVG-derived, 6,818 KRADFILE fallback, 2 empty.
- 594,125 validation checks; two consecutive builds are byte-identical.

Run `npm run kanji:build` to rebuild from `.scratch/kanji-raw` (or `--refresh` to re-download). The raw sources and analysis scripts stay in `.scratch` and are not required to build the app.

### Sources and licences

- **KanjiVG** — stroke-order paths and some groupings. © Ulrich Apel and contributors, CC BY-SA 3.0.
- **KANJIDIC2** — readings, meanings, grade, legacy JLPT, radical. © James William Breen / EDRDG, CC BY-SA 4.0.
- **KRADFILE** — components. © Michael Raine, James Breen, EDRDG, James Rose, KanjiCafe.com, CC BY-SA 4.0.
- **JMdict** — example words. © James William Breen / EDRDG, CC BY-SA 4.0.

The generated dataset is a derivative work distributed under **CC BY-SA 4.0** (CC BY-SA 4.0 is permitted for adaptations of CC BY-SA 3.0 material). It is **not** covered by Miyo's MIT licence. Attribution and licence links appear in the kanji sheet footer, the About credits, [`THIRD_PARTY_NOTICES.md`](../THIRD_PARTY_NOTICES.md), and `resources/kanji/licenses/`.

### UI behaviour and interpretation

- **Main process:** `electron/kanji.ts` lazily loads `index.json` and `strokes.json` on the first lookup and normalizes entries into `KanjiDetail`. It prefers `paths.length` over KANJIDIC2's `strokes` when KanjiVG paths exist, so the “N strokes” label always matches the animation.
- **Renderer:** `KanjiModal` opens from clickable kanji in the word card, recall/study rows, related words, component chips and the “Stroke order” link. Parts without data remain static rather than opening an empty sheet.
- **How to recall (1.6.0):** a collapsed trigger under the kanji meanings mounts `StudyPanel mode="kanji"`; it never requests AI content until opened. The panel shows a reading/usage tip, mnemonics and own notes, hides word-only example/related/kanji-row blocks, and uses page typography. `Backspace` / `Alt+←` closes recall first (the Back button's label changes to “Close How to recall”), then follows kanji history; opening a part or moving forward closes recall. Escape/Close still closes the whole sheet. Notes are stored under `kanji::<character>` and persist across close/reopen.
- **History (1.3.0):** each sheet keeps `{ character, scrollTop }` entries and an index. Clicking a part pushes an entry; the header shows a compact **Back / Forward** group (Forward disabled at the end), `step 2 of 3` when there is history, and `aria-keyshortcuts` hints. `Alt+←` / `Backspace` and `Alt+→` drive the same history through the navigation registry; Back at the root closes the sheet. Each step restores its own scroll position after the kanji detail loads. The title/readings/parts refresh immediately while the new sheet loads.
- **Nested modals:** opened from Library → Study, the sheet sits above the Library in the modal stack; Escape/Back close only the sheet, returning to the Library's Study view. The Library controller is inactive while the kanji controller is on top.
- **Stroke player:** `KanjiStrokePlayer` renders KanjiVG centre-lines with `fill:none`, `stroke-linecap/linejoin:round`. Each path gets `pathLength=1` and an animated `stroke-dashoffset` from 1 → 0. Controls: previous/next stroke, play/pause/replay, live “n / N” badge. `prefers-reduced-motion` starts completed and disables autoplay, while manual stepping still works.
- **Readings/meanings:** up to six meanings are shown in the heading with the remainder below. Kanji with no KANJIDIC2 reading show the character and an explanatory line instead of empty sections.
- **JLPT:** KANJIDIC2's `jlpt` field is the legacy four-level scale (1 = hardest). The sheet maps 1→N1, 2→N2, 3→N4, 4→N5, marks the chip as approximate in a tooltip, and explains the mapping in the footer. These are not official JLPT assignments.
- **Examples:** up to three JMdict examples with a **Common** badge where the source marks priority. Example ordering follows the builder's priority score; 食べる/読む/新しい can sit beyond the top three for some kanji.
- **Components:** shown as memory aids, not historical etymology. Some KRADFILE component shapes are variants or non-kanji glyphs; 34 are absent from the bundled Noto JP fonts and rely on Windows CJK fallback (`Microsoft YaHei`, `SimSun`) added to the JP font stacks and part-chip styles.
- **Attribution:** the footer credits KanjiVG, KANJIDIC2, KRADFILE and JMdict example words, with links to KanjiVG and the EDRDG licence; it also explains stroke-count and JLPT handling.

## Local voice

### Engine and model

- Runtime: [`sherpa-onnx-node`](https://www.npmjs.com/package/sherpa-onnx-node) **2.0.4** (Apache-2.0) with the `sherpa-onnx-win-x64` 2.0.4 prebuilt N-API addon (ONNX Runtime 1.28.2, MIT). No `node-gyp` or `electron-rebuild`; it loads unmodified in Electron 45.8.2 (N-API 10).
- Model catalog: [`electron/tts-catalog.ts`](../electron/tts-catalog.ts). 1.4.0 ships one curated entry:
  - **Supertonic 3 — Compact** (`supertonic-3-ja`), Suptone, 10 upstream voice styles (F1–F5, M1–M5), 44.1 kHz mono, ~145.3 MB required files + 15 KB OpenRAIL-M licence text, 8 diffusion steps.
  - Files download from the sherpa-onnx int8 export `csukuangfj2/sherpa-onnx-supertonic-3-tts-int8-2026-05-11` at revision `cca5a0e6c96e1d2c720986bf7e75fcc81dee3ae4`; the licence comes from `Supertone/supertonic-3` at revision `3cadd1ee6394adea1bd021217a0e650ede09a323`. Every URL is revision-pinned and every file has an exact byte size and SHA-256.
  - Licence: **BigScience OpenRAIL-M** for the weights; the mirror's MIT `LICENSE` applies to Suptone sample code, not the weights. The install folder includes `LICENSE-openrail.txt`, a manifest with per-file hashes, and all model files. The UI shows attribution and a licence link before install and requires an explicit consent step; it states Miyo is not affiliated with or endorsed by Suptone.
- No weights are bundled in the installer; the app never downloads during playback, only from an explicit Install action.

### Why only one model in 1.4.0

The model browser is intentionally curated against three gates: lightweight and runnable in this engine; Japanese verified; terms that allow download/use.

- **VITS `csukuangfj/vits-hf-zh-jp-zomehwh`** — worked technically (804 speakers, 22.05 kHz, RTF ≈ 0.19, sentence-level streaming), including some Japanese phrase output, and `っ` was an OOV in the lexicon. But it has no model licence, is a conversion of a community VITS trained on 804 game-character voices (Uma Musume/Genshin/Honkai), and was therefore rejected for the catalog.
- **Kokoro Japanese** — not available in sherpa-onnx 2.0.4: HF artifacts are Kokoro v1.1-zh (English/Chinese lexicons); Japanese needs unmerged PR [#3766](https://github.com/k2-fsa/sherpa-onnx/pull/3766) and a generated `lexicon-ja.txt`. Revisit if it lands.
- **Piper CSS10-JA** — clean Apache-2.0 single-voice model, but not turnkey for sherpa-onnx (needs a phonemizer/lexicon pipeline). Left as a future candidate.
- **Supertonic 3 full precision** — source ONNX is ~382 MB (heavy, and would require a conversion stage); the int8 export is the practical lightweight choice.

The catalog type is engine-aware (`supertonic` / `vits` config builders exist), so a properly licensed, tested model can be added by adding a catalog entry and files. Do not add models to the catalog just because they run; check voice/weight rights as well as the code licence.

### Install pipeline

`electron/tts.ts` owns everything; the renderer only calls IPC.

1. **Pre-flight** — catalog lookup, free-disk check (`fs.statfsSync`, ~10% headroom), explicit consent in the UI.
2. **Download** — files sequentially into `%APPDATA%\Miyo\tts\models\.installing-<id>\` using Electron `net.fetch`; each download is hashed while streaming. Per-file retries (up to 3) reset progress cleanly; a 10-minute per-file timeout prevents hangs. Progress emits at ~8 Hz.
3. **Verify** — size and SHA-256 must match the catalog; any mismatch fails closed and removes the temp directory.
4. **Commit** — write `manifest.json`, atomically rename the temp directory to `<id>\`, auto-select the model if none is active, emit state. The OpenRAIL-M licence is one of the verified files, so it is always saved with the model.
5. **Cancel** — aborts the active download, removes temp files, clears the installing state and does not show an error.
6. **Remove** — two-step confirmation in the UI; aborts an in-flight install, terminates any loaded engine for that model, deletes the folder, and clears the active selection (or selects another installed model).
7. **Storage** — `%APPDATA%\Miyo\tts\models\<id>\` plus `manifest.json`. Models survive app updates. The model browser's installed state is verified on each state read (manifest + file sizes); a missing file marks the model unavailable until reinstalled.

### Synthesis and playback

- Main process (`TtsService`):
  - Loads the active model with `OfflineTts.createAsync` (does not block the event loop), lazily on first playback; caches the instance; drops it after 3 minutes idle. There is no dispose API in the addon; dropping the reference is best-effort, and a hard unload would require a worker thread (see below).
  - Serializes all playback requests through a queue: one `OfflineTts` handle must never generate concurrently. Cached clips bypass the queue. The renderer ignores stale responses, so rapid clicks do not produce out-of-order audio.
  - Generation uses `generateAsync` with a fixed seed derived from the cache key, `sid` clamped to the model's speaker count, `speed` clamped to 0.70–1.50, and `lang: 'ja'` (required; the default is English).
  - **Electron gotcha:** `enableExternalBuffer` must be `false`. Electron's N-API environment disallows external ArrayBuffers; the addon defaults to `true`, which surfaces as `External buffers are not allowed` (sync) or `TTS settlement failed` (async). `electron/tts.ts` sets `false` explicitly.
  - Supertonic emits roughly 0.36–0.73 s of leading/trailing silence. `trimSilence` finds the first/last sample above 0.007, keeps 75 ms of padding and applies a short fade.
  - The trimmed float samples are encoded in-process as 16-bit mono PCM WAV, returned as base64, and cached in memory (LRU, 24 clips). The renderer plays a data URL via `new Audio(...)`; the CSP allows `media-src 'self' data: blob:`.
  - Measured on the development PC (Ryzen 7 5800X3D): model load ~0.6–0.75 s; 2-character word ~0.44 s; 3.6 s of speech ~0.8 s; 12 s ~2.1 s (RTF 0.175–0.33). A trimmed 推し clip was 0.61 s and ~54 KB; a repeat was served in <10 ms. Local synthesis adds a few hundred MB RSS while loaded; the main process reported ~512 MB after several generations in the Electron probe.
  - **Whole-passage support (1.3.0):** the per-request text limit was raised from 600 to **3,000 characters**. Supertonic itself splits long input into sentence chunks internally (≈120 Japanese characters per chunk, 0.3 s gaps), so one request can read the whole captured text sequentially. Generation is still a single queued job; on long passages the spinner can remain for several seconds before audio starts. `e2e-voice` synthesizes a 608-character test passage in one call and checks its WAV format/duration.
- Renderer (`lib/speech.ts`, `SpeakButton`):
  - One shared audio element at a time; one button shows loading/playing state, all others remain idle.
  - A `NO_VOICE`/`NOT_INSTALLED` result shows a toast and opens **Settings → Voice**; other errors show the message. Stop while loading/playing is handled without leaving a stuck spinner.
  - Cache keys include the text and a salt of model/speaker/speed, so changing voice settings changes the key and regenerates.
  - `SpeakButton` supports an icon variant and a pill variant, and an optional more specific `ariaLabel` while keeping the visible label short.
- UI (1.4.0, including card sizing):
  - **Word** — small speaker icon in a word card's header; reads the surface/dictionary word.
  - **Whole passage** — one small circular speaker at the end of the left reading text, next to “That’s the whole selection”; reads `session.tokenized.text` in full. It is the only audio control in the left pane; there is no speaker after each sentence.
  - **One sentence** — `Hear sentence` pill in the right-hand sentence breakdown bar (`Sentence 2 of 3`), visible only after the user explicitly opens a sentence under **Sentence by sentence**. There is no audio on the sentence rows themselves, and the word card no longer carries a sentence-audio button.
  - `VoiceSettings` — state card, speaker dropdown, speed slider, test phrase, model card with licence/attribution, size, voices, consent panel, progress + Cancel, install/select/remove, Hugging Face links, privacy note. All actions have inline error states.

### Packaging and verification

- `sherpa-onnx-node` and `sherpa-onnx-win-x64` are production dependencies; `sherpa-onnx-node` is external in the esbuild main bundle. `asarUnpack` unpacks both packages so the `.node` addon and its sibling `onnxruntime.dll`, `sherpa-onnx-c-api.dll` and `onnxruntime_providers_shared.dll` are loadable from `app.asar.unpacked`.
- Build on Windows x64 with optional dependencies enabled (`npm ci`); do not use `--omit=optional`.
- The packaged build is tested for: `app.asar.unpacked/node_modules/sherpa-onnx-win-x64` files, TTS state, model install (or a pre-seeded model), synthesis, and playback. The installer is ~23 MB larger for the native runtime; the kanji dataset adds ~10.65 MiB as extra resources. Voice weights are not in the installer.
- `scripts/e2e-voice.mjs` (npm `e2e:voice`) exercises consent, cancel, full download + checksums + licence on disk, direct WAV output and caching, a 608-character whole-passage synthesis, speaker/speed settings, test voice, word audio, whole-passage icon audio, opened-sentence audio, absence of per-sentence buttons, remove, and the no-voice recovery path. It needs the mock AI server and a network connection; the first run downloads ~139 MB to a throwaway profile.
- `scripts/e2e-study.mjs`, `scripts/e2e-recall-states.mjs`, `scripts/e2e-nav.mjs` and `scripts/e2e-scroll.mjs` cover the study, kanji, navigation and scrolling flows.

### Adding a voice model

1. Verify it runs with the installed `sherpa-onnx-node` version and that Japanese is actually the target language/voice (test kana, kanji, punctuation and a long sentence).
2. Confirm a licence that permits downloading and use, and record attribution and a licence URL. Do not rely on a mirror's code licence for weights.
3. Add a `TtsCatalogModel` entry in `electron/tts-catalog.ts`: pinned file URLs/revisions, exact sizes, SHA-256 hashes, installed filenames, engine config, generation options and voice labels. Include the licence text as a catalog file so it is saved beside the model.
4. Add/verify an engine config branch in `TtsService.buildEngineConfig`; if explicit consent text is needed, the model card's attribution/licence fields already drive it.
5. Add a `speakers` list no longer than the model's real speaker count; `sid` is clamped. Test switching speakers and speed, trim behaviour, and a cached second play.
6. Extend `scripts/e2e-voice.mjs` or add a catalog-specific check; update `THIRD_PARTY_NOTICES.md`, `licenses/`, the README and this document.

### Known limitations / future work

- One model in the catalog; the voice browser's copy says more will be added when compatible, properly licensed models qualify.
- No hard cancellation of a single in-flight synthesis; the request queue finishes and the renderer ignores stale results. A worker-thread engine would allow terminating generation and deterministic engine unload. Whole-passage synthesis in particular keeps running in the main process if you press Stop during generation.
- Whole-passage audio is one generated clip from one request; there is no streaming start, word-level highlighting, sentence skip control or audio export. A 3,000-character passage can take a noticeable time to generate and uses several MB of memory; most captures are far shorter. Long-text support is verified at 608 characters.
- Single-sentence audio is intentionally available only after opening a sentence; there is no speaker on every sentence row and none in the word card. Word audio in the card header reads the word only.
- No listening tests or ASR round-trip were performed for release; waveform/format checks and native synthesis are covered, and quality is ultimately model-dependent. Names, numbers and unusual readings may be wrong.
- A future engine/model update should invalidate cached clips (cache keys include model id; add a model revision if files change). Speech clips are in-memory only, so restarting clears them.
- Voice downloads depend on Hugging Face availability; there is no mirror fallback yet. The model is community-converted for sherpa-onnx, not an official Suptone distribution.

## Navigation history

### Behaviour

- `Alt+←` and `Backspace` go back one step; `Alt+→` goes forward. The kanji sheet also shows visible Back/Forward buttons with the same semantics; Forward is disabled when there is nowhere to go.
- Scopes:
  - **Kanji sheet:** each part you open is a history entry; Back at the root closes the sheet and returns to whatever opened it (card or Library Study). Forward reopens parts; each entry restores its scroll position.
  - **Settings:** each tab click pushes a tab entry; Back walks visited tabs, then closes Settings at the first tab. Forward walks forward again. Opening Settings fresh resets history to its initial tab.
  - **Library:** Details ↔ Study are history entries; a nested kanji sheet has its own independent stack on top. Back at Details closes the Library; Forward reopens Study if you came back from it.
  - **Sentence breakdowns:** selecting a sentence pushes an entry; Back walks previous sentences and then returns to the overview; Forward reopens the sentence you left (including from the overview). Clicking around after going back trims the forward branch, browser-style. Back on the overview does nothing.
- The topmost open controller handles the keys. While a modal (including a nested kanji sheet) is open, the Reader's sentence controller is disabled so keys never act on content behind the dialog. When a modal has no history of its own (e.g. paste/edit), Back does nothing rather than reaching behind it.
- `Backspace` is ignored in inputs, textareas, selects, contenteditable elements and `role="textbox"` so editing text, API keys, search and mnemonics is never hijacked. IME composition, `event.repeat`, already-handled events and modifier combinations other than Alt are ignored.
- During **hotkey recording** in Capture & OCR, navigation is suppressed (`setNavigationSuppressed(true)`); the recorder handles Backspace/Alt itself. Escape still cancels recording; Escape closes only the topmost modal through the shared modal stack.
- The Reader's sentence controller is active only when no App modal and no local kanji sheet is open. It calls `closeHover()` before changing sentences.

### Implementation

- [`src/renderer/reader/lib/navigation.ts`](../src/renderer/reader/lib/navigation.ts):
  - A module-level controller stack; `useNavController(active, { back, forward })` pushes the controller while active/mounted and removes it on cleanup. The last registered active controller is topmost.
  - `installNavigationHotkeys()` installs one window capture keydown listener. Handlers return `boolean`; when handled, the event is `preventDefault()`ed and `stopPropagation()`ed. Editable targets and suppressed state are skipped before consulting controllers. `NAV_BACK_HINT`/`NAV_FORWARD_HINT` are shared by titles and the About screen.
  - `useHistoryState<T>(initial)` is the small history reducer used by Settings and Library (`value`, `push`, `back`, `forward`, `canBack`, `canForward`, `reset`).
- [`src/renderer/reader/components/Modal.tsx`](../src/renderer/reader/components/Modal.tsx):
  - A module-level modal stack. Only the topmost modal handles Escape and Tab focus trapping; Escape closes one level at a time, so Escape over a kanji sheet over the Library closes only the sheet. Focus is restored only when the closing modal was topmost.
- Settings uses `useHistoryState<SettingsTab>` and resets scroll on tab change; `KanjiModal` uses its `{ character, scrollTop }` history; `LibraryModal` uses `useHistoryState<'details' | 'study'>`; `ReaderView` keeps the sentence history and registers/removes its controller based on `modalOpen`/`kanjiChar`.
- `scripts/e2e-nav.mjs` verifies sentence history (including multi-step Alt+Left/Backspace), Library views, nested kanji over Library, Settings tabs, Backspace inside a note/search/API field, and suppression while recording a shortcut.

## Smooth scrolling

### Behaviour

- Wheel scrolling in every scroll container is eased through `requestAnimationFrame` with an ease-out cubic curve (250–350 ms, distance-scaled). A notch no longer jumps a fixed distance in one frame; repeated ticks accumulate into one target so a continuous gesture glides and settles after the last tick.
- The handler is installed once at app start (`installSmoothWheel()` in `src/renderer/reader/main.tsx`). It only takes over plain vertical wheel input: editable controls, ctrl/meta (zoom/browser zoom), shift and horizontal-dominant gestures keep their native behaviour. Reduced-motion preferences apply the target instantly.
- Chaining: the innermost scrollable ancestor with room in the wheel direction receives the scroll; at an edge it walks outward to the next scrollable ancestor, preserving native-like overflow chaining (e.g. document/body, reading pane, Sensei, modal bodies, Library list/detail).
- Hover cards keep their own ownership rules in `ReaderView`:
  - A tall card scrolls its `.hc-body` internally; a tall transient card stays open at its edge rather than dismissing.
  - A short transient card has nothing to scroll; the wheel is forwarded to the content behind it and the card dismisses.
  - A pinned card scrolls its body first, then the page behind at the edge.
  - Hover suppression lasts through a wheel glide (plus a short beat) and pointer intent: a deliberate pointer move after a wheel tick can still open a card, while content gliding under a resting cursor cannot. Programmatic resets (e.g. Sensei's scroll-to-top on sentence change, card top on study open) are silent and do not suppress hover in other panes.
- Programmatic helpers: `smoothScrollTo(el, top, { announce? })` (silent by default), `smoothScrollBy(el, delta, { announce? })` (announces by default), plus `smoothScrollTarget(el)` (pending target), `isSmoothScrolling(el)`, `findScrollableAncestor(el, deltaY)` and `normalizeWheelDeltaY(event, el)`.
- Scroll activity is broadcast as `miyo:scroll-activity` (`{ el, active, top }`) only for announced (wheel) glides. ReaderView scopes suppression to the token's own scroll container so a glide in one pane never blocks hover in another.
- `prefers-reduced-motion: reduce` makes wheel jumps instant; `e2e-scroll` covers this emulation.

### Implementation and tests

- [`src/renderer/reader/lib/smoothScroll.ts`](../src/renderer/reader/lib/smoothScroll.ts) — rAF animations per element, pending-target accessors, chaining helpers and the single wheel listener.
- `scripts/e2e-scroll.mjs` — verifies eased reading/Sensei/Library/Settings/card/modals scrolling, frame progression, chaining, tall/short/pinned hover-card semantics, hover safety after wheel, reduced motion, and scroll preservation during nav history.
- `scripts/e2e-hover.mjs` — updated timings and assertions for the smooth path while keeping hover delay, tall-card internal scroll, short-card forwarding, pinning and instant click semantics.

## Word-card size & readability

### Problem and approach

The floating word card was fixed at 388 px with much of its body text at 10.4–11.3 px and secondary labels at 8.2–8.8 px. On a 1120×780 reader window that is readable on a large monitor but cramped on smaller screens or for anyone who wants larger type, and the reading-pane **Text size** setting intentionally does not affect cards.

The chosen model is **width-linked scaling**: a card has one comfortable ratio between its width and its typography, so making the card bigger makes the text bigger instead of only adding empty space. That matches the user's mental model (“resize the card to make the font bigger”), avoids a second unrelated slider, and makes the default simply more readable.

### Defaults and math

- **Default width:** 440 px (was 388 px), with a default typography scale of 440 / 388 = **1.134**.
- **Range:** 360–640 px, clamped. **Typography scale:** `clamp(width / 388, 0.9, 1.65)`. At 640 px the scale is 1.65; at 360 px it is 0.928.
- **Max height:** `min(480px × scale, 100vh − 30px)`, so a larger card can show more content while never exceeding the viewport.
- **Controls:** a small grip at the card's bottom-right corner (`MoveHorizontal` icon); drag horizontally to resize. The card's text, header, buttons and study sheet scale live through a `--hc-scale` custom property. The card pins when the grip is pressed so it cannot close mid-drag or shrink away from the pointer.
- **Reset:** double-click the grip (or **Settings → Reading → Word card size → Comfortable**). Resets to 440 px.
- **Keyboard:** focus the grip (it is a `role="slider"` with `aria-valuemin/max/now/valuetext`). `←`/`→` step by 20 px, `Shift+←/→` by 60 px, `Home` goes to 360 px, `End` to 640 px.
- **Settings:** **Settings → Reading → Word card size** offers **Compact (370) / Comfortable (440) / Large (520) / XL (600)**, shows the current `N px (N%)`, and is independent of the reading-pane text-size buttons and the reading sample. Custom dragged widths leave no preset highlighted and display their exact size/percentage.
- **Persistence:** stored as `cardWidth` in the existing `miyo.prefs.v1` prefs. Older prefs without the field load the 440 px default; invalid/out-of-range values clamp. Width survives closing cards, settings changes and app restarts.
- **Viewport:** the card width is `min(width, 100vw − 28px)` and the existing layout code clamps left/top, so a wide card on a narrow window still fits. The `e2e-card-size` test checks no horizontal document overflow at 640 px.

### Typography implementation

- `src/renderer/reader/lib/cardSize.ts` owns `CARD_WIDTH_BASE/MIN/MAX/DEFAULT/STEP`, `CARD_WIDTH_PRESETS`, `clampCardWidth`, `cardScaleForWidth` and `cardScalePercent`.
- `hovercard.css` and `study.css` wrap every pixel `font-size` in `calc(var(--hc-scale, 1) * Npx)`. In a word card the `--hc-scale` set on `.hover-card` cascades into both the card chrome and the embedded `StudyPanel`/recall/kanji-row content. In Library → Study and the kanji sheet the variable is unset, so `var(--hc-scale, 1)` is **1** and those surfaces keep their existing page typography. This is why the same study components can scale inside the card without turning the Library page into a poster.
- Tiny labels were raised to a **9 px floor before scaling** (≈10.2 px at the default 1.134), so 8.2–8.8 px uppercase kickers and footer text are no longer microscopic. Body sizes in the card (usage, mnemonics, examples, related words) land around **12.0–12.6 px at default** and **15.3–15.6 px at 560 px**; the mapped word title is ~35 px at default. Example measured by `e2e-card-size`: default `usageFont = 12.02`, `mnemonicFont = 12.25`; at 560 px `15.30` / `15.59`.
- The card root also receives `font-size: calc(var(--hc-scale, 1) * 12px)` for any inherited text. Structural spacing (padding, gaps, fixed chip heights) stays in px so the enlargement prioritises text; the icon/grip hit areas remain comfortable.
- `data-card-width` on the card root and the visible `N px` badge while dragging give feedback during resize; the card repositions through its existing `ResizeObserver` + layout effect.

### UX recommendations and choices

- **Make the unmodified card readable first.** Raising the default from 388 px/10.8 px to 440 px/12.2 px and applying the 9 px label floor fixes the “too small by default” complaint without requiring any interaction.
- **One intuitive control instead of two competing size settings.** Width and text scale move together; the reading-pane **Text size** remains for Japanese body text only. If a text-only scale is wanted later, it should be a separate explicit "Card text" control, not silently mixed into width.
- **Resize directly where the reader is looking.** The corner grip gives immediate manipulation and a percentage-free `px` readout; Settings presets give discoverability and precision. Double-click reset and keyboard arrows cover non-drag users and accessibility.
- **Pin on interaction, not on hover.** Pressing the grip pins a transient card so shrinking, resetting or dragging past the card edge cannot dismiss it unexpectedly.
- **Keep long study sessions on the page layout.** Library → Study already uses a wider, calmer page with larger type; for sustained review, saving the word and reading it there is more comfortable than an enlarged card. The README recommends this; the card stays the quick “in-context look-up” surface.
- **Not attributed to card size:** the kanji sheet is a separate dialog and keeps its own fixed sizing; Japanese reading text follows **Settings → Reading → Text size**; Windows display scaling and app window size still affect overall density. A future pass could offer a text-only zoom for the kanji sheet and a full-card “expand” mode, but both are deliberately out of scope here.

### Tests

- `scripts/e2e-card-size.mjs` covers: default 440 px and larger word typography; dragging +100 px on a transient card (pins, resizes, scales text, persists); close/reopen persistence; double-click reset; study-sheet body-size floor and proportional growth at 560 px; Home/End clamping and Arrow keys; on-screen/overflow checks at 640 px; Settings presets and current-size text; preset applied to the next card; restart persistence; reset through Settings.
- `scripts/e2e-hover.mjs`, `e2e-scroll.mjs`, `e2e-study.mjs`, `e2e-recall-states.mjs`, `e2e-nav.mjs` and `e2e-voice.mjs` were re-run after the default/typography change; hover-card sizing assumptions in the scroll/hover checks are computed from the live card, not hardcoded.
- `scripts/capture-docs.mjs` recaptures the larger default card and the Reading settings row; `settings-reading.png` shows **Word card size**.

## Verification summary (1.6.0 kanji recall)

- `scripts/e2e-kanji-recall.mjs` → `KANJI_RECALL_OK` in dev and against the packaged `release/win-unpacked/Miyo.exe`: no-key CTA + own kanji note + Settings return; reading & usage tip and Parts story / Sound-alike / Meaning picture cards for 時; no duplicate examples/related words/kanji rows; Regenerate; note and AI persistence; Backspace closing recall before modal history; part navigation resetting recall; own-note deletion; and the same flow over **Library → Study**.
- **Full core Playwright suite on the final 1.6.0 build:** `e2e-tokenizer`, `e2e-ai`, `e2e-ai2`, `e2e-resume`, `e2e-manual-library`, `e2e-hotkey`, `e2e-hotkey-remap`, `e2e-smoke`, `e2e-ocr`, `e2e-ocr-quality`, `e2e-smallfont`, `e2e-hover`, `e2e-scroll`, `e2e-study`, `e2e-kanji-recall`, `e2e-recall-states`, `e2e-nav`, `e2e-card-size`, `e2e-themes`, `e2e-vertical`, `e2e-manga`, `e2e-multi` — all passed; `e2e-voice` → `VOICE_OK`.
- **Packaged 1.6.0** (`release/win-unpacked`): OCR (local + Windows fallback), TTS before/after OCR, and kanji recall (including Library → Study) passed; the fake-feed updater downloaded 9.9.9 to 100%. Installer: `Miyo-Setup-1.6.0.exe` 209,848,687 bytes, SHA-256 `da25b94623877db5e44f7b25d5cf1a73cc561dbc76e1b4aa9da89d1a1337dbf4`; blockmap SHA-256 `c9a669948e5a9737cced54f3a2a123e4f3cbcd7da2bd152eb4a06c812cd643a9`.

## Verification summary (1.4.0 work)

- `npm run typecheck`, `npm run build` and `npm run dist` pass on the final tree; `Miyo-Setup-1.4.0.exe` is 173,508,861 bytes with SHA-256 `a2d642702d70fa647f30750c1ae7d6c0e02e2674f4d48e1d04a0458c3f99fdb6` (blockmap SHA-256 `a48cd14a1930d7c2d1b1063a05161d441f3c33c56aa269986c9a7e0664b3143e`).
- **Full core Playwright suite on the final 1.4.0 build:** `e2e-tokenizer`, `e2e-ai`, `e2e-ai2`, `e2e-resume`, `e2e-manual-library`, `e2e-hotkey`, `e2e-hotkey-remap`, `e2e-smoke`, `e2e-ocr`, `e2e-smallfont`, `e2e-hover`, `e2e-scroll`, `e2e-study`, `e2e-recall-states`, `e2e-nav`, `e2e-card-size`, `e2e-themes`, `e2e-vertical`, `e2e-manga` — all passed; `e2e-multi` passed on the 200% DPI secondary display; `e2e-voice` → `VOICE_OK` on the final build.
- **Card size (`e2e-card-size` → `CARD_SIZE_OK`):** default 440 px / scale 1.134 / ~35 px word title; +100 px drag on a transient card → 540 px, pinned, typography scaled, prefs persisted, no page overflow; close/reopen keeps 540; double-click resets to 440; study body fonts 12.02/12.25 px at default → 15.30/15.59 px at 560 px; Home/End clamps 360/640; Settings **Large** preset (520) applies to the next card and survives an app restart; **Comfortable** resets to 440 and the row shows `440 px (113%)`.
- **Regression coverage:** hover semantics, 16 smooth-scroll checks, study/recall states, navigation, voice and 200% DPI multi-display all passed with the larger default card and scaled typography. Study payload capture still passes 124/124 (decoy context never sent). The 608-character whole-passage synthesis test remains green.
- **Packaged 1.4.0 build** (`release/win-unpacked`): reports version 1.4.0; native TTS loads from `app.asar.unpacked`, seeded model detected, synthesis returns valid 44.1 kHz WAV; whole-passage and word audio play; a default card measures 440 px / scale 1.134 with a 35.15 px word title; dragging to 540 px pins it, scales the title to 43.14 px, persists `cardWidth: 540`, and stays on-screen; double-click resets; study fonts 12.02/12.25 px; kanji data loads; Backspace/Alt+← at the kanji root closes only the sheet; Reading shows Word card size at `440 px (113%)` with all presets; page-error free.
- **Updater:** the packaged 1.4.0 build downloaded a fake 9.9.9 feed (100%) and surfaced “ready to restart”; the real 1.3.0 → 1.4.0 GitHub feed path was verified after publishing. Full results are in `.scratch/release-notes-1.4.0.md`.
- Docs screenshots recaptured from the final build, including `card-size.png` (560 px card with scaled study text), `recall.png`, `settings-reading.png` (with Word card size), `library.png` / `library-study.png`, and the voice/kanji screenshots.
