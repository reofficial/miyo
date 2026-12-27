# OCR evaluation — local PP-OCRv6 with Windows OCR fallback

*Miyo 1.5.0 · December 2026*

Miyo reads Japanese with a **bundled PP-OCRv6 (small) local model** running on
ONNX Runtime in a separate worker process. Windows OCR is kept as an automatic
fallback when the local model is unavailable, fails, or finds nothing. No
screenshot leaves the PC and no Windows Japanese language pack is required for
the local engine.

The previous release used only `Windows.Media.Ocr`. It was strong on clean
dialogue, but failed repeatedly on the cases people actually capture: small
game UI, white outlined text over art, stylised titles, dense vertical manga
bubbles and Japanese text with similar-looking kana. The 1.5.0 engine was chosen
after benchmarking 29 labelled images against 8 alternatives; the full research
report, per-item hypotheses, timings and licences are in
[OCR-BENCHMARK.md](OCR-BENCHMARK.md).

## Chosen design

| Part | Choice |
| --- | --- |
| Models | PP-OCRv6 small detection + recognition, bundled in `resources/ocr/` (31.16 MB det+rec) |
| Runtime | `onnxruntime-node` 1.31.1 (CPU), pruned to Windows x64 CPU files; ONNX Runtime DLL isolated from sherpa's voice runtime in an Electron utility process |
| Pre-processing | Existing Miyo pipeline: 2600 px long edge, 6× upscale cap, Lanczos, 5-point RGB unsharp with clamped borders |
| Text layout | Detection boxes ordered into rows; vertical columns right-to-left; then Miyo's geometry cleanup joins wrapped lines, merges vertical fragments and restores punctuation |
| Japanese text | OpenCC `t2jp` + `cn2jp` post-map for the rare Chinese variant (e.g. `时間` → `時間`, `攻擊力` → `攻撃力`); Japanese text is left unchanged |
| Fallback | Windows OCR when local is missing/errors, returns no text, or returns a low-confidence non-Japanese read; `MIYO_OCR_ENGINE=auto\|local\|windows` overrides for tests |
| Integrity | Three model files are SHA-256 verified at runtime; mismatch disables the local engine and falls back to Windows |

No whole-image rotation is used: the detector/recognizer already handles tall
vertical crops, and rotating the whole capture hurt every recommended engine.
The 0°/180° orientation classifier was unnecessary (bit-identical on all 29
items) and is not bundled. Manga OCR 2025 was rejected: it is good on a single
clean speech bubble but hallucinates prose on multi-block inputs, game UI and old
scans. PP-OCRv4 japan was worse on nearly everything; PP-OCRv5 mobile/server and
PP-OCRv6 medium were slower and/or less accurate.

## Results

Micro CER after Miyo preprocessing, layout ordering and cleanup. **CER-P**
strips whitespace and keeps punctuation; **CER-L** also ignores punctuation and
symbols. Lower is better. Numbers are from the research benchmark; the shipped
Node pipeline reproduces the benchmark behaviour on the E2E fixtures.

### Stress fixtures (synthetic; `docs/evaluation/ocr-stress/`)

| Engine | game-outlined | small-ui | manga-vertical | old-scan | stylized-title | mixed-ui | Stress micro |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Windows OCR (previous) | 6.1 / 7.1 | 14.0 / 15.4 | 22.7 / 19.0 | 0.0 / 0.0 | 16.7 / 18.8 | 2.3 / 2.7 | 9.1 / 9.5 |
| PP-OCRv6 small (shipped) | 6.1 / 3.6 | **0.0 / 0.0** | **9.1 / 9.5** | **0.0 / 0.0** | 11.1 / 12.5 | **0.0 / 0.0** | **2.9 / 2.6** |

### Real and vertical images

| Engine | Genshin full (10) | Genshin tight (10) | Wikipe-tan bubbles (2) | Synthetic vertical (1) |
| --- | --- | --- | --- | --- |
| Windows OCR (previous) | 9.1 / 1.9 | 9.1 / 1.5 | 16.0 / 10.9 | **0.0 / 0.0** |
| PP-OCRv6 small (shipped) | **3.0 / 0.0** | **1.3 / 0.5** | **2.0 / 0.0** | 1.6 / 0.0 |

- Genshin screenshots are local-only test material (Game8 guide); none are
  redistributed. Ten 436×220 screenshots were checked both full and tightly
  cropped around the dialogue box.
- Wikipe-tan page 2 is CC BY-SA 3.0 (Kasuga, Wikimedia Commons) and is committed
  unmodified in `docs/evaluation/`.
- The synthetic stress fixtures are generated from the bundled Noto JP fonts and
  committed with ground truth; see
  [`docs/evaluation/ocr-stress/`](evaluation/ocr-stress/).
