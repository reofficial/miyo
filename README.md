<div align="center">
  <img src="build/icon.png" alt="Miyo app icon" width="112" />
  <h1>Miyo</h1>
  <p><strong>見読 — Japanese reader</strong></p>
  <p>See Japanese? Read Japanese. Press <kbd>Alt</kbd>+<kbd>J</kbd>, drag over any Japanese on your screen, and read.</p>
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

Miyo is a small Windows app for reading Japanese on your screen — a game line, manga bubble, menu, webpage or PDF. Press `Alt+J`, drag over the text, and it opens in a reader beside what you were doing. Hover words for readings and meanings, click a sentence for a plain-English explanation, study kanji, hear it read aloud, or save words for later.

OCR, kanji data and the local voice run on your PC. Word meanings come from [Jisho](https://jisho.org) (lookups need a connection); kanji readings and stroke order are bundled offline; voice models download once from Hugging Face. For sentence-level explanations and AI study sheets, connect your own key to **Sensei**, Miyo's optional AI reading guide — only the text or word you ask it about is sent.

## Highlights

- **Read anything on screen** — Press `Alt+J` over Japanese in a game, manga, browser or PDF, drag a box, and read. Works on every monitor; remap the shortcut if needed. A bundled local OCR model handles small game UI, stylised text and vertical manga; **Edit text** fixes any slips.
- **Understand it** — Hover a word for its dictionary form, reading, POS, JLPT and meanings, plus particle/ending notes. Click a sentence for a plain-English breakdown, tone and grammar with **Sensei** (optional AI, your own key).
- **Study it** — **How to recall** is a standalone study sheet: usage, several mnemonics, examples, per-kanji hooks, related words and your own notes, built from the word — never the sentence. Open any kanji for an offline **kanji sheet** with stroke order, clickable parts, and its own **How to recall** panel with reading tips, mnemonics for that kanji and separate notes.
- **Hear it** — A local Japanese voice reads a word from its card, the **whole passage** from one small speaker at the end of the left text, or the sentence you opened on the right (**Hear sentence**). Install the ~139 MB voice model once in **Settings → Voice**.
- **Keep it & make it yours** — Save words for **Library → Details/Study**; choose Clover, Washi, Indigo or Sumi; adjust reading text, hover delay and **word-card size**; drag any card’s corner to resize it and its text; and use smooth scrolling with Backspace / Alt+← / Alt+→ navigation through menus and kanji parts.
- **Private by default** — OCR, kanji and voice run locally; screenshots are deleted and there is no telemetry or account. Only what you ask Sensei about leaves your PC; free and open source under MIT.
- **Stays current** — Installed copies update themselves from GitHub Releases in the background.

## Screenshots

<table>
<tr>
<td width="50%"><img src="docs/screenshots/overview.png" alt="Passage overview in the Miyo reader" /></td>
<td width="50%"><img src="docs/screenshots/sentence-breakdown.png" alt="Sentence breakdown with a pinned word card" /></td>
</tr>
<tr>
<td align="center"><em>Sensei reads the whole passage: translation, level, tone, gist and per-sentence translations.</em></td>
<td align="center"><em>A word card pinned while Sensei breaks down the sentence. Word audio is in the card header; whole-passage audio is the small speaker at the end of the left text; the clicked sentence has <strong>Hear sentence</strong> on the right.</em></td>
</tr>
<tr>
<td width="50%"><img src="docs/screenshots/recall.png" alt="How to recall study panel with usage, multiple mnemonics and kanji parts" /></td>
<td width="50%"><img src="docs/screenshots/kanji.png" alt="Kanji sheet with animated stroke order, readings, parts and example words" /></td>
</tr>
<tr>
<td align="center"><em><strong>How to recall</strong>: standalone usage, several mnemonic angles, examples and per-kanji hooks, plus your own notes — built from the word, not the passage.</em></td>
<td align="center"><em>Kanji sheet: KanjiVG stroke order, readings, clickable parts, common example words and its own How to recall panel. Data credits are below.</em></td>
</tr>
<tr>
<td width="50%"><img src="docs/screenshots/card-size.png" alt="Resized word card with larger study text" /></td>
<td width="50%"><img src="docs/screenshots/library.png" alt="Library Details view with source sentence and note" /></td>
</tr>
<tr>
<td align="center"><em>Word cards resize with their text: drag the corner grip, pick a size under <strong>Settings → Reading</strong>, or double-click the grip to reset.</em></td>
<td align="center"><em>Library → <strong>Details</strong>: saved words keep their reading, source sentence and Sensei’s note alongside the Study view.</em></td>
</tr>
<tr>
<td width="50%"><img src="docs/screenshots/settings-voice.png" alt="Miyo settings — Voice, with local voice controls and a Hugging Face model" /></td>
<td width="50%"><img src="docs/screenshots/library-study.png" alt="Library Study view with usage, mnemonics, examples and kanji" /></td>
</tr>
<tr>
<td align="center"><em>Settings → Voice: install one lightweight model from Hugging Face, pick a voice, adjust speed and test it.</em></td>
<td align="center"><em>Library → <strong>Study</strong>: every saved word gets the standalone study sheet, even after the original passage is gone. <strong>Details</strong> keeps the source sentence and Sensei’s note.</em></td>
</tr>
<tr>
<td width="50%"><img src="docs/screenshots/settings-reading.png" alt="Miyo settings — Reading" /></td>
<td width="50%"><img src="docs/screenshots/settings-capture.png" alt="Miyo settings — Capture and OCR" /></td>
</tr>
<tr>
<td align="center"><em>Reading settings: theme, text size, word-card size, colour coding and hover delay.</em></td>
<td align="center"><em>Capture and OCR settings: bundled local PP-OCRv6 model with Windows OCR fallback.</em></td>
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
2. Run the installer. It installs per-user by default, so administrator rights are not required. The download is about **200 MiB**; the bundled local OCR model and ONNX Runtime account for most of the growth since 1.4.0.
3. Start **Miyo** from the Start menu or desktop shortcut.
4. OCR works out of the box: Miyo bundles its local PP-OCRv6 model. Windows OCR is an optional fallback; Miyo shows both under **Settings → Capture &amp; OCR**.
5. Press your capture shortcut (`Alt+J` by default) anywhere, or click **Capture** in the title bar.

> [!NOTE]
> The installer is not code-signed yet, so Windows SmartScreen may ask for confirmation the first time. Choose **More info → Run anyway** if you trust the build (or build it yourself with `npm run dist`).

> [!TIP]
> **Install once, then updates are automatic.** With the installed build, Miyo checks GitHub Releases in the background, downloads newer versions silently and installs them when you restart or quit — no installer wizard again. You can check or restart manually under **Settings → About → Updates**, or from the tray menu. The unpacked `win-unpacked` folder is for development; use the installer for seamless updates.

### If your shortcut is already taken

You can change the capture shortcut at any time in **Settings → Capture & OCR → Change shortcut**. Click it, press the new combination (Ctrl/Alt/Shift/Win + a letter or number, or a function key), and it applies immediately; **Reset to Alt+J** restores the default. **Esc** cancels recording.

If the shortcut you chose is already held by another app, Miyo falls back to `Alt+J`, then `Ctrl+Alt+J`, then `Ctrl+Shift+J`, and tells you on the welcome screen, in Settings, and on the Capture button. Pick another shortcut in Settings to fix it; no restart is needed. The tray menu's **Read Japanese text** item always works.

## Requirements

- **Windows 10 or Windows 11 (x64)**. Miyo does not currently run on macOS or Linux.
- **No OCR language pack is required.** A local PP-OCRv6 model and ONNX Runtime are bundled (about 31 MB of models). **Optional fallback:** add **日本語 (Japanese)** with its **Optical character recognition** feature under Settings → Time &amp; language → Language &amp; region → Add a language; Windows OCR is then used automatically if the local read fails.
- **Internet access** for Jisho lookups (hover cards), your chosen AI provider (Sensei, if configured), GitHub Releases (update checks), and the one-time voice-model download from Hugging Face (if you use audio).
- **Optional local voice** — the recommended Supertonic 3 Compact model is about 139 MB and needs roughly 200 MB of free disk. It runs offline once installed. Local synthesis uses extra memory while a voice is loaded; first playback after the app starts or the engine has idled can take a moment. No Windows speech voices or AI key are used.
- For games: use **borderless windowed** mode. Exclusive fullscreen games can prevent the overlay from appearing; some anti-cheat systems may also block overlays. Miyo does not inject into or modify games.

## Using Miyo

1. **Press your capture shortcut** (`Alt+J` by default) or click **Capture**. The reader hides and a dimmed overlay appears on every display.
2. **Drag** over the Japanese text. Press `Esc` (or right-click / press the shortcut again) to cancel.
3. Miyo captures the rectangle, reads it locally and opens the reader. The original capture stays available under **Edit text** so you can fix any OCR slips and re-read the passage.
4. **Hover a word** for its card after a short, configurable delay (400 ms by default; choose **Fast 150 ms**, **Balanced 400 ms** or **Relaxed 700 ms** in **Settings → Reading**); **click a word** to open its card instantly and pin it. Pinning a word only opens the card — Sensei’s panel on the right stays exactly as it was. **Resize a card** by dragging the small grip at its bottom-right corner; the text scales with the card and the size is remembered. Double-click the grip to reset. You can also pick **Compact / Comfortable / Large / XL** under **Settings → Reading → Word card size**. Wheel scrolling is eased: the reading pane, Sensei, tall hover cards and dialogs glide to a stop instead of jumping. If a hover card is taller than the window, scroll inside it to read the rest — it stays open even when you reach the end. Short hover cards have nothing to scroll, so wheel-scrolling over one moves the list behind it. Move the pointer into a pinned card to scroll its content or click its buttons. Scrolling never opens a new card, and stopping a glide never opens one by accident.
5. **Click a sentence** — its row in Sensei, a highlight, or the sentence text around its words — to see Sensei’s line-by-line breakdown. **Full passage** (or `Alt+←` / `Backspace`) returns to the overview; `Alt+→` reopens the sentence you left, and several sentences you opened form a small back/forward history. Clicking the left pane’s sentence text never plays audio; audio is opt-in.
6. **Hear it** — three deliberate controls, no speaker on every line:
   - **Word** — the speaker in a word card’s header.
   - **Whole passage** — the small speaker at the end of the left reading text (next to “That’s the whole selection”); it reads the entire captured text.
   - **One sentence** — open a sentence on the right and press **Hear sentence** beside the sentence count. Sentence playback appears only for the sentence you explicitly opened.
   If no voice is installed yet, a speaker click opens **Settings → Voice** with a short explanation; install the recommended model once and playback works offline afterwards. While a clip is generated the button shows a spinner; while it plays it becomes a stop button. Repeated words, sentences and passages are served from a small in-memory cache.
7. **Study it** — open **How to recall** inside a word card to pin the card and expand the standalone study sheet: usage, several mnemonics, examples, per-kanji hooks, related words and your own mnemonics. With an AI key the sheet is generated from the word, reading, meanings and kanji — **never** from the sentence or passage; without a key you still get the offline kanji parts, your own notes and a shortcut to add a key. Click a kanji character (in the card header, the study rows, or a part chip) to open the kanji sheet: play, pause, step or replay the stroke order; read on/kun readings, JLPT, grade and radical; click component chips to jump to their own sheets; and check common example words. The sheet has its own **How to recall** trigger too: opening it builds a standalone reading/usage tip and Parts story / Sound-alike / Meaning picture mnemonics for that kanji, plus notes saved separately from word notes — **never** from the passage. With recall open, `Backspace` / `Alt+←` closes it before stepping back through kanji history.
8. **Save word** collects a word in the library. Open **Library** to switch between **Details** (the source sentence, meanings and Sensei’s note) and **Study** (the standalone sheet, including your own mnemonics). Copy puts the dictionary form on your clipboard; **Jisho** opens the search page in your browser.
9. **Edit text** lets you correct OCR results or paste a passage from elsewhere. The editor shows the original capture side by side.

### Moving back and forward

Menus and drill-down views follow browser-style history:

- `Alt+←` or `Backspace` goes back one step; `Alt+→` goes forward again. The kanji sheet also has visible Back/Forward buttons with the same behavior.
- It works in the **kanji sheet** (each part you open is a step; Back at the first kanji closes the sheet), **Settings** tabs (Back at the first tab closes Settings), **Library** (Details ↔ Study and nested kanji sheets; Back at Details closes the Library) and **sentence breakdowns** (previous sentence, then the overview). In the reading pane, Back from the overview does nothing.
- `Backspace` is ignored while you are typing in a field (search, notes, API keys, hotkey capture). During shortcut recording, navigation keys are handled by the recorder, not by history. `Escape` still closes only the topmost dialog or sheet.
- Going back and forward is not a page reload: scroll position in a kanji sheet and the kanji sheet’s own part history are preserved per step.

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
- **Standalone study sheet** — **How to recall** asks for a general usage note, several word mnemonics, standalone examples and per-kanji mnemonics. On a kanji sheet it asks for a reading/usage tip and mnemonics for that one kanji. Requests receive only the word/kanji, reading(s), part of speech, meanings and local kanji data (plus dictionary example words for a kanji sheet) — never the sentence or passage — so hooks are reusable and do not leak reading context.
- **No silent failures** — API errors appear inline with **Try again** and (for auth problems) **Check Settings**. A bad key never breaks local reading, the dictionary, offline kanji or your own mnemonics.

Privacy and cost: the passage text is sent to your selected AI provider only when Sensei runs. Screenshots and OCR text stay local. AI provider usage is billed to your own account. Provider names and model lists are guidance, not endorsements; each provider’s terms and privacy policy apply.

## Study &amp; sound

### How to recall

Every word card has a **How to recall** panel; opening it pins the card so you can read and scroll comfortably. It is a **standalone study sheet** for the word — built from the word, its reading, its part of speech/meanings and its kanji — and it intentionally never reads or mentions the sentence or passage around it. Open the same word later from the Library and you get the same sheet, even after the original passage is gone.

The page is inspired by the multi-angle vocabulary pages on [Renshuu](https://www.renshuu.org/) (not affiliated): several ways into a word rather than one hook. With Sensei configured it shows:

- **How it’s used** — a short general usage note: register, common patterns and collocations, or a warning about how the word is normally written.
- **Mnemonics** — two to four memory angles labelled **Parts story**, **Sound-alike** and **Meaning picture**, so you can pick the one that sticks. They are creative aids, not etymology; the prompt forbids inventing components or presenting associations as historical facts.
- **Examples** — one or two standalone example sentences with English translations.
- **Kanji & parts** — for each kanji in the word: on/kun readings, clickable component chips, meanings and one or two per-kanji mnemonics that use only the supplied parts and readings. Local example words provide a short **Related words** list.
- **Yours** — write up to eight mnemonics of your own per word. They are stored on this PC and appear alongside the AI ones in the card and in **Library → Study**.
- **Regenerate** asks for a fresh set. Responses are normalized (styles validated, duplicates dropped, lengths capped) and cached in memory by word, reading, surface form, part of speech and meanings — never by sentence context — so different readings of the same word don't share stale hooks. Errors show **Try again** and **Check Settings** inline; offline kanji, related words and your own mnemonics remain available even when the AI request fails or no key is set.

**Kanji-sheet mode:** the kanji sheet has the same **How to recall** trigger directly under the character's meanings. It is collapsed until opened, so no AI request is made just by looking at a kanji. Opened with a key, it shows a **Reading & usage** tip (on/kun patterns and typical compounds), up to three mnemonic angles for that kanji, and your own notes for it. It deliberately skips example sentences, related words and a per-kanji hook row because the sheet already shows parts, readings and common words above. Notes are stored under their own kanji key, separate from word notes. With no key, the panel still offers your own kanji notes and a shortcut to **Settings → Sensei**. `Backspace` / `Alt+←` closes the recall panel before it moves back through kanji history.

**Context-free by construction:** a word request contains the word, surface, reading, romaji, part of speech, meanings and local kanji data (character, parts with glosses, meanings, on/kun readings). A kanji-sheet request contains the kanji, meanings, on/kun readings, parts with glosses and the sheet's dictionary example words. Neither contains a sentence, translation or surrounding text. The prompt explicitly tells the model never to refer to a sentence/passage/reading context, and the main process ignores any context fields even if an older renderer sends them.

This is standalone study content, **not a full spaced-repetition system**: there is no review queue, scheduling, grading or quiz in 1.6.0, and no WaniKani or Koohii content. Renshuu is an inspiration for the layout and multi-angle notes, not an affiliation or endorsement.

### Word-card size &amp; readability

Floating cards are no longer fixed-width: they default to **440 px** (about 13% larger text than the old 388 px card) and can be resized between **360 and 640 px**. Typography scales with the card, so making it wider makes the body text, labels, examples and study sheet larger — not just the empty space. Tiny labels are raised to a 9 px floor before scaling, and the card’s maximum height grows with it.

- **Resize:** drag the small grip at a card’s bottom-right corner. The card pins when you start, so it can’t close mid-drag, and the size is remembered. Double-click the grip to reset.
- **Presets:** **Settings → Reading → Word card size** — **Compact (370)**, **Comfortable (440)**, **Large (520)** or **XL (600)**; the row shows the current pixel width and scale percentage.
- **Keyboard:** focus the grip and use `←` / `→` (20 px, or 60 px with Shift), `Home` (360) and `End` (640).
- **Readability tip:** for a long study session, use **Library → Study** instead of the floating card — it already uses a full-page layout with larger type. The kanji sheet is a separate dialog and keeps its own sizing.

The reading pane’s **Text size** setting controls the Japanese passage only; card size is independent. Details and measurements are in [docs/STUDY-AND-VOICE.md](docs/STUDY-AND-VOICE.md).

### Kanji sheet

Click any kanji character in a word card, in a recall row, or in a component chip to open the kanji sheet:

- **Stroke order** — KanjiVG stroke centre-lines rendered in Miyo's own player: play/pause, previous/next stroke, replay, and a live stroke counter. The motion respects `prefers-reduced-motion` (it still lets you step manually). Stroke counts follow KanjiVG when paths exist.
- **Readings & meanings** — on'yomi, kun'yomi, English meanings, grade, radical, and an approximate JLPT label. KANJIDIC2 still stores the legacy four-level JLPT scale; Miyo maps it to N1/N2/N4/N5 and labels the mapping as approximate rather than official.
- **Parts** — component chips with glosses, sourced from KanjiVG/KRADFILE; they are explicitly a memory aid, not an etymology claim. Click a part to open its own sheet. The header keeps a small back/forward history: use the buttons, `Alt+←` / `Backspace`, or `Alt+→`; the step label (“step 2 of 3”) shows where you are, each step remembers its own scroll position, and Back at the first kanji closes the sheet.
- **How to recall** — a themed trigger under the meanings opens a standalone study panel for the kanji: an AI reading/usage tip, Parts story / Sound-alike / Meaning picture mnemonics built only from the supplied parts and readings, and your own kanji notes. Collapsed until clicked; no request is made without a key. `Backspace` / `Alt+←` closes recall first, then steps back; navigating to a part closes it. See [How to recall](#how-to-recall).
- **Common words** — up to three JMdict examples, with a **Common** badge where the source marks a priority word.
- **Coverage** — 13,122 kanji entries, 6,431 with stroke animation (79,194 paths), and 5,228 with example words; 6,691 less-common kanji have metadata but no stroke paths, and the sheet says so instead of showing an empty player. A few rare component glyphs are absent from Noto JP; Miyo falls back to Windows' CJK fonts for those chips.

![Kanji sheet for 時 with How to recall open: reading and usage tip, the learner's own note, and Parts story, Sound-alike and Meaning picture mnemonics](docs/screenshots/kanji-recall.png)

<sub><em>Each kanji sheet has its own <strong>How to recall</strong> panel: a reading/usage tip, Parts story / Sound-alike / Meaning picture mnemonics for that kanji, and notes stored separately from word notes. Built from the kanji, not the passage.</em></sub>

The kanji dataset is built reproducibly by `scripts/build-kanji-data.mjs` from KANJIDIC2, KRADFILE, KanjiVG and JMdict; details, schema and coverage are in [resources/kanji/README.md](resources/kanji/README.md) and [docs/STUDY-AND-VOICE.md](docs/STUDY-AND-VOICE.md).

### Local voice

Voice is optional and modelled as a small, honest model browser rather than a hidden system voice:

1. Open **Settings → Voice**. Before anything is downloaded, the panel explains what the model is, how big it is, who made it and which licence applies.
2. Click **Install**. A consent step shows the download size, where files are stored, the model credit and the licence link; installing is an explicit acceptance of the licence. The download comes from Hugging Face, is pinned to a specific revision, and every file is verified by size and SHA-256. Progress, bytes, retry-with-backoff, cancel and disk-space checks are built in; a cancelled install leaves no partial files and is not shown as an error.
3. Once installed, choose one of the 10 voice styles (F1–F5, M1–M5), set speed from 0.70× to 1.50×, and **Test voice**. The model is active immediately and the setting persists.
4. There are three audio controls, each opt-in and local: the **word** speaker in a word card’s header; the small **whole-passage** speaker at the end of the left reading text (it reads the entire captured text, up to ~3,000 characters); and **Hear sentence** on the right, which appears only after you open a specific sentence under **Sentence by sentence**. There is no speaker after every sentence row or line. Playback is cached in memory; Supertonic’s fixed leading/trailing silence is trimmed, and a stable seed makes repeats identical. Click the stop button to stop playback. Removing a model is a two-step confirmation; deleting the active model clears the selection and the next speaker click guides you back to **Settings → Voice**.
5. If a voice is not installed, a speaker click explains that and opens **Settings → Voice** directly — there is no silent failure or system-voice fallback.

![Whole-passage audio playing from the single speaker at the end of the reading text; sentence rows on the right have no audio buttons](docs/screenshots/whole-passage-audio.png)

<sub><em>Whole-passage audio: one small speaker at the end of the reading text. Sentence rows stay quiet; after you open a sentence, <strong>Hear sentence</strong> appears on the right.</em></sub>

**What runs under the hood:** [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) 2.0.4 (Apache-2.0) with ONNX Runtime (MIT). The current catalog contains **Supertonic 3 — Compact** by Suptone (~139 MB, 10 voices, 44.1 kHz, OpenRAIL-M; int8 export by the sherpa-onnx project from the official `Supertone/supertonic-3` weights). No model weights are bundled in the installer. Models are stored under `%APPDATA%\Miyo\tts\models\<model-id>\` with their licence text and a manifest; the app can switch, remove and reinstall them independently of updates.

The browser is deliberately curated: a model only appears if it is lightweight enough, loads in this engine, is verified for Japanese, and has terms that allow download and use. At 1.6.0 that means one recommended model with ten voices. VITS zh/ja conversions were rejected (unclear voice/weight rights), and Japanese Kokoro is not yet available in sherpa-onnx 2.0.4; the catalog architecture is ready for more models when they qualify. See [docs/STUDY-AND-VOICE.md](docs/STUDY-AND-VOICE.md) for the evaluation notes and licences.

## OCR accuracy

Miyo reads Japanese with a **bundled local PP-OCRv6 model** running on ONNX Runtime; Windows OCR is kept as an automatic fallback. The capture pipeline adds what matters for Japanese:

- The crop is resized toward a **2600 px long edge** — small fonts are upscaled (up to 6×), oversized captures are downscaled — then gets a light **RGB unsharp mask**. The preparation helps the local model too: on tight game screenshots it cut punctuation-insensitive CER from 4.3% to 1.3%, and on the stress set from 3.8% to 2.9%.
- **Text boxes are ordered into rows and right-to-left columns** before Miyo joins wrapped lines, merges vertical fragments and restores full-width punctuation. No whole-image rotation is used: tall vertical crops are recognised directly.
- **Vertical text** (tategaki) works: each column is read top-to-bottom and ordered right-to-left. In manga, select **one speech bubble at a time**; whole pages mix panels, artwork and sound effects.
- The multilingual recogniser can occasionally return a Chinese form of a kanji; a small **OpenCC Japanese-orthography pass** corrects common cases (`时間` → `時間`, `攻擊力` → `攻撃力`) without touching normal Japanese text.
- OCR is still OCR. Ellipses and long dashes can come back shorter (`…` → `・・`, `——` → `ー`), clipped glyphs at a bubble edge can be missed, and stylised lettering, tiny print and very old scans can still be misread. **Edit text** always shows the original capture for comparison.

### How it compares

On 29 labelled images, the local model cut punctuation-sensitive character error roughly 3–8× on the previous engine's pain points: stress fixtures **9.1% → 2.9%**, tight Genshin dialogue **9.1% → 1.3%**, Wikipe-tan manga bubbles **16.0% → 2.0%**. Windows remained tied or slightly better only on the synthetic vertical fixture and the old-scan stress text. Warm local OCR was faster than the old Windows path (about 0.5 s vs 0.7 s median).

The full research report — including PP-OCRv4/v5, PP-OCRv6 medium, Manga OCR 2025, hybrids, rotation and preprocessing ablations — is in [docs/OCR-BENCHMARK.md](docs/OCR-BENCHMARK.md); the current engine summary and limits are in [docs/OCR-EVALUATION.md](docs/OCR-EVALUATION.md). The synthetic stress fixtures live in [docs/evaluation/ocr-stress/](docs/evaluation/ocr-stress/), the CC BY-SA Wikipe-tan manga page stays unmodified in [docs/evaluation/](docs/evaluation/), and game screenshots remain local-only. `scripts/e2e-ocr-quality.mjs` captures the stress fixtures through the real overlay.

## Privacy

| Data | Where it goes |
| --- | --- |
| Screenshot crop | Kept in memory and a temporary file only for the duration of OCR; deleted immediately afterwards. The small preview is passed to the reader window. |
| Capture text and tokenization | Local only (bundled PP-OCRv6 local model + Windows OCR fallback; Kuromoji dictionary). |
| AI provider API key | Stored encrypted for your Windows account via Electron `safeStorage` (DPAPI), one key per provider. An environment variable can be used instead. |
| Passage text | Sent to your selected AI provider only when you have a key and Sensei analyses/refreshes it. |
| How to recall | Kanji readings, meanings, parts, stroke order, related words and your own mnemonics are local. With a key, a word request sends only the word, surface form, reading, romaji, part of speech, meanings and those local kanji parts; a kanji-sheet request sends only the kanji, readings, meanings, parts and dictionary example words. **No sentence, translation or surrounding passage** is sent. Results are cached in memory for the session. |
| Hovered words | Looked up on `jisho.org` (the query word only). Results are cached locally in `jisho-cache.json`. |
| Kanji sheet | Reads bundled `resources/kanji` data for stroke order, readings, parts and words. Opened **How to recall** sends only the kanji facts above to your AI provider when a key is set. |
| Local voice | Model files are downloaded from Hugging Face only when you install or update a voice; the licence and manifest are saved with them under `%APPDATA%\Miyo\tts\models\`. Synthesis runs locally: the word, opened sentence or whole passage you play is never sent to a speech service. |
| Library, prefs, last reading, own mnemonics | `localStorage` inside Miyo's Electron profile on this PC. Last-reading storage omits the screenshot. Your mnemonics are stored under `miyo-study-notes-v1` and never sent to an AI provider. |
| Updates | Installed builds check the public GitHub Releases feed for a newer version and download the update package from GitHub. No account or personal data is sent. |
| Config | `%APPDATA%\Miyo\config.json` (contains provider, base URL/model, voice model/speaker/speed and encrypted keys, not plaintext keys). |

There is no analytics, telemetry or account system. The only network requests are Jisho lookups, your selected AI provider when Sensei runs, Hugging Face when you install a voice model, and GitHub Releases update checks.

## Under the hood

| Layer | Choice |
| --- | --- |
| Shell | Electron 45, frameless/transparent windows, tray, remappable global capture shortcut |
| UI | React 19, TypeScript, hand-written CSS design system, Lucide icons, bundled Noto Serif/Sans JP, Inter and Fraunces |
| Build | Vite 8 for the two renderer entries (reader + overlay), esbuild for main/preload, electron-builder for the NSIS installer |
| OCR | Bundled PP-OCRv6 small on `onnxruntime-node` in a utility process (CPU), with `Windows.Media.Ocr` as fallback; 2600 px RGB unsharp pre-processing; row/right-to-left ordering, geometry cleanup and OpenCC Japanese-orthography pass |
| Japanese analysis | Kuromoji (IPADIC) — local, offline; sentence splitting keeps quoted speech together |
| Dictionary | Jisho.org public word API (prefetch queue, in-flight de-duplication, persistent cache) |
| Context AI | OpenAI-compatible Chat Completions (DeepSeek, OpenAI, OpenRouter, Google Gemini, Groq, Mistral, xAI, or custom endpoint), JSON object mode, provider/model picker, per-provider encrypted keys, optional environment keys |
| Kanji data | Offline KANJIDIC2 + KRADFILE + KanjiVG stroke paths + JMdict examples, built reproducibly by `scripts/build-kanji-data.mjs` (~10.65 MiB JSON in `resources/kanji/`, bundled as extra resources, CC BY-SA 3.0/4.0) |
| Study | **How to recall** is a standalone, context-free study sheet: local kanji parts and related words plus an optional AI prompt for usage, multi-angle mnemonics, examples and per-kanji hooks; kanji sheets reuse the same panel in `kanji` mode for a reading/usage tip and mnemonics about that kanji; normalized and LRU-cached by subject; own word and kanji mnemonics live in `localStorage`; the kanji sheet renders KanjiVG paths as animated centre-line strokes |
| Navigation & scrolling | A small navigation-controller registry (`lib/navigation.ts`) gives Backspace / Alt+← / Alt+→ browser-like history to kanji parts, Settings tabs, Library views and sentence breakdowns; one rAF-eased wheel handler (`lib/smoothScroll.ts`) smooths every scroll container while preserving hover-card ownership and forwarding |
| Local voice | `sherpa-onnx-node` 2.0.4 + ONNX Runtime; download-on-demand Supertonic 3 int8 from Hugging Face (pinned revision, per-file SHA-256, consent, cancel/retry), stored under `%APPDATA%\Miyo\tts\models`; async on-device synthesis in the main process, silence trimming, stable seeds and in-memory playback cache; native runtime unpacked from asar |
| Updates | `electron-updater` + GitHub Releases: background check, silent download, install on restart/quit |
| Persistence | JSON config (provider/model, shortcut, voice model/speaker/speed, per-provider DPAPI keys), local Jisho cache, installed voice models, `localStorage` for library/prefs/last session |

### How a capture flows

```text
Capture shortcut (Alt+J by default)
  └─ overlay BrowserWindow on each display (transparent, click-through hole)
       └─ drag rectangle → crop screen via desktopCapturer
            └─ scale toward a 2600 px long edge, keep RGB + apply a light unsharp mask
                 └─ local OCR worker: PP-OCRv6 det + rec on ONNX Runtime → lines + boxes
                      ├─ fallback: PowerShell Windows.Media.Ocr if the local read fails or is empty
                      └─ order rows/right-to-left columns, then clean spaces, punctuation, paragraphs
                           └─ Kuromoji tokenize + sentence/paragraph structure
                                ├─ renderer shows tokens immediately
                                ├─ prefetch Jisho terms in background
                                └─ Sensei overview request (if an AI provider is configured)
                                      ├─ hover/click word → card (grammar + Jisho + overview highlights)
                                           │    ├─ How to recall → local kanji/parts + own notes + optional context-free study request
                                           │    └─ word speaker → local TTS
                                      ├─ click sentence → sentence breakdown request
                                           │    ├─ Hear sentence → local TTS (only for the opened sentence)
                                           │    └─ kanji click → offline kanji sheet + stroke player + part history
                                      └─ speaker at the end of the left text → whole-passage local TTS
```

While hovering, the card synthesizes: built-in particle/ending grammar + Jisho dictionary + Sensei overview highlights, upgrading automatically to token-level notes and lemma corrections once the sentence breakdown arrives. **How to recall** is independent of that sentence context: it uses the card’s current word identity, meanings and local kanji parts, and neither waits for nor sends the sentence or passage. The offline kanji row, related words and your own mnemonics are available immediately and whether or not the AI request succeeds. Audio is synthesized only from already-installed model files — starting playback never downloads anything.

### Project layout

```text
electron/               main process, preload scripts and services
  main.ts               windows, overlay, tray, shortcuts, capture pipeline, IPC
  ocr.ts                OCR orchestration (local primary + Windows fallback), status and geometry-aware text cleanup
  ocr-local.ts          local PP-OCRv6 parent: utility process, model integrity, orthography normalisation
  ocr-pipeline.cjs      PP-OCRv6 detection, perspective crop, CTC decode and box ordering
  ocr-worker.ts         utility-process entry for the local OCR engine
  tokenizer.ts          Kuromoji setup, sentence splitting, token metadata
  jisho.ts              Jisho API client, cache and prefetch queue
  ai.ts                 OpenAI-compatible client, JSON-mode prompts, normalization and errors
  kanji.ts              lazy reader for the bundled offline kanji dataset
  tts.ts                voice-model install/verify/remove, playback synthesis, cache and engine lifecycle
  tts-catalog.ts        curated Hugging Face voice models, pinned revisions and file hashes
  updater.ts            electron-updater wiring for GitHub Releases (background updates)
  config.ts             settings, provider/model/voice validation, per-provider DPAPI keys
resources/ocr.ps1       Windows OCR fallback helper (WinRT + PowerShell)
resources/ocr/          bundled PP-OCRv6 models, checksums, provenance and Apache/MIT licence texts
resources/kanji/        generated offline kanji data, schema README and license texts (KANJIDIC2/KRADFILE/KanjiVG/JMdict)
shared/types.ts         contracts shared by main, preload and renderer
shared/ai-providers.ts  provider catalogue, model lists, endpoints and env-key mapping
shared/kanji-text.ts    kanji code-point detection shared by the main process and UI
src/renderer/
  shared/               shared brand mark (CloverMark) used by the reader and overlay
  overlay/              the capture selection overlay
  reader/               reader app: welcome, reading pane, Sensei, hover cards, library, settings
  reader/lib/navigation.ts   back/forward controller registry, Backspace/Alt+←/Alt+→ hotkeys
  reader/lib/smoothScroll.ts rAF-eased wheel scrolling and shared scroll helpers
  reader/lib/studyNotes.ts   localStorage store for your own word and kanji mnemonics
  reader/lib/cardSize.ts     word-card width presets, clamping and typography scale
  reader/components/StudyPanel.tsx  standalone study sheet (word cards, Library → Study and kanji sheets)
  reader/components/KanjiModal.tsx  kanji sheet, stroke player, part history and its How to recall panel
  reader/study.css      study sheet, library study, kanji sheet and stroke-player styles
  reader/voice.css      local voice settings and model-browser styles
  reader/themes.css     Washi, Indigo and Sumi palettes plus the Sumi surface overrides
  fonts/                bundled Japanese variable fonts (WOFF2)
scripts/                build/dev helpers, mock AI server, kanji data builder, Playwright E2E tests
  build-kanji-data.mjs  reproducible KANJIDIC2/KRADFILE/KanjiVG/JMdict dataset builder (Node only)
docs/screenshots/       README screenshots
docs/evaluation/        CC BY-SA Wikipe-tan manga page and synthetic OCR stress fixtures
docs/OCR-EVALUATION.md  current engine, accuracy results, tests and limits
docs/OCR-BENCHMARK.md   full OCR research benchmark (Windows, PP-OCR, Manga OCR; 29 labelled images)
docs/STUDY-AND-VOICE.md study/voice architecture, data coverage, model evaluation and licenses
build/                  app icon sources
licenses/               third-party license texts (including KanjiVG, EDRDG, sherpa-onnx, ONNX Runtime, Supertonic, PaddleOCR/RapidOCR and OpenCC)
```

## Development

Prerequisites: Windows 10/11 (x64), Node.js 22.12+ (24 recommended) and npm. Japanese OCR language data is optional (only for the Windows OCR fallback).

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
node scripts/e2e-ocr.mjs           # synthetic screen window → overlay drag → local OCR → edit → cancel → empty error + fallback
node scripts/e2e-ocr-quality.mjs   # outlined game text, tiny UI, stylised title, mixed kanji, old scan through the real overlay
node scripts/e2e-smallfont.mjs     # 11–18 px Japanese text through the OCR pipeline
# MIYO_OCR_ENGINE=windows node scripts/e2e-ocr.mjs  # run the OCR E2E through the Windows fallback
node scripts/e2e-hover.mjs         # hover delay, tall-card internal scroll, short-card wheel forwarding, instant click, smooth-scroll hover safety
node scripts/e2e-scroll.mjs        # eased wheel scrolling across reading/Sensei/cards/modals, edge chaining, reduced motion, nav scroll preservation
node scripts/e2e-study.mjs         # standalone study sheet, multiple mnemonics, own notes, examples, per-kanji hooks, kanji part history
node scripts/e2e-kanji-recall.mjs  # kanji-sheet How to recall: no-key CTA, own notes, AI reading tip + mnemonics, Backspace and part navigation
node scripts/e2e-recall-states.mjs # no-key CTA, bad-key recovery, kana-only words, header-kanji pinning
node scripts/e2e-nav.mjs           # Backspace / Alt+← / Alt+→ across sentences, kanji parts, Library views, Settings tabs; typing and hotkey-recording safety
node scripts/e2e-card-size.mjs     # word-card resizing, typography scaling, persistence, presets, keyboard control and reset
node scripts/e2e-themes.mjs        # theme picker, contrast, persistence, legacy prefs, minimize/restore
node scripts/e2e-vertical.mjs      # synthetic tategaki: right-to-left columns, wrapped bubbles, merged fragments
node scripts/e2e-manga.mjs         # real vertical manga speech bubble (CC BY-SA fixture in docs/evaluation)
TARGET_SCALE=2 node scripts/e2e-multi.mjs  # capture on a 200% DPI secondary monitor

# local voice: real Hugging Face download (~139 MB), synthesis, playback, remove and no-voice flow.
# Needs the mock AI server and an internet connection; uses a throwaway profile.
npm run e2e:voice                  # install/consent/cancel → verify → speaker/speed/test → word + whole-passage + opened-sentence audio → long-text synthesis → remove → recovery

# after `npm run dist`, test the updater against a fake local feed (packaged app):
node scripts/e2e-updater.mjs       # checks → downloads a fake 9.9.9 release → "Restart & install" state
```

The UI tests use `playwright-core` against the local Electron binary; no browser download is needed. The AI tests never call a real provider. Add any provider key in Settings for live use. Auto-update checks/downloads are exercised against a local feed in a packaged build (`scripts/e2e-updater.mjs`); silent install uses electron-updater’s standard NSIS flow.

To refresh the README assets, start the mock server and run `node scripts/capture-docs.mjs` (Sensei, study, kanji, voice, reader, settings and Library Details/Study screenshots; it installs the voice model once into the throwaway profile), and `node scripts/capture-overlay-doc.mjs` (the visual-novel overlay demo).

The GitHub Actions workflow runs `npm ci`, typecheck and the production build on `windows-latest`. It does not run the UI E2E suite or download voice models.

## Known limitations & notes

- **Windows only.** The local OCR runtime (`onnxruntime-node` win-x64) and main process are Windows-specific; the Windows OCR fallback additionally needs Windows' Japanese OCR language data, which is optional because the local model works without it.
- **Unsigned installer.** SmartScreen may warn until the project is code-signed. Auto-updates download the same unsigned GitHub release; code-signing is recommended before treating updates as tamper-proof.
- **Manga and vertical text are best-effort.** The local engine reads vertical columns right-to-left and handles individual speech bubbles well (sharp real-bubble and synthetic tests pass), but clipped glyphs at bubble borders, stylised lettering, small kana, furigana, sound effects and full-page layouts can still be misread. Select one bubble at a time and use **Edit text** when needed.
- **Some OCR punctuation is approximate.** Ellipses and long dashes may come back shorter (`…` → `・・`, `——` → `ー`), a comma or full stop can occasionally be missed, and a selection that includes artwork can pick up stray characters. PP-OCRv6 can rarely emit a Chinese kanji variant; Miyo's OpenCC pass fixes common cases. **Edit text** remains the reliable correction path.
- **Stylised or busy backgrounds** can still fool OCR; edit and re-read. The local model is designed for games, manga, websites and PDFs, not every decorative font or damaged scan.
- **Exclusive fullscreen games** may hide the overlay; use borderless windowed.
- **Shortcut conflict** with another app triggers the `Alt+J` → `Ctrl+Alt+J` → `Ctrl+Shift+J` fallback (shown prominently). Remap the shortcut in **Settings → Capture & OCR**, or free the conflicting combination and choose it again; no restart is needed. Very small key sets (single keys or modified punctuation) are rejected to avoid accidental triggers.
- **Remapping records one key combination.** Function keys can be used alone; other shortcuts need at least one of Ctrl, Alt, Shift or Win. `Alt+F4` is reserved by Windows and cannot be recorded.
- **Back/forward is menu history, not browser history.** `Alt+←` / `Backspace` / `Alt+→` act on the topmost open menu or drill-down (kanji parts, an open kanji-sheet How to recall panel, Settings tabs, Library views, sentence breakdowns); at the root, Back closes that menu/sheet, and closed dialogs are not reopened by Forward. Keys are ignored in text fields and during shortcut recording. Smooth wheel scrolling respects `prefers-reduced-motion`; rapid wheel ticks are coalesced into one eased target, and hover cards deliberately ignore a glide that is still settling.
- **Word-card resizing is width-driven.** Dragging a card’s corner changes its width (360–640 px); all card typography scales with it, and the card’s maximum height scales up to the viewport. Height still follows content (bounded by the viewport) rather than being dragged independently. Resizing a transient card pins it, the choice is remembered on this PC, and double-click or **Settings → Reading → Word card size → Comfortable** resets it. For a full-page study layout at any size, use **Library → Study**; the kanji sheet is a separate dialog and does not follow the card size.
- **Jisho API** is a public, unofficial endpoint. The client uses a descriptive User-Agent, concurrency limits and caching, but the endpoint could rate-limit or change.
- **AI providers** may make mistakes, especially with obscure slang or smaller models; treat Sensei’s answers as a study aid and trust your own reading for anything important. Model availability, pricing, rate limits and JSON-mode support are the provider’s responsibility. A curated model list may age; use **Other model ID…** or **Custom** for current models. Automated checks cover the protocol via a local mock; live provider endpoints are not tested here.
- **Study content is a creative aid, not a dictionary.** "How to recall" gives multiple mnemonics plus an AI usage note and example sentences; on a kanji sheet it gives a reading/usage tip and mnemonics for that kanji instead of duplicating the words already listed. Sensei is instructed to use only the supplied components, readings, meanings and example words, never to refer to the passage, and not to invent history, but a mnemonic can still be odd or unhelpful and an example or usage note can contain a mistake; use **Regenerate**, edit or ignore them, and confirm real usage in your reading. Kanji parts come from KanjiVG/KRADFILE and are shown as memory aids. There is **no spaced-repetition queue, review scheduling, quiz, WaniKani sync or Anki export** in 1.6.0 — the Library → Study sheet is standalone reference material, inspired by Renshuu-style vocabulary pages but not a full SRS.
- **Kanji coverage is broad, not universal.** The bundled dataset has 13,122 entries (KANJIDIC2 ∪ KanjiVG), 6,431 with stroke animation and 5,228 with example words; rarer characters may show readings only or a "no details" state. JLPT labels are approximate mappings from KANJIDIC2’s legacy 4-level scale, not official assignments. A few rare component glyphs are missing from Noto CJK and rely on Windows’ CJK fallback fonts; those parts remain static chips when no kanji data exists.
- **One voice model today.** The voice browser lists Supertonic 3 — Compact (10 voices) because it is the only lightweight Japanese model in this engine that is both turnkey and clearly licensed for download; VITS game-voice conversions and unavailable Kokoro Japanese builds are intentionally not listed. More models can be added to the catalog when they qualify. Naturalness varies by voice and text, and names, numbers, emoji or unusual readings may be spoken imperfectly; the UI and docs do not claim a listening-tested quality score. Voice playback covers a word, the sentence you opened on the right, or the whole captured passage from the small speaker at the end of the left text (up to ~3,000 characters). Whole-passage synthesis is one sequential job: on long passages the spinner can show for several seconds before audio starts, and there is no word-level highlighting or audio export. Single-sentence playback deliberately appears only after you open a sentence; there is no speaker on every sentence line.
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
- OCR: **PP-OCRv6** models via [RapidOCR](https://github.com/RapidAI/RapidOCR) v3.10.0 / [PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR) (Apache-2.0; bundled unmodified with checksums in [resources/ocr/](resources/ocr/)), ONNX Runtime (MIT), and [OpenCC-js](https://github.com/nk2028/opencc-js) (MIT; OpenCC data Apache-2.0) for Japanese orthography. Windows OCR is a built-in fallback. Manga OCR 2025 (Apache-2.0) was evaluated but is not bundled.
- OCR evaluation references: [Game8’s Genshin Impact guide](https://game8.jp/genshin/668555) (game screenshots, not redistributed); [Wikipe-tan manga page 2](https://commons.wikimedia.org/wiki/File:Wikipe-tan_manga_page2.jpg) by Kasuga, CC BY-SA 3.0 (included unmodified in [docs/evaluation/](docs/evaluation/)). Details in [docs/OCR-EVALUATION.md](docs/OCR-EVALUATION.md) and [docs/OCR-BENCHMARK.md](docs/OCR-BENCHMARK.md).
- **Name &amp; icon:** **Miyo** comes from **見読** — 見る (to see) + 読む (to read), read *miyo*. The name, clover-halo emblem and forest-green/cream palette are an original homage to **Miyo** from *Blue Archive*; all Miyo artwork (icon, clover mark, application UI) is original. The standalone clover mark is used for the window/taskbar and tray; the full 見読 icon is used on the installer and app shortcuts. *Blue Archive* and its characters are © NEXON Games / Yostar; Miyo is not affiliated with or endorsed by them and ships no official game art.

See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) and [licenses/](licenses/) for the full attributions and license texts.

## License

[MIT](LICENSE) © 2026 reofficial.

The bundled offline kanji dataset in [`resources/kanji/`](resources/kanji/) is **not** MIT: it is a derivative of CC BY-SA material (KanjiVG, KANJIDIC2, KRADFILE, JMdict) and is distributed under **CC BY-SA 4.0**. The bundled PP-OCRv6 OCR models are Apache-2.0 (see [resources/ocr/](resources/ocr/)); OpenCC data is Apache-2.0. Voice models are not included in the repository or installer; each model is downloaded under its own licence (Supertonic 3 weights: BigScience OpenRAIL-M). See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for details.
