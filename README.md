<div align="center">
  <img src="build/icon.png" alt="Miyo app icon" width="112" />
  <h1>Miyo</h1>
  <p><strong>見読 — Japanese reader</strong></p>
  <p>See Japanese? Read Japanese. Press <kbd>Alt</kbd>+<kbd>J</kbd> over any Japanese on your screen, drag a selection, then hover words, click sentences, study kanji and hear it read aloud.</p>
  <p>
    <a href="https://github.com/reofficial/miyo/releases/latest"><strong>Download for Windows</strong></a>
    &nbsp;·&nbsp;
    <a href="#screenshots">Screenshots</a>
    &nbsp;·&nbsp;
    <a href="#using-miyo">How it works</a>
  </p>
  <p>
    <a href="https://github.com/reofficial/miyo/releases/latest"><img src="https://img.shields.io/github/v/release/reofficial/miyo?style=flat-square&color=2f6b4f&label=latest%20release" alt="Latest release" /></a>
    <img src="https://img.shields.io/badge/platform-Windows%2010%20%7C%2011-1c4534?style=flat-square" alt="Windows 10 and 11" />
    <a href="LICENSE"><img src="https://img.shields.io/github/license/reofficial/miyo?style=flat-square&color=55755a" alt="MIT License" /></a>
  </p>
</div>

![Miyo welcome screen](docs/screenshots/welcome.png)

Miyo is a small Windows app for reading Japanese you come across: a line of game dialogue, a manga speech bubble, a menu, a webpage, a PDF. Press `Alt+J`, drag over the text, and it opens in a reader beside whatever you were doing. Hover a word for its reading and meaning, click it to pin the card, click a sentence for a plain-English explanation, open a kanji's stroke order, or hear the word or line read aloud with a local Japanese voice. Save the words you want to remember; move on.

