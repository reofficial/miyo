# Third-party notices & credits

Miyo's own source code is released under the MIT License (see [LICENSE](LICENSE)).
Miyo bundles, links to, or talks to the following third-party projects and
services. They remain under their own licenses.

## Name & icon

Miyo's name and clover-halo emblem are an original homage to **Miyo**
(Sakurai Miyo) from *Blue Archive*. The forest-green/cream palette and
four-leaf-clover halo are inspired by her design; the app icon, clover mark,
welcome art and UI are original work created for this project. No official
game artwork, logos or other *Blue Archive* assets are included or
redistributed. *Blue Archive* and its characters are © NEXON Games / Yostar;
Miyo is not affiliated with or endorsed by them.

## Fonts — SIL Open Font License 1.1

| Font | Used for | Upstream |
| --- | --- | --- |
| **Noto Serif JP** | Japanese reading text, word cards | [notofonts/noto-cjk](https://github.com/notofonts/noto-cjk) |
| **Noto Sans JP** | Japanese UI details, readings | [notofonts/noto-cjk](https://github.com/notofonts/noto-cjk) |
| **Inter** | Latin interface text | [rsms/inter](https://github.com/rsms/inter) |
| **Fraunces** | Display headings and translations | [undercasetype/Fraunces](https://github.com/undercasetype/Fraunces) |

Noto Sans JP and Noto Serif JP are converted from the variable TTF releases to
WOFF2 for the app bundle (no glyph changes). The full SIL Open Font License 1.1
text is in [`licenses/OFL-1.1.txt`](licenses/OFL-1.1.txt); the packaged copies
shipped with each font package are in `licenses/inter-LICENSE.txt` and
`licenses/fraunces-LICENSE.txt`.

## Bundled runtime libraries

- **Electron** — MIT — [electron/electron](https://github.com/electron/electron)
- **React / React DOM** — MIT — [facebook/react](https://github.com/facebook/react)
- **Kuromoji** — Apache License 2.0 — © Atilika Inc. —
  [atilika/kuromoji](https://github.com/atilika/kuromoji). Its bundled IPADIC
  dictionary is © 2000–2003 Nara Institute of Science and Technology (NAIST).
  See [`licenses/kuromoji-LICENSE-2.0.txt`](licenses/kuromoji-LICENSE-2.0.txt)
  and [`licenses/kuromoji-NOTICE.md`](licenses/kuromoji-NOTICE.md).
- **Wanakana** — MIT — © WaniKani Community — [WaniKani/WanaKana](https://github.com/WaniKani/WanaKana).
  See [`licenses/wanakana-LICENSE.txt`](licenses/wanakana-LICENSE.txt).
- **Lucide** — ISC — [lucide-icons/lucide](https://github.com/lucide-icons/lucide).
  See [`licenses/lucide-LICENSE.txt`](licenses/lucide-LICENSE.txt).
- **sherpa-onnx / sherpa-onnx-node** — Apache License 2.0 —
  [k2-fsa/sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx). The native
  `sherpa-onnx-node` 2.0.4 addon and its `sherpa-onnx-win-x64` runtime files are
  bundled for on-device text-to-speech and unpacked next to the app. See
  [`licenses/sherpa-onnx-LICENSE.txt`](licenses/sherpa-onnx-LICENSE.txt).
- **ONNX Runtime** — MIT — © Microsoft Corporation —
  [microsoft/onnxruntime](https://github.com/microsoft/onnxruntime). The
  `onnxruntime.dll` runtime is redistributed as part of the sherpa-onnx native
  package. See [`licenses/onnxruntime-LICENSE.txt`](licenses/onnxruntime-LICENSE.txt).
- **electron-updater** — MIT — [electron-userland/electron-builder](https://github.com/electron-userland/electron-builder/tree/master/packages/electron-updater).
  Used for background checks and silent installation of GitHub Releases updates.
  See [`licenses/electron-updater-LICENSE.txt`](licenses/electron-updater-LICENSE.txt).
  Its bundled runtime dependencies (builder-util-runtime, fs-extra, js-yaml,
  lazy-val, lodash.escaperegexp, lodash.isequal, semver, tiny-typed-emitter)
  remain under their respective MIT/ISC licenses; the builder-util-runtime
  license is included as
  [`licenses/builder-util-runtime-LICENSE.txt`](licenses/builder-util-runtime-LICENSE.txt).
- Build-time tooling (not shipped in the app's runtime): Vite, esbuild,
  TypeScript, electron-builder, Playwright. Each is used under its own license.

## Dictionary data & APIs

- **Jisho.org** — hover-card dictionary definitions come from the public
  Jisho.org word search endpoint (`https://jisho.org/api/v1/search/words`).
  Jisho is not affiliated with Miyo. Lookups are cached locally, and each word
  card credits "Jisho · JMdict".
- **JMdict** — © Electronic Dictionary Research and Development Group (EDRDG),
  licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
  See [edrdg.org/edrdg/licence.html](https://www.edrdg.org/edrdg/licence.html).
  Jisho.org is built on JMdict and Kanjidic2; Miyo only displays the subset of
  fields returned by the public API.

## Offline kanji data

Kanji details are computed locally from open datasets and bundled with Miyo;
no network request is made to display them. The generated data lives in
[`resources/kanji/`](resources/kanji/), with schema, coverage and rebuild
instructions in [`resources/kanji/README.md`](resources/kanji/README.md).

- **[KanjiVG](https://kanjivg.tagaini.net/)** — stroke-order paths (stroke
  centre-lines, rendered in Miyo's own player) and some component groupings.
  © Ulrich Apel and contributors; licensed
  [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). License text:
  [`licenses/KanjiVG-COPYING.txt`](licenses/KanjiVG-COPYING.txt) and
  [`licenses/CC-BY-SA-3.0.txt`](licenses/CC-BY-SA-3.0.txt). Animated stroke
  renderings are adaptations of this data under the same license.
- **[KANJIDIC2](https://www.edrdg.org/wiki/index.php/KANJIDIC_Project)** —
  readings, meanings, grade, legacy JLPT level and radical. © James William
  Breen / Electronic Dictionary Research and Development Group (EDRDG);
  licensed [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
- **[KRADFILE](https://www.edrdg.org/krad/kradinf.html)** — component
  breakdowns. © Michael Raine, James Breen, EDRDG, James Rose, KanjiCafe.com;
  licensed CC BY-SA 4.0.
- **[JMdict](https://www.edrdg.org/jmdict/j_jmdict.html)** — example words on
  kanji sheets. © James William Breen / EDRDG; licensed CC BY-SA 4.0.

EDRDG license text: [`licenses/EDRDG-LICENCE.txt`](licenses/EDRDG-LICENCE.txt)
and [`licenses/CC-BY-SA-4.0.txt`](licenses/CC-BY-SA-4.0.txt). The same license
files are also shipped next to the data in `resources/kanji/licenses/`.

Notes on interpretation: JLPT labels are mapped from KANJIDIC2's legacy
four-level field to the approximate N-scale (old 1→N1, 2→N2, 3→N4, 4→N5) and
are not official JLPT assignments. Stroke counts follow KanjiVG when stroke
paths are available. Components are shown as a memory aid, not as a claim of
historical etymology. "How to recall" memory hooks are generated on the fly by
the AI provider you configure, not by EDRDG, KanjiVG or any learning service.
Miyo does not include WaniKani, Koohii or other proprietary mnemonic content.

## Local voice models (optional)

Japanese speech is generated entirely on this PC. No model weights are shipped
in the installer; when you choose to install a voice, Miyo downloads the files
listed in the model browser from Hugging Face, verifies each SHA-256 checksum,
and stores them under the app's user-data folder. The voice browser shows the
licence and attribution before installation, and the licence text is saved
alongside the model.

- **Supertonic 3** — © 2026 Suptone Inc. Model weights are released under the
  [BigScience Open RAIL-M License](https://huggingface.co/Supertone/supertonic-3/blob/main/LICENSE)
  (model card: [Supertone/supertonic-3](https://huggingface.co/Supertone/supertonic-3),
  revision `3cadd1ee6394adea1bd021217a0e650ede09a323`). The OpenRAIL-M use-based
  restrictions apply to use of the model and its outputs; review the licence
  before installing. Miyo's int8 build is downloaded from the sherpa-onnx
  conversion at
  [csukuangfj2/sherpa-onnx-supertonic-3-tts-int8-2026-05-11](https://huggingface.co/csukuangfj2/sherpa-onnx-supertonic-3-tts-int8-2026-05-11/),
  revision `cca5a0e6c96e1d2c720986bf7e75fcc81dee3ae4`. Suptone's sample code is
  MIT-licensed; the model weights are not. Miyo is not affiliated with or
  endorsed by Suptone. License texts:
  [`licenses/supertonic-3-OPENRAIL-M.txt`](licenses/supertonic-3-OPENRAIL-M.txt)
  and [`licenses/supertonic-3-code-MIT.txt`](licenses/supertonic-3-code-MIT.txt).
- **sherpa-onnx** — Apache License 2.0 (runtime, bundled with Miyo). See
  [`licenses/sherpa-onnx-LICENSE.txt`](licenses/sherpa-onnx-LICENSE.txt).
- **ONNX Runtime** — MIT (runtime redistributed with sherpa-onnx). See
  [`licenses/onnxruntime-LICENSE.txt`](licenses/onnxruntime-LICENSE.txt).

The voice model is a community conversion for the sherpa-onnx runtime, not an
official Suptone distribution. The model browser's curated catalog may grow as
more properly licensed, Japanese-capable models become available for the
engine; models that cannot be redistributed or installed responsibly are not
listed. Text sent to the local voice engine stays on this PC.

## Optional services

- **Windows OCR** (`Windows.Media.Ocr`) — a built-in Windows feature. Miyo calls
  it locally through a PowerShell helper; no third-party OCR engine is bundled.
- **AI providers (optional)** — Sensei can send passage text to the provider
  and model you configure using your own API key. Built-in choices include
  DeepSeek, OpenAI, OpenRouter, Google Gemini, Groq, Mistral and xAI; custom
  OpenAI-compatible endpoints are also supported. Each provider's own terms and
  privacy policy apply to those requests. No provider SDK, model or API key is
  bundled with Miyo, and Miyo is not affiliated with or endorsed by any of
  these providers.
- **GitHub Releases (updates)** — installed builds use electron-updater to
  check the public GitHub Releases feed and download update packages. GitHub's
  terms and privacy policy apply to those requests; no account or personal
  data is sent by Miyo's update check.

## Evaluation assets

- **Wikipe-tan manga page 2** — © Kasuga (User:Kasuga~commonswiki), licensed
  [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). Included
  unmodified as `docs/evaluation/wikipetan-manga-2.jpg` for the vertical-manga
  OCR check documented in [docs/OCR-EVALUATION.md](docs/OCR-EVALUATION.md) and
  [`scripts/e2e-manga.mjs`](scripts/e2e-manga.mjs). Source:
  [File:Wikipe-tan manga page2.jpg](https://commons.wikimedia.org/wiki/File:Wikipe-tan_manga_page2.jpg).
  Full license text: [`licenses/CC-BY-SA-3.0.txt`](licenses/CC-BY-SA-3.0.txt).
  This image is **not** covered by Miyo's MIT license; its CC BY-SA license
  applies to the image (and any adaptation of it) independently.
- Genshin Impact dialogue screenshots from Game8 were used only for local
  evaluation and are not redistributed in this repository.