- The synthetic vertical fixture is the one place Windows still edges out the
  local model: it dropped a comma and a full stop there, while reading every
  character and column in order.

Windows remains useful for old scans and as a safety net, so it was not removed.
The fallback path is exercised in `e2e-ocr` (blank selection), and
`MIYO_OCR_ENGINE=windows node scripts/e2e-ocr.mjs` runs the whole capture test
through Windows OCR.

### Speed and size

| | Windows OCR (previous) | PP-OCRv6 small (shipped) |
| --- | --- | --- |
| Warm latency (p50) | 741 ms | 503 ms (prep + OCR) |
| First use | PowerShell spawn per capture | ~0.3 s worker/model load + first OCR |
| Bundled models | none | 31.16 MB |
| Installed engine | OS feature | pruned `onnxruntime-node` win-x64 CPU (~30 MB), worker + OpenCC |

The worker starts on the first capture; TTS keeps its own sherpa/ONNX Runtime
1.28 instance in the main process, so OCR and voice can be used in either order.
The installer grew from 165.5 MiB (1.4.0) to **200.1 MiB** (209,846,441 bytes);
most of the +34.7 MiB is the models (26.4 MiB compressed), with the pruned CPU
runtime adding 7.8 MiB. Only Windows x64 CPU ONNX Runtime files are shipped.

## What still goes wrong

- **Punctuation and dashes:** `——` can come back as `ー` or `一`, and a comma or
  full stop can occasionally be missed (the synthetic vertical test). Words are
  right; punctuation is approximate. Miyo tidies ASCII `?`/`!` next to Japanese.
- **Clipped glyphs at bubble borders:** in the synthetic manga fixture the first
  `お` is partly covered by the border and is missed by every engine; Paddle also
  read `みろ` as `Aろ`. On the real Wikipe-tan bubble the local engine read all
  columns in right-to-left order with no missing text. Select one speech bubble
  at a time.
- **Full manga pages** remain unreliable for panel/bubble order; Edit text is
  still the escape hatch.
- **Old scans** are better than before (`hito-page12/28` qualitative checks were
  clearly better than Windows or v4/v5), but very small vertical tables and
  damaged print are not promised.
- **Chinese variants:** PP-OCRv6 can occasionally emit a Chinese form for a
  Japanese kanji. The OpenCC map fixes the common cases and the mixed-UI test
  guards against `攻擊`/`时間`; unusual characters can still slip through.
- **Small sample:** 29 labelled images (10 game screenshots, 2 manga bubbles, 6
  synthetic, 1 vertical) plus qualitative old scans. This is enough to replace
  Windows as the default, not enough to claim every font and scan works.

## Tests and fixtures

| Check | What it covers |
| --- | --- |
| `scripts/e2e-ocr.mjs` | Real overlay capture → local engine (`data-ocr-engine="local"`), exact text, hover, edit modal, cancel, blank-selection error and fallback |
| `scripts/e2e-ocr-quality.mjs` | Five stress fixtures captured through the overlay: outlined game text, small UI, stylised title, mixed Latin/Japanese with kanji-variant traps, old scan |
| `scripts/e2e-smallfont.mjs` | 11–18 px Japanese text through the real pipeline |
| `scripts/e2e-vertical.mjs` | Synthetic tategaki: order, wrapped columns, マジ |
| `scripts/e2e-manga.mjs` | Real Wikipe-tan bubble: right-to-left order and key phrases |
| `scripts/e2e-multi.mjs` | Capture on a 200% DPI secondary display |
| `MIYO_OCR_ENGINE=windows node scripts/e2e-ocr.mjs` | Windows OCR fallback path |

## Re-running the benchmark

The research harness, raw predictions and model files live under
`.scratch/ocr-bench/` (untracked). The report lists the scripts; they use a
Python 3.12 virtualenv with RapidOCR 3.10.1, onnxruntime 1.22.0 and torch 2.8.
The shipped Node path is covered by `scripts/e2e-ocr-quality.mjs` and the OCR
E2E tests above.

## Licences and sources

- PP-OCRv6 small det/rec and its dictionary: Apache-2.0, exported and distributed
  by [RapidOCR](https://github.com/RapidAI/RapidOCR) v3.10.0, upstream
  [PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR). Files, URLs and SHA-256
  hashes are in [`resources/ocr/README.md`](../resources/ocr/README.md).
- ONNX Runtime 1.31.1 via `onnxruntime-node`: MIT.
- OpenCC-js: MIT; OpenCC data: Apache-2.0.
- Windows OCR: built-in Windows feature; no third-party bytes are bundled for
  it.
- Manga OCR 2025 (`jzhang533/manga-ocr-base-2025`, Apache-2.0) was evaluated but
  is not bundled.

Full attributions are in [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md) and
[`licenses/`](../licenses/).