OCR, the dictionary card, kanji details and the optional voice all run on your PC. Word meanings come from the free [Jisho](https://jisho.org) dictionary (lookups need a connection), kanji readings and stroke order are bundled offline, and a voice model is a one-time download from Hugging Face. For deeper, sentence-level explanations and memory hooks, connect your own key to **Sensei**, Miyo's optional AI reading guide (DeepSeek, OpenAI, Google Gemini, OpenRouter, Groq, Mistral, xAI, or a custom endpoint). Screenshots and OCR text stay on your PC; only the text Sensei is asked about goes to your chosen provider.

## Highlights

- **Read from anywhere** — Press `Alt+J` over Japanese in a game, manga, browser or PDF, then drag a box around it. No copy-paste and no switching apps. The overlay works on every monitor, and you can remap the shortcut.
- **Hover for the word** — See the dictionary form, reading, romaji, part of speech, JLPT level and meanings at a glance. Particles and endings also get short grammar notes. This works without an AI key.
- **Click for the bigger picture** — Clicking a word pins its card and leaves Sensei’s panel exactly where it is. Click a sentence (or its row in Sensei) to ask Sensei, Miyo's optional AI reading guide, for that sentence's breakdown: a natural translation, tone, grammar and nuance notes, a word-by-word gloss and a summary of the whole passage. With your own key, Sensei can also catch misread slang or names.
- **Remember it** — Every word card has a **How to recall** panel: a vivid, original memory hook written by Sensei, plus the word's kanji broken into parts with plain-English meanings. Open any kanji for an offline **kanji sheet** — animated stroke order, on/kun readings, JLPT and grade, clickable components, and real example words. Hooks are clearly labelled as creative memory aids, not etymology; no WaniKani or other proprietary mnemonic content is used.
- **Hear it** — Click the speaker on a word card or **Hear** in a sentence breakdown. Miyo uses a real neural Japanese voice that runs locally (Supertonic 3 via sherpa-onnx; no Windows SAPI and no AI key). Install a ~139 MB model from Hugging Face in **Settings → Voice**, pick one of 10 voices, adjust speed and test it; the same panel lets you cancel, switch or remove it. Installed models keep their licence, and words and sentences play offline afterwards.
- **Save what you're learning** — Keep words with their reading, meanings, the sentence you found them in and Sensei's note. Search and prune your library later.
- **Make it comfortable** — Choose a theme — green Clover, warm Washi, Indigo or dark Sumi — adjust text size and colour coding, and decide how quickly hover cards open. Tall cards scroll cleanly; minimize and hide-to-tray keep Miyo out of the way.
- **Small text and vertical manga** — OCR is tuned for tiny game UI and right-to-left tategaki. If a character is still misread, **Edit text** shows the original capture so you can fix it in seconds.
- **Private by default, no account** — OCR, kanji lookup and speech synthesis run locally, screenshots are deleted after reading, and no telemetry is collected. When Sensei is on, only the text being explained or studied goes to your chosen AI provider. Free and open source under MIT.
- **Stays current** — Installed copies check GitHub Releases, download new versions in the background and install them when you restart or quit, so you don't run the installer every time.

## Screenshots

<table>
<tr>
<td width="50%"><img src="docs/screenshots/overview.png" alt="Passage overview in the Miyo reader" /></td>
<td width="50%"><img src="docs/screenshots/sentence-breakdown.png" alt="Sentence breakdown with a pinned word card" /></td>
</tr>
<tr>
<td align="center"><em>Sensei reads the whole passage: translation, level, tone, gist and per-sentence translations.</em></td>
<td align="center"><em>A word card pinned while Sensei breaks down the sentence; the speaker and Hear controls are in the card header and sentence bar.</em></td>
</tr>
<tr>
<td width="50%"><img src="docs/screenshots/recall.png" alt="How to recall panel with memory hook and kanji parts" /></td>
<td width="50%"><img src="docs/screenshots/kanji.png" alt="Kanji sheet with animated stroke order, readings, parts and example words" /></td>
</tr>
<tr>
<td align="center"><em><strong>How to recall</strong>: a memory hook for the word, plus its kanji, parts and plain-English meanings — local kanji data, AI hook.</em></td>
<td align="center"><em>Kanji sheet: KanjiVG stroke order, readings, clickable parts and common example words. Data credits are below.</em></td>
</tr>
<tr>
<td width="50%"><img src="docs/screenshots/settings-voice.png" alt="Miyo settings — Voice, with local voice controls and a Hugging Face model" /></td>
<td width="50%"><img src="docs/screenshots/library.png" alt="Vocabulary library" /></td>
</tr>
<tr>
<td align="center"><em>Settings → Voice: install one lightweight model from Hugging Face, pick a voice, adjust speed and test it.</em></td>
<td align="center"><em>Saved words keep their reading, meanings, source sentence and Sensei’s note.</em></td>
</tr>
<tr>
<td width="50%"><img src="docs/screenshots/settings-reading.png" alt="Miyo settings — Reading" /></td>
<td width="50%"><img src="docs/screenshots/settings-capture.png" alt="Miyo settings — Capture and OCR" /></td>
</tr>
<tr>
<td align="center"><em>Reading settings: theme, text size, colour coding and word-card delay.</em></td>
<td align="center"><em>Capture and OCR settings, with OCR driven by Windows’ built-in engine.</em></td>
</tr>
<tr>
<td width="50%"><img src="docs/screenshots/settings-about.png" alt="Miyo About screen with the 見読 wordplay and clover emblem" /></td>
<td width="50%"><img src="docs/screenshots/theme-sumi.png" alt="Miyo using the Sumi dark theme" /></td>
</tr>
<tr>
<td align="center"><em>About Miyo: the 見読 wordplay, clover-halo emblem, updates and credits.</em></td>
<td align="center"><em>The Sumi theme: the same reader in a low-light ink palette. Clover, Washi and Indigo keep the light paper look.</em></td>
</tr>
</table>

![Miyo selection overlay framing a line of game dialogue](docs/screenshots/overlay.png)

<sub><em>Pressing <code>Alt+J</code> over a visual novel: the overlay dims the screen while you frame the line. (Demo scene rendered for this screenshot.)</em></sub>

## Download &amp; install

1. Open the [latest release](https://github.com/reofficial/miyo/releases/latest) and download `Miyo-Setup-<version>.exe`.
2. Run the installer. It installs per-user by default, so administrator rights are not required.
3. Start **Miyo** from the Start menu or desktop shortcut.
4. Make sure the **Japanese OCR** feature is installed in Windows (see [Requirements](#requirements)). Miyo shows the status on its welcome screen and in **Settings → Capture &amp; OCR**.
5. Press your capture shortcut (`Alt+J` by default) anywhere, or click **Capture** in the title bar.

> [!NOTE]
> The installer is not code-signed yet, so Windows SmartScreen may ask for confirmation the first time. Choose **More info → Run anyway** if you trust the build (or build it yourself with `npm run dist`).

> [!TIP]
> **Install once, then updates are automatic.** With the installed build, Miyo checks GitHub Releases in the background, downloads newer versions silently and installs them when you restart or quit — no installer wizard again. You can check or restart manually under **Settings → About → Updates**, or from the tray menu. The unpacked `win-unpacked` folder is for development; use the installer for seamless updates.

### If your shortcut is already taken

You can change the capture shortcut at any time in **Settings → Capture & OCR → Change shortcut**. Click it, press the new combination (Ctrl/Alt/Shift/Win + a letter or number, or a function key), and it applies immediately; **Reset to Alt+J** restores the default. **Esc** cancels recording.

If the shortcut you chose is already held by another app, Miyo falls back to `Alt+J`, then `Ctrl+Alt+J`, then `Ctrl+Shift+J`, and tells you on the welcome screen, in Settings, and on the Capture button. Pick another shortcut in Settings to fix it; no restart is needed. The tray menu's **Read Japanese text** item always works.

## Requirements

- **Windows 10 or Windows 11 (x64)**. Windows OCR is a Windows feature; Miyo does not currently run on macOS or Linux.
- **Japanese OCR language data** — Settings → Time &amp; language → Language &amp; region → Add a language → **日本語 (Japanese)** → Optional features → **Optical character recognition**. Miyo checks for it and links you to the right settings page if it is missing.
- **Internet access** for Jisho lookups (hover cards), your chosen AI provider (Sensei, if configured), GitHub Releases (update checks), and the one-time voice-model download from Hugging Face (if you use audio).
- **Optional local voice** — the recommended Supertonic 3 Compact model is about 139 MB and needs roughly 200 MB of free disk. It runs offline once installed. Local synthesis uses extra memory while a voice is loaded; first playback after the app starts or the engine has idled can take a moment. No Windows speech voices or AI key are used.
- For games: use **borderless windowed** mode. Exclusive fullscreen games can prevent the overlay from appearing; some anti-cheat systems may also block overlays. Miyo does not inject into or modify games.

## Using Miyo

1. **Press your capture shortcut** (`Alt+J` by default) or click **Capture**. The reader hides and a dimmed overlay appears on every display.
2. **Drag** over the Japanese text. Press `Esc` (or right-click / press the shortcut again) to cancel.
3. Miyo captures the rectangle, reads it locally and opens the reader. The original capture stays available under **Edit text** so you can fix any OCR slips and re-read the passage.
4. **Hover a word** for its card after a short, configurable delay (400 ms by default; choose **Fast 150 ms**, **Balanced 400 ms** or **Relaxed 700 ms** in **Settings → Reading**); **click a word** to open its card instantly and pin it. Pinning a word only opens the card — Sensei’s panel on the right stays exactly as it was. If a hover card is taller than the window, scroll inside it to read the rest — it stays open even when you reach the end. Short hover cards have nothing to scroll, so wheel-scrolling over one moves the list behind it. Move the pointer into a pinned card to scroll its content or click its buttons. Scrolling never opens a new card.
5. **Click a sentence** — its row in Sensei, a highlight, or the sentence text around its words — to see Sensei’s line-by-line breakdown. **Full passage** returns to the overview.
6. **Hear it** — click the speaker icon in a word card’s header, or **Hear** beside the sentence count in a breakdown. If no voice is installed yet, Miyo opens **Settings → Voice** with a short explanation; install the recommended model once and playback works offline afterwards. While a clip is being generated the button shows a spinner; while it plays it becomes a stop button. Repeated words and sentences are served from a small in-memory cache.
7. **Study it** — open **How to recall** inside a word card to pin the card and expand the study panel. With an AI key you get an original memory hook; without one you still get the offline kanji parts and a shortcut to add a key. Click a kanji character (in the card header, the study rows, or a part chip) to open the kanji sheet: play, pause, step or replay the stroke order; read on/kun readings, JLPT, grade and radical; click component chips to jump to their own sheets; and check common example words. The card and modal credit their data sources.
8. **Save word** collects a word in the library. Copy puts the dictionary form on your clipboard; **Jisho** opens the search page in your browser.
9. **Edit text** lets you correct OCR results or paste a passage from elsewhere. The editor shows the original capture side by side.

### Capture tips

- Miyo upscales the capture toward the OCR engine’s 2600 px limit, so **tight selections** around small game or browser text produce the sharpest reads. Selecting half a screen of 12 px text leaves less upscale budget per glyph.
- **Vertical Japanese (tategaki)** is supported: columns are read top-to-bottom and reordered right-to-left. For manga, select **one speech bubble at a time** — whole pages mix panels, artwork and sound effects, which confuse OCR.
- Crisp, high-contrast text on a clean background is ideal. Busy backgrounds and very stylised lettering may need a tighter selection or editing.
- If a character is still misread, use **Edit text** — the editor shows the original pixels so fixing one kana is quick.

## Setting up Sensei (optional AI provider)

Without an AI provider key you still get tokenization, hover cards with Jisho definitions, built-in particle/ending notes, editing and the library. Adding a key turns on passage-level and sentence-level explanations.

![Sensei provider settings in Miyo](docs/screenshots/settings-sensei.png)

1. Open **Settings → Sensei**.
2. Choose a **Provider** and a **Model**. Built-in providers are **DeepSeek**, **OpenAI**, **OpenRouter**, **Google Gemini**, **Groq**, **Mistral** and **xAI**. Model lists are suggestions: pick **Other model ID…** for any other model your provider offers, or **Custom (OpenAI-compatible)** to point Miyo at any OpenAI-compatible endpoint (including proxies and local servers).
3. Paste your API key and choose **Save changes**; **Test connection** saves the provider/model/key and performs a small live request. **Get a key** opens the selected provider’s console.
4. Alternative: set `MIYO_API_KEY` before launching Miyo. Provider-specific variables such as `OPENAI_API_KEY`, `DEEPSEEK_API_KEY`, `OPENROUTER_API_KEY`, `GEMINI_API_KEY`, `GROQ_API_KEY`, `MISTRAL_API_KEY` and `XAI_API_KEY` are also read. A key entered in Settings is stored encrypted per provider and takes precedence.

Miyo calls `{base-url}/chat/completions` using the OpenAI Chat Completions format and a Bearer key. The selected model must support JSON object output (`response_format: { type: "json_object" }`). One encrypted key is kept per provider, so switching providers never overwrites the others. Providers change model names and JSON support over time; if a listed model is retired or rejected, choose **Other model ID…** or **Custom** and enter a current model.

What Sensei does:

- **Passage overview** — reads the whole selection (up to 80 numbered sentences) and returns a natural translation, level estimate, tone, summary, per-sentence translations and 0–5 high-value highlights.
- **Sentence breakdown** — on click, receives the target sentence, its surrounding context and the analyzer’s tokens, and returns a translation, literal note, tone, grammar/nuance notes and a gloss/note for every token. It may also correct lemmata, readings or parts of speech for slang, names and mis-segmented phrases (for example 推し read as a verb form of 推す).
- **No silent failures** — API errors appear inline with **Try again** and (for auth problems) **Check Settings**. A bad key never breaks local reading or the dictionary.

Privacy and cost: the passage text is sent to your selected AI provider only when Sensei runs. Screenshots and OCR text stay local. AI provider usage is billed to your own account. Provider names and model lists are guidance, not endorsements; each provider’s terms and privacy policy apply.

## Study &amp; sound

### How to recall

Every word card has a **How to recall** panel at the top; opening it pins the card so you can read and scroll comfortably. It combines two independent layers:

- **Offline kanji parts** — from the bundled KANJIDIC2/KRADFILE/KanjiVG data. Each kanji shows its meanings, common parts with plain-English glosses, and a **Stroke order** link. This works with no AI key and no connection. Clicking a component opens its own kanji sheet; if a rare component shape has no data it stays a static chip rather than a dead-end link.
- **A memory hook (optional AI)** — when Sensei is configured, Miyo sends the word, reading, meanings, sentence context and the *local* kanji parts to your AI provider and asks for a short, original mnemonic: a word hook, an optional sound/context hook, a one-line anchor, and a hook for each kanji using only the supplied parts and meanings. **Regenerate** asks for a fresh angle; results are cached locally so the same card opens instantly. Errors show **Try again** and **Check Settings** inline, and the offline kanji row remains available even when the AI request fails.

Memory hooks are creative aids, **not etymology**. The prompt forbids inventing extra components or presenting associations as historical facts, and the UI labels them as creative. Miyo does not include WaniKani, Koohii or other proprietary mnemonic content; there is no SRS queue or WaniKani sync.

### Kanji sheet

Click any kanji character in a word card, in a recall row, or in a component chip to open the kanji sheet:

- **Stroke order** — KanjiVG stroke centre-lines rendered in Miyo's own player: play/pause, previous/next stroke, replay, and a live stroke counter. The motion respects `prefers-reduced-motion` (it still lets you step manually). Stroke counts follow KanjiVG when paths exist.
- **Readings & meanings** — on'yomi, kun'yomi, English meanings, grade, radical, and an approximate JLPT label. KANJIDIC2 still stores the legacy four-level JLPT scale; Miyo maps it to N1/N2/N4/N5 and labels the mapping as approximate rather than official.
- **Parts** — component chips with glosses, sourced from KanjiVG/KRADFILE; they are explicitly a memory aid, not an etymology claim. Navigate into a part's sheet and back with the arrow.
- **Common words** — up to three JMdict examples, with a **Common** badge where the source marks a priority word.
- **Coverage** — 13,122 kanji entries, 6,431 with stroke animation (79,194 paths), and 5,228 with example words; 6,691 less-common kanji have metadata but no stroke paths, and the sheet says so instead of showing an empty player. A few rare component glyphs are absent from Noto JP; Miyo falls back to Windows' CJK fonts for those chips.

The kanji dataset is built reproducibly by `scripts/build-kanji-data.mjs` from KANJIDIC2, KRADFILE, KanjiVG and JMdict; details, schema and coverage are in [resources/kanji/README.md](resources/kanji/README.md) and [docs/STUDY-AND-VOICE.md](docs/STUDY-AND-VOICE.md).

### Local voice

Voice is optional and modelled as a small, honest model browser rather than a hidden system voice:

1. Open **Settings → Voice**. Before anything is downloaded, the panel explains what the model is, how big it is, who made it and which licence applies.
2. Click **Install**. A consent step shows the download size, where files are stored, the model credit and the licence link; installing is an explicit acceptance of the licence. The download comes from Hugging Face, is pinned to a specific revision, and every file is verified by size and SHA-256. Progress, bytes, retry-with-backoff, cancel and disk-space checks are built in; a cancelled install leaves no partial files and is not shown as an error.
3. Once installed, choose one of the 10 voice styles (F1–F5, M1–M5), set speed from 0.70× to 1.50×, and **Test voice**. The model is active immediately and the setting persists.
4. Play words from the speaker in a word card and sentences from **Hear** in a breakdown. Playback is local and cached; Supertonic's fixed leading/trailing silence is trimmed, and a stable seed makes repeats identical. Click the stop button to stop playback. Removing a model is a two-step confirmation; deleting the active model clears the selection and the next speaker click guides you back to **Settings → Voice**.
5. If a voice is not installed, a speaker click explains that and opens **Settings → Voice** directly — there is no silent failure or system-voice fallback.

**What runs under the hood:** [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) 2.0.4 (Apache-2.0) with ONNX Runtime (MIT). The current catalog contains **Supertonic 3 — Compact** by Suptone (~139 MB, 10 voices, 44.1 kHz, OpenRAIL-M; int8 export by the sherpa-onnx project from the official `Supertone/supertonic-3` weights). No model weights are bundled in the installer. Models are stored under `%APPDATA%\Miyo\tts\models\<model-id>\` with their licence text and a manifest; the app can switch, remove and reinstall them independently of updates.

The browser is deliberately curated: a model only appears if it is lightweight enough, loads in this engine, is verified for Japanese, and has terms that allow download and use. At 1.2.0 that means one recommended model with ten voices. VITS zh/ja conversions were rejected (unclear voice/weight rights), and Japanese Kokoro is not yet available in sherpa-onnx 2.0.4; the catalog architecture is ready for more models when they qualify. See [docs/STUDY-AND-VOICE.md](docs/STUDY-AND-VOICE.md) for the evaluation notes and licences.

## OCR accuracy

Miyo uses the OCR engine built into Windows. The capture pipeline adds a few things that matter a lot for Japanese:

- The crop is always resized toward a **2600 px long edge** — small fonts are upscaled (up to 6×), oversized captures are downscaled. This makes a large difference for small UI and game text.
- Images stay in **RGB** and get a light 5-point unsharp mask. Converting to plain grayscale or leaving small text untouched made Windows OCR more likely to drop dakuten (ジ → シ, ブ → フ). In testing, the current pipeline read 11–18 px Japanese text — including マジ, 待ち合わせ and 準備 — correctly.
- OCR lines are rebuilt from word geometry. Windows OCR splits Japanese into single-character “words” with artificial spaces and often ASCII `?`/`!`; Miyo removes those spaces, restores full-width punctuation next to Japanese, joins soft-wrapped lines and keeps paragraph gaps.
- **Vertical text** is detected from tall, narrow OCR lines. Miyo rebuilds each column top-to-bottom, merges overlapping fragments of the same column, concatenates wrapped columns within a bubble, and orders blocks right-to-left. This works on clean tategaki and on individual manga speech bubbles; selecting a whole manga page can still mix panels and artwork.
- **Real game text** was part of tuning. Ten Japanese dialogue screenshots from Genshin Impact (small 436×220 captures with white text over a dark gradient) were checked; all ten dialogue lines came back with the right words. The main errors were shortened ellipses/long dashes (`…` → `・・`, `——` → `ー`) and a noisy background prefix on one untight selection.
- OCR is still OCR. Similar-looking kana, small print, stylised manga lettering, art-heavy backgrounds and very old scans can be misread. For manga, select one speech bubble at a time and use **Edit text** — it always shows the original capture for comparison.

The test images, exact outputs and alternatives evaluated (Tesseract.js `jpn_vert` and Manga OCR 2025 ONNX) are written up in [docs/OCR-EVALUATION.md](docs/OCR-EVALUATION.md). Game screenshots stay out of the repository; the CC BY-SA manga test page is included unmodified in [docs/evaluation/](docs/evaluation/) and a self-contained synthetic tategaki test runs in `scripts/e2e-vertical.mjs`.

## Privacy

| Data | Where it goes |
| --- | --- |
| Screenshot crop | Kept in memory and a temporary file only for the duration of OCR; deleted immediately afterwards. The small preview is passed to the reader window. |
| Capture text and tokenization | Local only (Windows OCR + Kuromoji dictionary). |
| AI provider API key | Stored encrypted for your Windows account via Electron `safeStorage` (DPAPI), one key per provider. An environment variable can be used instead. |
| Passage text | Sent to your selected AI provider only when you have a key and Sensei analyses/refreshes it. |
| How to recall | Kanji readings, meanings, parts and stroke order are local. With a key, the word, reading, meanings, sentence context/translation and those local kanji parts are sent to your AI provider to generate the hook; the result is cached in memory for the session. |
| Hovered words | Looked up on `jisho.org` (the query word only). Results are cached locally in `jisho-cache.json`. |
| Kanji sheet | Local only; reads bundled `resources/kanji` data. No network request. |
| Local voice | Model files are downloaded from Hugging Face only when you install or update a voice; the licence and manifest are saved with them under `%APPDATA%\Miyo\tts\models\`. Synthesis runs locally: the text you play is never sent to a speech service. |
| Library, prefs, last reading | `localStorage` inside Miyo's Electron profile on this PC. Last-reading storage omits the screenshot. |
| Updates | Installed builds check the public GitHub Releases feed for a newer version and download the update package from GitHub. No account or personal data is sent. |
| Config | `%APPDATA%\Miyo\config.json` (contains provider, base URL/model, voice model/speaker/speed and encrypted keys, not plaintext keys). |

There is no analytics, telemetry or account system. The only network requests are Jisho lookups, your selected AI provider when Sensei runs, Hugging Face when you install a voice model, and GitHub Releases update checks.

## Under the hood

| Layer | Choice |
| --- | --- |
| Shell | Electron 45, frameless/transparent windows, tray, remappable global capture shortcut |
| UI | React 19, TypeScript, hand-written CSS design system, Lucide icons, bundled Noto Serif/Sans JP, Inter and Fraunces |
| Build | Vite 8 for the two renderer entries (reader + overlay), esbuild for main/preload, electron-builder for the NSIS installer |
| OCR | Windows.Media.Ocr via a PowerShell WinRT helper; Node pre-processing to 2600 px + RGB unsharp; geometry cleanup with vertical-column detection and right-to-left reordering |
| Japanese analysis | Kuromoji (IPADIC) — local, offline; sentence splitting keeps quoted speech together |
| Dictionary | Jisho.org public word API (prefetch queue, in-flight de-duplication, persistent cache) |
| Context AI | OpenAI-compatible Chat Completions (DeepSeek, OpenAI, OpenRouter, Google Gemini, Groq, Mistral, xAI, or custom endpoint), JSON object mode, provider/model picker, per-provider encrypted keys, optional environment keys |
| Kanji data | Offline KANJIDIC2 + KRADFILE + KanjiVG stroke paths + JMdict examples, built reproducibly by `scripts/build-kanji-data.mjs` (~10.65 MiB JSON in `resources/kanji/`, bundled as extra resources, CC BY-SA 3.0/4.0) |
| Study | **How to recall** combines local kanji parts with an optional AI mnemonic prompt; JSON-mode recall responses are normalized and cached per word; the kanji sheet renders KanjiVG paths as animated centre-line strokes |
| Local voice | `sherpa-onnx-node` 2.0.4 + ONNX Runtime; download-on-demand Supertonic 3 int8 from Hugging Face (pinned revision, per-file SHA-256, consent, cancel/retry), stored under `%APPDATA%\Miyo\tts\models`; async on-device synthesis in the main process, silence trimming, stable seeds and in-memory playback cache; native runtime unpacked from asar |
| Updates | `electron-updater` + GitHub Releases: background check, silent download, install on restart/quit |
| Persistence | JSON config (provider/model, shortcut, voice model/speaker/speed, per-provider DPAPI keys), local Jisho cache, installed voice models, `localStorage` for library/prefs/last session |

### How a capture flows

```text
Capture shortcut (Alt+J by default)
  └─ overlay BrowserWindow on each display (transparent, click-through hole)
       └─ drag rectangle → crop screen via desktopCapturer
            └─ scale toward a 2600 px long edge, keep RGB + apply a light unsharp mask
                 └─ PowerShell: Windows.Media.Ocr → lines + word boxes
                      └─ clean text (geometry, spaces, punctuation, paragraphs, vertical columns)
                           └─ Kuromoji tokenize + sentence/paragraph structure
                                ├─ renderer shows tokens immediately
                                ├─ prefetch Jisho terms in background
                                └─ Sensei overview request (if an AI provider is configured)
                                     └─ click sentence → sentence breakdown request
                                          ├─ How to recall → local kanji parts + optional recall request
                                          ├─ kanji click → offline kanji sheet + stroke player
                                          └─ Hear / speaker → local TTS model (installed separately)
```

While hovering, the card synthesizes: built-in particle/ending grammar + Jisho dictionary + Sensei overview highlights, upgrading automatically to token-level notes and lemma corrections once the sentence breakdown arrives. **How to recall** waits for that context to settle before asking Sensei, so a quick click still sends meanings and the corrected reading; the offline kanji row is available immediately and whether or not the request succeeds. Audio is synthesized only from already-installed model files — starting playback never downloads anything.

### Project layout

```text
electron/               main process, preload scripts and services
  main.ts               windows, overlay, tray, shortcuts, capture pipeline, IPC
  ocr.ts                PowerShell OCR bridge + geometry-aware text cleanup
  tokenizer.ts          Kuromoji setup, sentence splitting, token metadata
  jisho.ts              Jisho API client, cache and prefetch queue
  ai.ts                 OpenAI-compatible client, JSON-mode prompts, normalization and errors
  kanji.ts              lazy reader for the bundled offline kanji dataset
  tts.ts                voice-model install/verify/remove, playback synthesis, cache and engine lifecycle
  tts-catalog.ts        curated Hugging Face voice models, pinned revisions and file hashes
  updater.ts            electron-updater wiring for GitHub Releases (background updates)
  config.ts             settings, provider/model/voice validation, per-provider DPAPI keys
resources/ocr.ps1       Windows OCR helper (WinRT + PowerShell)
resources/kanji/        generated offline kanji data, schema README and license texts (KANJIDIC2/KRADFILE/KanjiVG/JMdict)
shared/types.ts         contracts shared by main, preload and renderer
shared/ai-providers.ts  provider catalogue, model lists, endpoints and env-key mapping
shared/kanji-text.ts    kanji code-point detection shared by the main process and UI
src/renderer/
  shared/               shared brand mark (CloverMark) used by the reader and overlay
  overlay/              the capture selection overlay
  reader/               reader app: welcome, reading pane, Sensei, hover cards, library, settings
  reader/study.css      recall panel, kanji sheet and stroke-player styles
  reader/voice.css      local voice settings and model-browser styles
  reader/themes.css     Washi, Indigo and Sumi palettes plus the Sumi surface overrides
  fonts/                bundled Japanese variable fonts (WOFF2)
scripts/                build/dev helpers, mock AI server, kanji data builder, Playwright E2E tests
  build-kanji-data.mjs  reproducible KANJIDIC2/KRADFILE/KanjiVG/JMdict dataset builder (Node only)
docs/screenshots/       README screenshots
docs/evaluation/        CC BY-SA Wikipe-tan manga page used by the real-manga OCR test
docs/OCR-EVALUATION.md  real game and vertical manga OCR checks, sources and alternatives
docs/STUDY-AND-VOICE.md study/voice architecture, data coverage, model evaluation and licenses
build/                  app icon sources
licenses/               third-party license texts (including KanjiVG, EDRDG, sherpa-onnx, ONNX Runtime and Supertonic)
```

## Development

Prerequisites: Windows 10/11 with the Japanese OCR feature, Node.js 22.12+ (24 recommended) and npm.

```powershell
npm install
npm run dev        # Vite dev server + Electron; renderer hot-reloads, restart for electron/ changes
npm run typecheck  # tsc --noEmit
npm run build      # bundles main/preload + both renderer entries
npm start          # run the built app
npm run pack       # unpacked app in release/win-unpacked (native TTS runtime unpacked from asar)
npm run dist       # NSIS installer in release/
npm run kanji:build # rebuild resources/kanji from cached/downloaded open data (run before packaging if data changes)
```

`npm start` and `npm run dev` remove `ELECTRON_RUN_AS_NODE` before spawning Electron, so they also work from terminals that set it (some Electron-based editors do). The voice engine ships as the prebuilt `sherpa-onnx-node@2.0.4` N-API addon plus `sherpa-onnx-win-x64`; there is no `node-gyp`/`electron-rebuild` step. Install with npm's normal optional dependencies enabled (do not use `--omit=optional`).

### Automated checks

The repo includes Playwright-driven Electron tests and a deterministic mock AI server. They launch real windows on the desktop and use throwaway Electron profiles under `.scratch/`.

```powershell
# terminal 1 — fake OpenAI-compatible provider on http://127.0.0.1:8787
node scripts/mock-ai.mjs

# terminal 2 — pick any of these
node scripts/e2e-tokenizer.mjs     # sentence splitting / token metadata edge cases
node scripts/e2e-ai.mjs            # overview, sentence detail, 推し correction, library, edit
node scripts/e2e-ai2.mjs           # provider/model picker, custom endpoint, per-provider keys, auth + recovery
node scripts/e2e-resume.mjs        # last-session persistence across restarts
node scripts/e2e-manual-library.mjs # paste, two paragraphs, library search/remove, validation, small window
node scripts/e2e-hotkey.mjs        # real OS-level Alt+J + tray hide/show
node scripts/e2e-hotkey-remap.mjs  # record Ctrl+Alt+K, suspend during recording, OS trigger, restart persistence, reset
node scripts/e2e-smoke.mjs         # offline welcome → sample → hover → pin → settings
node scripts/e2e-ocr.mjs           # synthetic screen window → overlay drag → OCR → edit → cancel → empty error
node scripts/e2e-smallfont.mjs     # 11–18 px Japanese text through the OCR pipeline
node scripts/e2e-hover.mjs         # hover delay, tall-card internal scroll, short-card wheel forwarding, instant click
node scripts/e2e-study.mjs         # How to recall, kanji sheet, stroke player, component navigation, pinning
node scripts/e2e-recall-states.mjs # no-key CTA, bad-key recovery, kana-only words, header-kanji pinning
node scripts/e2e-themes.mjs        # theme picker, contrast, persistence, legacy prefs, minimize/restore
node scripts/e2e-vertical.mjs      # synthetic tategaki: right-to-left columns, wrapped bubbles, merged fragments
node scripts/e2e-manga.mjs         # real vertical manga speech bubble (CC BY-SA fixture in docs/evaluation)
TARGET_SCALE=2 node scripts/e2e-multi.mjs  # capture on a 200% DPI secondary monitor

# local voice: real Hugging Face download (~139 MB), synthesis, playback, remove and no-voice flow.
# Needs the mock AI server and an internet connection; uses a throwaway profile.
npm run e2e:voice                  # install/consent/cancel → verify → speaker/speed/test → word + sentence audio → remove → recovery

# after `npm run dist`, test the updater against a fake local feed (packaged app):
node scripts/e2e-updater.mjs       # checks → downloads a fake 9.9.9 release → "Restart & install" state
```

The UI tests use `playwright-core` against the local Electron binary; no browser download is needed. The AI tests never call a real provider. Add any provider key in Settings for live use. Auto-update checks/downloads are exercised against a local feed in a packaged build (`scripts/e2e-updater.mjs`); silent install uses electron-updater’s standard NSIS flow.

To refresh the README assets, start the mock server and run `node scripts/capture-docs.mjs` (Sensei, recall, kanji, voice, reader, settings and library screenshots; it installs the voice model once into the throwaway profile), and `node scripts/capture-overlay-doc.mjs` (the visual-novel overlay demo).

The GitHub Actions workflow runs `npm ci`, typecheck and the production build on `windows-latest`. It does not run the UI E2E suite or download voice models.

## Known limitations & notes

- **Windows only.** OCR uses `Windows.Media.Ocr`; the main process is written for Windows paths and PowerShell.
- **Unsigned installer.** SmartScreen may warn until the project is code-signed. Auto-updates download the same unsigned GitHub release; code-signing is recommended before treating updates as tamper-proof.
- **Manga and vertical text are best-effort.** Vertical columns are detected and read right-to-left, and individual speech bubbles work reasonably in our tests, but stylised lettering, small kana, furigana, sound effects and full-page layouts can still be misread. Select one bubble at a time and use **Edit text** when needed.
- **Some OCR punctuation is approximate.** Ellipses and long dashes may come back shorter (`…` → `・・`, `——` → `ー`), and a selection that includes artwork can pick up stray characters.
- **Stylised or busy backgrounds** can still fool OCR; edit and re-read.
- **Exclusive fullscreen games** may hide the overlay; use borderless windowed.
- **Shortcut conflict** with another app triggers the `Alt+J` → `Ctrl+Alt+J` → `Ctrl+Shift+J` fallback (shown prominently). Remap the shortcut in **Settings → Capture & OCR**, or free the conflicting combination and choose it again; no restart is needed. Very small key sets (single keys or modified punctuation) are rejected to avoid accidental triggers.
- **Remapping records one key combination.** Function keys can be used alone; other shortcuts need at least one of Ctrl, Alt, Shift or Win. `Alt+F4` is reserved by Windows and cannot be recorded.
- **Jisho API** is a public, unofficial endpoint. The client uses a descriptive User-Agent, concurrency limits and caching, but the endpoint could rate-limit or change.
- **AI providers** may make mistakes, especially with obscure slang or smaller models; treat Sensei’s answers as a study aid and trust your own reading for anything important. Model availability, pricing, rate limits and JSON-mode support are the provider’s responsibility. A curated model list may age; use **Other model ID…** or **Custom** for current models. Automated checks cover the protocol via a local mock; live provider endpoints are not tested here.
- **Memory hooks are creative.** "How to recall" is a mnemonic device, not an etymological dictionary. Sensei is instructed to use only the supplied components and meanings and not to invent history, but a hook can still be odd, subjective or unhelpful; **Regenerate** or ignore it. Kanji parts come from KanjiVG/KRADFILE and are shown as memory aids. There is no spaced-repetition queue, WaniKani sync or Anki export in 1.2.0.
- **Kanji coverage is broad, not universal.** The bundled dataset has 13,122 entries (KANJIDIC2 ∪ KanjiVG), 6,431 with stroke animation and 5,228 with example words; rarer characters may show readings only or a "no details" state. JLPT labels are approximate mappings from KANJIDIC2’s legacy 4-level scale, not official assignments. A few rare component glyphs are missing from Noto CJK and rely on Windows’ CJK fallback fonts; those parts remain static chips when no kanji data exists.
- **One voice model today.** The voice browser lists Supertonic 3 — Compact (10 voices) because it is the only lightweight Japanese model in this engine that is both turnkey and clearly licensed for download; VITS game-voice conversions and unavailable Kokoro Japanese builds are intentionally not listed. More models can be added to the catalog when they qualify. Naturalness varies by voice and text, and names, numbers, emoji or unusual readings may be spoken imperfectly; the UI and docs do not claim a listening-tested quality score. Voice playback covers words and the selected sentence (up to ~600 characters), not whole passages, and long sentences can take a moment to synthesize.
- **Voice downloads are network-bound.** Installing a model streams ~139 MB from Hugging Face and verifies each file; a blocked or unstable connection can make installation fail (retries and a clear error are shown). The model is downloaded, not bundled; models survive app updates. A loaded voice uses a few hundred MB of RAM, so close Miyo or remove the model if you need the memory. Supertonic’s weights are OpenRAIL-M: review its use restrictions before installing (Miyo shows the licence and requires an explicit install step).
- **Portable vs installed updates.** Background install-on-restart is designed for the NSIS-installed build. If you run `release\win-unpacked\Miyo.exe` directly, install once with the setup to get seamless updates; update checks in the portable copy may prompt/install into the normal per-user app location.
- **Mixing DPI displays** is handled for window placement and capture coordinates, but if a window is dragged across monitors and looks unusually sized, restart Miyo to reset its geometry. (The app re-applies bounds after cross-monitor placement to avoid a known Electron/Windows scaling quirk.)
- **No mobile version.**

## Credits

- Fonts: Noto Sans JP &amp; Noto Serif JP (Google / Noto CJK), Inter, Fraunces, under the SIL Open Font License.
- Japanese tokenization: [Kuromoji](https://github.com/atilika/kuromoji) + IPADIC.
- Dictionary data and lookups: [Jisho.org](https://jisho.org) and JMdict (EDRDG, CC BY-SA 4.0).
- Offline kanji data: [KanjiVG](https://kanjivg.tagaini.net/) (CC BY-SA 3.0), [KANJIDIC2](https://www.edrdg.org/wiki/index.php/KANJIDIC_Project), [KRADFILE](https://www.edrdg.org/krad/kradinf.html) and JMdict examples (EDRDG, CC BY-SA 4.0). Licences and the generated dataset’s README are in [resources/kanji/](resources/kanji/).
- Local Japanese voice: **Supertonic 3** © 2026 Suptone Inc., weights under BigScience OpenRAIL-M; int8 export by the sherpa-onnx project; [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) (Apache-2.0) and ONNX Runtime (MIT). No model weights are bundled; models are downloaded from Hugging Face at the user’s request.
- Icons: [Lucide](https://lucide.dev).
- Optional AI explanations and memory hooks: your chosen provider and model (DeepSeek, OpenAI, OpenRouter, Google Gemini, Groq, Mistral, xAI, or a custom OpenAI-compatible endpoint), using your own key.
- Updates: [electron-updater](https://github.com/electron-userland/electron-builder/tree/master/packages/electron-updater) (MIT) against GitHub Releases.
- OCR evaluation references: [Game8’s Genshin Impact guide](https://game8.jp/genshin/668555) (game screenshots, not redistributed); [Wikipe-tan manga page 2](https://commons.wikimedia.org/wiki/File:Wikipe-tan_manga_page2.jpg) by Kasuga, CC BY-SA 3.0 (included unmodified in [docs/evaluation/](docs/evaluation/)). Details in [docs/OCR-EVALUATION.md](docs/OCR-EVALUATION.md).
- **Name &amp; icon:** **Miyo** comes from **見読** — 見る (to see) + 読む (to read), read *miyo*. The name, clover-halo emblem and forest-green/cream palette are an original homage to **Miyo** from *Blue Archive*; all Miyo artwork (icon, clover mark, application UI) is original. The standalone clover mark is used for the window/taskbar and tray; the full 見読 icon is used on the installer and app shortcuts. *Blue Archive* and its characters are © NEXON Games / Yostar; Miyo is not affiliated with or endorsed by them and ships no official game art.

See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) and [licenses/](licenses/) for the full attributions and license texts.

## License

[MIT](LICENSE) © 2026 reofficial.

The bundled offline kanji dataset in [`resources/kanji/`](resources/kanji/) is **not** MIT: it is a derivative of CC BY-SA material (KanjiVG, KANJIDIC2, KRADFILE, JMdict) and is distributed under **CC BY-SA 4.0**. Voice models are not included in the repository or installer; each model is downloaded under its own licence (Supertonic 3 weights: BigScience OpenRAIL-M). See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for details.
