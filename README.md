<div align="center">
  <img src="build/icon.png" alt="Miyo app icon" width="112" />
  <h1>Miyo</h1>
  <p><strong>見読 — see it. read it.</strong></p>
  <p>Japanese, in the wild. Press <kbd>Alt</kbd>+<kbd>J</kbd> over any Japanese on your screen, drag a selection, then hover words and click sentences to understand them.</p>
  <p>
    <a href="https://github.com/reofficial/miyo/releases/latest"><img src="https://img.shields.io/github/v/release/reofficial/miyo?style=flat-square&color=2f6b4f&label=download" alt="Latest release" /></a>
    <img src="https://img.shields.io/badge/platform-Windows%2010%20%7C%2011-1c4534?style=flat-square" alt="Windows 10 and 11" />
    <a href="LICENSE"><img src="https://img.shields.io/github/license/reofficial/miyo?style=flat-square&color=55755a" alt="MIT License" /></a>
    <img src="https://img.shields.io/badge/UI-Electron%20%2B%20React-31506a?style=flat-square" alt="Electron and React" />
  </p>
</div>

![Miyo welcome screen](docs/screenshots/welcome.png)

Miyo (見読, a small wordplay on 見る “to see” and 読む “to read”) is a floating Japanese reading companion for anything you can see on your screen — game dialogue, a manga panel, a post, a menu, a PDF. Press `Alt+J` (or your own remapped shortcut), drag over the Japanese, then hover words for readings and definitions, click sentences for grammar and nuance, and keep the words you want in a vocabulary library.

### The name &amp; icon

The name **Miyo** comes from **見読** — 見る (to see) + 読む (to read), read *miyo*. The name and the clover-halo emblem are an original homage to **Miyo** from *Blue Archive*: her forest-green and cream palette and four-leaf-clover halo inspired the icon, seal and new colour scheme. The artwork is original — no official game art is used, and Miyo is not affiliated with or endorsed by NEXON Games or Yostar.

## Highlights

- **Select anything** — `Alt+J` opens a selection overlay on every monitor, and you can remap it to any Ctrl/Alt/Shift/Win combination (or a function key) under **Settings → Capture & OCR**. Drag over a word, a line, a sentence, or a whole paragraph. Text is captured and recognised locally with Windows OCR.
- **Hover words, not just look them up** — a floating card shows the dictionary form, hiragana reading, romaji, part of speech, JLPT level and Jisho/JMdict senses. Particles and endings get built-in grammar notes even before Sensei says a word.
- **Calm, configurable hover cards** — word cards wait 400 ms by default before opening; choose **Fast (150 ms)**, **Balanced (400 ms)** or **Relaxed (700 ms)** in **Settings → Reading**. Cards never pop open while you are scrolling. A tall hover card scrolls its own content and stays open even at the scroll edge; a short one forwards wheel scrolling to the word-by-word list behind it. Clicking any word opens its card immediately.
- **Four reading themes** — **Clover** (forest green on warm cream, default), **Washi** (vermilion on warm paper), **Indigo** (indigo on cool ivory) and **Sumi** (ink-dark surfaces with cream text for low light). Every theme keeps the same hierarchy, part-of-speech colours and readable contrast, and switches live from **Settings → Reading**.
- **Click for Sensei** — click any word (or sentence) to pin its card and open a full sentence breakdown: natural translation, literal reading, tone, grammar and nuance notes, and a word-by-word gloss for every token.
- **Bring your own AI provider** — Sensei works with your own key from **DeepSeek, OpenAI, OpenRouter, Google Gemini, Groq, Mistral, xAI**, or any OpenAI-compatible endpoint. Choose a **Provider → Model** pair in Settings, with per-provider model lists, an “Other model ID” escape hatch and a custom endpoint option. Keys are encrypted and kept per provider.
- **Context-aware corrections** — internet slang and game terms are where tokenizers stumble. Sensei can correct a mis-segmented word (for example 推し read as a verb form of 推す) and the hover card, underline colour and Jisho lookup immediately follow the corrected lemma.
- **Whole-passage understanding** — natural translation, level estimate, tone, gist, a sentence-by-sentence list and “Worth noticing” cards for slang, idioms, keigo and tricky grammar.
- **Small text is treated seriously** — captures are scaled up as far as Windows OCR allows (2600 px long edge), kept in RGB and passed through a light unsharp mask. Small UI text, dakuten and kana confusions like ジ/シ are handled far more reliably.
- **Vertical text, right-to-left** — tall tategaki columns are detected, read top-to-bottom, grouped when a bubble wraps, and ordered right-to-left. Vertical manga speech bubbles and vertical web text come back in reading order; see the [OCR evaluation](docs/OCR-EVALUATION.md) for real Genshin Impact and manga tests.
- **Open dictionary by default** — dictionary meanings come from the public [Jisho API](https://jisho.org/api/v1/search/words), with local prefetching and caching. An AI provider key is optional.
- **Vocabulary library** — save words with their reading, meanings, the sentence you found them in and Sensei’s note. Search, browse and prune your collection.
- **Local-first and private** — OCR and tokenization run on your PC. Your AI provider key is encrypted with Windows DPAPI via Electron’s `safeStorage`; screenshots are temporary files that are deleted after OCR.
- **Seamless updates** — installed builds check GitHub Releases in the background, download a newer release silently, and finish installing it when you restart or quit. You can also check from **Settings → About → Updates** or the tray menu.
- **Made to live on top of your game** — frameless always-on-top reader with minimize and hide-to-tray window controls, tray icon, optional launch-at-login and start-in-tray, adaptive shortcut fallback, and a proper selection overlay that works across mixed-DPI multi-monitor setups.

## Screenshots

<table>
<tr>
<td width="50%"><img src="docs/screenshots/overview.png" alt="Passage overview in the Miyo reader" /></td>
<td width="50%"><img src="docs/screenshots/sentence-breakdown.png" alt="Sentence breakdown with a pinned word card" /></td>
</tr>
<tr>
<td align="center"><em>Sensei reads the whole passage: translation, level, tone, gist and per-sentence translations.</em></td>
<td align="center"><em>A word card pinned while Sensei breaks down the sentence.</em></td>
</tr>
<tr>
<td width="50%"><img src="docs/screenshots/library.png" alt="Vocabulary library" /></td>
<td width="50%"><img src="docs/screenshots/settings-reading.png" alt="Miyo settings — Reading" /></td>
</tr>
<tr>
<td align="center"><em>Saved words keep their reading, meanings, source sentence and Sensei’s note.</em></td>
<td align="center"><em>Reading settings: theme, text size, colour coding and word-card delay.</em></td>
</tr>
<tr>
<td width="50%"><img src="docs/screenshots/settings-capture.png" alt="Miyo settings — Capture and OCR" /></td>
<td width="50%"><img src="docs/screenshots/settings-about.png" alt="Miyo About screen with the 見読 wordplay and clover emblem" /></td>
</tr>
<tr>
<td align="center"><em>Capture and OCR settings, with OCR driven by Windows’ built-in engine.</em></td>
<td align="center"><em>About Miyo: the 見読 wordplay, clover-halo emblem, updates and credits.</em></td>
</tr>
</table>

![Miyo selection overlay framing a line of game dialogue](docs/screenshots/overlay.png)

<sub><em>Pressing <code>Alt+J</code> over a visual novel: the overlay dims the screen while you frame the line. (Demo scene rendered for this screenshot.)</em></sub>

![Miyo using the Sumi dark theme](docs/screenshots/theme-sumi.png)

<sub><em>The Sumi theme: the same reader in a low-light ink palette. Clover, Washi and Indigo keep the light paper look with their own accent and surface tints.</em></sub>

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
- **Internet access** for Jisho lookups (hover cards), your chosen AI provider (Sensei, if configured), and GitHub Releases (update checks).
- For games: use **borderless windowed** mode. Exclusive fullscreen games can prevent the overlay from appearing; some anti-cheat systems may also block overlays. Miyo does not inject into or modify games.

## Using Miyo

1. **Press your capture shortcut** (`Alt+J` by default) or click **Capture**. The reader hides and a dimmed overlay appears on every display.
2. **Drag** over the Japanese text. Press `Esc` (or right-click / press the shortcut again) to cancel.
3. Miyo captures the rectangle, reads it locally and opens the reader. The original capture stays available under **Edit text** so you can fix any OCR slips and re-read the passage.
4. **Hover a word** for its card after a short, configurable delay; **click a word** to open its card instantly and pin it. If a hover card is taller than the window, scroll inside it to read the rest — it stays open even when you reach the end. Short hover cards have nothing to scroll, so wheel-scrolling over one moves the list behind it. Move the pointer into a pinned card to scroll its content or click its buttons. Scrolling never opens a new card.
5. **Click a sentence** (in the reading pane, a sentence row, or a highlight) to see Sensei’s line-by-line breakdown. **Full passage** returns to the overview.
6. **Save word** collects a word in the library. Copy puts the dictionary form on your clipboard; **Jisho** opens the search page in your browser.
7. **Edit text** lets you correct OCR results or paste a passage from elsewhere. The editor shows the original capture side by side.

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
- **Sentence breakdown** — on click, receives the target sentence, its surrounding context and the analyzer’s tokens, and returns a translation, literal note, tone, grammar/nuance notes and a gloss/note for every token. It may also correct lemmata, readings or parts of speech for slang, names and mis-segmented phrases.
- **No silent failures** — API errors appear inline with **Try again** and (for auth problems) **Check Settings**. A bad key never breaks local reading or the dictionary.

Privacy and cost: the passage text is sent to your selected AI provider only when Sensei runs. Screenshots and OCR text stay local. AI provider usage is billed to your own account. Provider names and model lists are guidance, not endorsements; each provider’s terms and privacy policy apply.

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
| Hovered words | Looked up on `jisho.org` (the query word only). Results are cached locally in `jisho-cache.json`. |
| Library, prefs, last reading | `localStorage` inside Miyo's Electron profile on this PC. Last-reading storage omits the screenshot. |
| Updates | Installed builds check the public GitHub Releases feed for a newer version and download the update package from GitHub. No account or personal data is sent. |
| Config | `%APPDATA%\Miyo\config.json` (contains provider, base URL/model and encrypted keys, not plaintext keys). |

There is no analytics, telemetry or account system. The only network requests are Jisho lookups, your selected AI provider when Sensei runs, and GitHub Releases update checks.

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
| Updates | `electron-updater` + GitHub Releases: background check, silent download, install on restart/quit |
| Persistence | JSON config (provider/model, shortcut, per-provider DPAPI keys), local Jisho cache, `localStorage` for library/prefs/last session |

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
```

While hovering, the card synthesizes: built-in particle/ending grammar + Jisho dictionary + Sensei overview highlights, upgrading automatically to token-level notes and lemma corrections once the sentence breakdown arrives.

### Project layout

```text
electron/               main process, preload scripts and services
  main.ts               windows, overlay, tray, shortcuts, capture pipeline, IPC
  ocr.ts                PowerShell OCR bridge + geometry-aware text cleanup
  tokenizer.ts          Kuromoji setup, sentence splitting, token metadata
  jisho.ts              Jisho API client, cache and prefetch queue
  ai.ts                 OpenAI-compatible client, JSON-mode prompts, normalization and errors
  updater.ts            electron-updater wiring for GitHub Releases (background updates)
  config.ts             settings, provider/model validation, per-provider DPAPI keys
resources/ocr.ps1       Windows OCR helper (WinRT + PowerShell)
shared/types.ts         contracts shared by main, preload and renderer
shared/ai-providers.ts  provider catalogue, model lists, endpoints and env-key mapping
src/renderer/
  shared/               shared brand mark (CloverMark) used by the reader and overlay
  overlay/              the capture selection overlay
  reader/               reader app: welcome, reading pane, Sensei, hover cards, library, settings
  reader/themes.css     Washi, Indigo and Sumi palettes plus the Sumi surface overrides
  fonts/                bundled Japanese variable fonts (WOFF2)
scripts/                build/dev helpers, mock AI server, Playwright E2E tests
docs/screenshots/       README screenshots
docs/evaluation/        CC BY-SA Wikipe-tan manga page used by the real-manga OCR test
docs/OCR-EVALUATION.md  real game and vertical manga OCR checks, sources and alternatives
build/                  app icon sources
licenses/               third-party license texts
```

## Development

Prerequisites: Windows 10/11 with the Japanese OCR feature, Node.js 22.12+ (24 recommended) and npm.

```powershell
npm install
npm run dev        # Vite dev server + Electron; renderer hot-reloads, restart for electron/ changes
npm run typecheck  # tsc --noEmit
npm run build      # bundles main/preload + both renderer entries
npm start          # run the built app
npm run pack       # unpacked app in release/win-unpacked
npm run dist       # NSIS installer in release/
```

`npm start` and `npm run dev` remove `ELECTRON_RUN_AS_NODE` before spawning Electron, so they also work from terminals that set it (some Electron-based editors do).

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
node scripts/e2e-themes.mjs        # theme picker, contrast, persistence, legacy prefs, minimize/restore
node scripts/e2e-vertical.mjs      # synthetic tategaki: right-to-left columns, wrapped bubbles, merged fragments
node scripts/e2e-manga.mjs         # real vertical manga speech bubble (CC BY-SA fixture in docs/evaluation)
TARGET_SCALE=2 node scripts/e2e-multi.mjs  # capture on a 200% DPI secondary monitor

# after `npm run dist`, test the updater against a fake local feed (packaged app):
node scripts/e2e-updater.mjs       # checks → downloads a fake 9.9.9 release → "Restart & install" state
```

The UI tests use `playwright-core` against the local Electron binary; no browser download is needed. The AI tests never call a real provider. Add any provider key in Settings for live use. Auto-update checks/downloads are exercised against a local feed in a packaged build (`scripts/e2e-updater.mjs`); silent install uses electron-updater’s standard NSIS flow.

To refresh the README assets, start the mock server and run `node scripts/capture-docs.mjs` (Sensei, reader, settings, library and Sumi-theme screenshots), and `node scripts/capture-overlay-doc.mjs` (the visual-novel overlay demo).

The GitHub Actions workflow runs `npm ci`, typecheck and the production build on `windows-latest`.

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
- **Portable vs installed updates.** Background install-on-restart is designed for the NSIS-installed build. If you run `release\win-unpacked\Miyo.exe` directly, install once with the setup to get seamless updates; update checks in the portable copy may prompt/install into the normal per-user app location.
- **Mixing DPI displays** is handled for window placement and capture coordinates, but if a window is dragged across monitors and looks unusually sized, restart Miyo to reset its geometry. (The app re-applies bounds after cross-monitor placement to avoid a known Electron/Windows scaling quirk.)
- **No mobile version.**

## Credits

- Fonts: Noto Sans JP &amp; Noto Serif JP (Google / Noto CJK), Inter, Fraunces, under the SIL Open Font License.
- Japanese tokenization: [Kuromoji](https://github.com/atilika/kuromoji) + IPADIC.
- Dictionary data and lookups: [Jisho.org](https://jisho.org) and JMdict (EDRDG, CC BY-SA 4.0).
- Icons: [Lucide](https://lucide.dev).
- Optional AI explanations: your chosen provider and model (DeepSeek, OpenAI, OpenRouter, Google Gemini, Groq, Mistral, xAI, or a custom OpenAI-compatible endpoint), using your own key.
- Updates: [electron-updater](https://github.com/electron-userland/electron-builder/tree/master/packages/electron-updater) (MIT) against GitHub Releases.
- OCR evaluation references: [Game8’s Genshin Impact guide](https://game8.jp/genshin/668555) (game screenshots, not redistributed); [Wikipe-tan manga page 2](https://commons.wikimedia.org/wiki/File:Wikipe-tan_manga_page2.jpg) by Kasuga, CC BY-SA 3.0 (included unmodified in [docs/evaluation/](docs/evaluation/)). Details in [docs/OCR-EVALUATION.md](docs/OCR-EVALUATION.md).
- **Name &amp; icon:** an original homage to **Miyo** from *Blue Archive*. The forest-green/cream palette and four-leaf-clover halo were inspired by her design; all Miyo artwork (icon, clover mark, application UI) is original. *Blue Archive* and its characters are © NEXON Games / Yostar; Miyo is not affiliated with or endorsed by them and ships no official game art.

See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) and [licenses/](licenses/) for the full attributions and license texts.

## License

[MIT](LICENSE) © 2026 reofficial
