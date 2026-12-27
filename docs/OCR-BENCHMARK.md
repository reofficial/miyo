# Miyo OCR benchmark — Windows OCR vs PP-OCR and Manga OCR 2025

> Research report behind the local OCR engine shipped in Miyo 1.5.0. The benchmark harness and raw artifacts were kept in `.scratch/ocr-bench/` (untracked); the shipped Node pipeline, layout ordering and OCR quality are re-checked by `scripts/e2e-ocr-quality.mjs`, `e2e-ocr.mjs`, `e2e-smallfont.mjs`, `e2e-vertical.mjs` and `e2e-manga.mjs`. Shipped additions after this run: OpenCC Japanese-orthography normalisation for the rare Chinese variant, SHA-256 verification of the three bundled model files, and a utility-process worker around ONNX Runtime 1.31.1.

*2026-12-27 · Windows 11 Pro 26300 · Ryzen 7 5800X3D · 32 GB · CPU-only (RTX 5060 Ti not used) · Python 3.12, RapidOCR 3.10.1, onnxruntime 1.22.0, torch 2.8.0.dev*

**Recommendation (ship):** make **PP-OCRv6 small det + rec** (the PP-OCR pipeline, benchmarked through RapidOCR) the primary Japanese OCR engine, **bundled** with Miyo, and **keep the current Miyo preprocessing** (2600 px long edge, 6× cap, Lanczos, 5-point unsharp — the clamped-border version now in `electron/main.ts`). Add the box-ordering layer below (rows + right-to-left columns); **do not rotate whole images**. Keep the existing **Windows OCR** pipeline as the zero-byte fallback. Do **not** bundle Manga OCR 2025, PP-OCRv4 japan, PP-OCRv5 mobile/server, PP-OCRv6 medium or the hybrids in v1 (v5 mobile is the runner-up if v6 ever has to be pulled, but it is worse on stress/Wikipe and no faster to justify a second model). The 0.59 MB 0°/180° classifier is optional: with it disabled on all 29 items, every hypothesis was **bit-identical**; the lean Node worker's det+rec-only design is validated.

On this corpus PP-OCRv6 small (current prep, normal orientation) cut punctuation-sensitive CER roughly 3–8× on the pain points: stress fixtures 9.1% → **2.9%**, Genshin tight 9.1% → **1.3%**, Wikipe-tan bubbles 16.0% → **2.0%**; lexical CER: stress 9.5% → **2.6%**, Wikipe 10.9% → **0.0%**. It was not better only on the synthetic vertical fixture (Windows 0.0%, v6 1.6% P / 0.0% L — v6 dropped a comma and a full stop). Windows remained best/tied on the old-scan stress text and synthetic vertical.

## Corpus, ground truth and metric

- **Quantitative (29 images):** 10 real Game8 Genshin dialogue shots (`scene-01,02,04,05,06,07,08,09,11,12`, 436×220) as **full** and a fixed dialogue **tight** crop `[8,168,430,216]`; 6 stress fixtures from `.scratch/ocr-stress/` (game-outlined, small-ui, manga-vertical, old-scan, stylized-title, mixed-ui); two Wikipe-tan page-2 bubbles (`crop-p2-topright`, `crop-p2-topmid`); `synthetic-vertical.png`. Ground truth: `docs/OCR-EVALUATION.md` tables, `scripts/e2e-vertical.mjs`, `scripts/e2e-manga.mjs`, `.scratch/ocr-stress/ground-truth.json`; all copied to `.scratch/ocr-bench/gt.json`.
- **Qualitative only (no GT):** Wikipe-tan full page, `hito-page12`/`hito-page28` old vertical scans, `ndl-page05` tiny vertical table (crops in `.scratch/ocr-bench/images/qual/`). No CER is claimed for these.
- **Metric:** micro CER = total Levenshtein edits / total reference characters. **CER-P** (primary) strips all whitespace and keeps punctuation; **CER-L** additionally strips Unicode P*/S* categories. Neither applies NFKC, so fullwidth/ASCII width differences count in CER-P, and expected `——` vs output `ー`/`一` can survive in CER-L (notably `game-outlined` and `stylized-title`). NFKC variants are in `results.json`; all per-item hypotheses are in `results.csv`.
- **Matched baseline:** running Miyo's prep (edge-clamped unsharp, matching `electron/main.ts` in 1.5.0) + `resources/ocr.ps1` **before** `cleanOcrResult` reproduces the lead's raw Windows numbers exactly: game 12.1%, small-ui 17.5%, manga-vertical 90.9%, old-scan 0.0%, stylized 16.7%, mixed-ui 2.3% (CER-P). The benchmark made no repo edits and used the pre-existing Windows cleanup plus the current edge-clamped preparation.
- **Caveat on a fixture:** in `stress/manga-vertical.png` the first glyph `お` is partly covered by the bubble border; every engine misses it. Treat ~1 char as the practical floor for that fixture.
- **Timing:** warm per-image latency = prep + OCR + box ordering; model load/warm-up is reported separately. Windows includes writing a PNG + spawning PowerShell per image. Manga OCR is CPU PyTorch. 3-repetition clean timings are in `speed.json`; see the speed table.

## Results

All RapidOCR rows below use the **same current Miyo preprocessing**, normal orientation, and the box-ordering layer. Manga OCR uses its own 224×224 processor. Windows current = current prep + `cleanOcrResult`; Windows raw = current prep before cleanup. Cells are **CER-P / CER-L**, micro, in %.

### Stress fixtures (supplied by lead)

| engine | game-outlined | small-ui | manga-vertical | old-scan | stylized-title | mixed-ui | stress micro |
|---|---|---|---|---|---|---|---|
| Windows raw (baseline) | 12.1/7.1 | 17.5/15.4 | 90.9/90.5 | 0.0/0.0 | 16.7/18.8 | 2.3/2.7 | 18.2/17.5 |
| Windows current | 6.1/7.1 | 14.0/15.4 | 22.7/19.0 | 0.0/0.0 | 16.7/18.8 | 2.3/2.7 | 9.1/9.5 |
| PP-OCRv4 japan | 9.1/10.7 | 10.5/7.7 | 40.9/28.6 | 19.4/17.1 | 11.1/12.5 | 4.7/5.4 | 13.9/12.2 |
| PP-OCRv5 mobile | 12.1/3.6 | 1.8/0.0 | 18.2/14.3 | 5.6/5.7 | 33.3/37.5 | 2.3/0.0 | 8.6/6.3 |
| PP-OCRv5 server | 15.2/3.6 | 1.8/0.0 | 27.3/19.0 | 2.8/2.9 | 11.1/12.5 | 9.3/8.1 | 9.1/5.8 |
| **PP-OCRv6 small** | 6.1/3.6 | **0.0/0.0** | 9.1/9.5 | **0.0/0.0** | 11.1/12.5 | **0.0/0.0** | **2.9/2.6** |
| PP-OCRv6 medium | 6.1/7.1 | 0.0/0.0 | **4.5/4.8** | 0.0/0.0 | 11.1/12.5 | 0.0/0.0 | 2.4/2.6 |
| Manga OCR 2025 | 87.9/82.1 | 82.5/82.7 | 54.5/52.4 | 50.0/48.6 | 72.2/68.8 | 76.7/75.7 | 72.7/70.4 |

### Real and vertical corpora

| engine | Genshin full (10) | Genshin tight (10) | Wikipe-tan bubbles (2) | synthetic vertical (1) |
|---|---|---|---|---|
| Windows raw | 12.2/1.9 | 12.2/1.5 | 14.0/10.9 | 39.7/40.7 |
| Windows current | 9.1/1.9 | 9.1/1.5 | 16.0/10.9 | **0.0/0.0** |
| PP-OCRv4 japan | 14.3/8.3 | 15.2/9.2 | 56.0/54.3 | 20.6/18.6 |
| PP-OCRv5 mobile | 4.8/0.5 | 4.3/1.0 | 16.0/13.0 | 11.1/5.1 |
| PP-OCRv5 server | 6.5/2.4 | 16.5/13.1 | 12.0/8.7 | 7.9/5.1 |
| **PP-OCRv6 small** | **3.0/0.0** | **1.3/0.5** | **2.0/0.0** | 1.6/0.0 |
| PP-OCRv6 medium | 3.0/0.0 | 3.9/1.9 | 4.0/0.0 | 1.6/0.0 |
| Manga OCR 2025 | 97.0/96.6 | 87.4/81.6 | 8.0/6.5 | 87.3/83.1 |

### Raw examples from the stress fixtures

(` / ` denotes a line break.)

- `game-outlined` (expected `異世界の門が開く——さあ、冒険の始まりだ！ / 冒険者ギルドへようこそ！`): Windows raw `異世界の門が開く一一さあ、冒険の始まりだ！ / 冒険者ギルドへようこそ！`; v6 small current `異世界の門が開く一さあ、冒険の始まりだ！ / 冒険者ギルドへようこそ！` (content right, dash wrong); Manga OCR `電話の間に一人の電話だけど...電話したように`.
- `manga-vertical` (expected `お前の力を見せてみろ / フッ…面白い / かかってこい`; `お` is clipped by the border): Windows raw `フッ面白かかってこ前の力を見せろ`; v6 small current `前の力を見せてAろ / フッ…面白い / かかってこい`; Manga OCR `僕の方を見守ってるファン「面白いかかって」`.
- `mixed-ui`: v6 small **native** gave `HP 120/300攻擊力 +15%装備を強化する / 所持金：12,800 G 残り時間02:45` (Chinese 擊), while **current prep** gave `HP 120/300 攻撃力+15% 装備を強化する / 所持金: 12,800 G 残り時間02:45` — 0.0% CER-P. Native v5-server hybrid produced `残时間`; current prep fixed it.

### Vertical text, reading order and rotation

The 4-item vertical set = stress manga-vertical + 2 Wikipe-tan bubbles + synthetic. Cells = CER-P (CER-L in parentheses); current prep otherwise identical.

| engine | native, normal | current prep, normal | native, 90° CCW | current prep, 90° CCW |
|---|---|---|---|---|
| Windows OCR | 14.1 (10.3) | **9.6 (7.1)** | 99.3 (99.2) | 97.8 (98.4) |
| PP-OCRv4 japan | 28.1 (23.8) | 37.0 (33.3) | 34.1 (33.3) | 37.8 (34.1) |
| PP-OCRv5 mobile | 14.8 (11.1) | 14.1 (9.5) | 16.3 (11.9) | 14.1 (8.7) |
| PP-OCRv5 server | 17.0 (11.9) | 12.6 (8.7) | 20.0 (17.5) | 10.4 (7.1) |
| **PP-OCRv6 small** | 5.9 (3.2) | **3.0 (1.6)** | 10.4 (5.6) | 5.2 (1.6) |
| PP-OCRv6 medium | 13.3 (10.3) | 3.0 (0.8) | 7.4 (4.8) | **2.2 (0.8)** |
| Manga OCR 2025 | 52.6 (50.0) | — | — | — |

- **RapidOCR already rotates** tall detection crops (height/width ≥ 1.5) before recognition. The missing piece was **right-to-left ordering**: RapidOCR's detector sorts boxes top-to-bottom/left-to-right. On v6 small, raw engine order scored 77.3% on stress manga-vertical, 87.0% on the Wikipe bubble and 81.0% on synthetic; after our row/column ordering those became **9.1%, 2.2% and 1.6%**.
- **Whole-image 90° CCW rotation is not needed** for v6 small or v5 mobile; it made v6 small worse (3.0→5.2 on the vertical set). It helped only v6 medium (3.0→2.2, mostly synthetic) and v5 server (12.6→10.4), both of which we do not recommend. Windows is destroyed by rotation (99%+); it already returns vertical columns and Miyo's current cleanup orders them (stress manga raw 90.9% → cleaned 22.7%; synthetic raw 39.7% → 0.0%).
- Manga OCR expects vertical blocks as-is and needs no rotation, but it hallucinates on multi-block and non-manga inputs (see failures).

### Classifier parity check

Running PP-OCRv6 small det+rec with `Global.use_cls=False` produced **identical text on all 29 quantitative items** (0/29 differences) under current prep. The classifier is only a 0°/180° line-orientation check (0.59 MB); it does not help upright inputs and can be omitted. All v6 small numbers above were measured with it enabled, so they carry over unchanged; the speed numbers include it and are therefore slightly conservative. The lean worker's det+rec + external-dictionary path is aligned; validate only the external `ppocrv6_dict.txt` against the embedded dictionary and ONNX Runtime 1.31.1 vs the 1.22.0 used here.

### Preprocessing ablation (native vs current Miyo prep)

The current 2600 px + unsharp prep is not just a Windows requirement; the RapidOCR engines also benefit on small real text:

| config | Genshin tight CER-P/CER-L | stress CER-P/CER-L | vertical-set CER-P |
|---|---|---|---|
| v6 small, native | 4.3/0.0 | 3.8/3.7 | 5.9 |
| v6 small, current prep | **1.3/0.5** | **2.9/2.6** | **3.0** |
| v5 mobile, native | 7.0/3.4 | 7.7/5.8 | 14.8 |
| v5 mobile, current prep | **4.3/1.0** | 8.6/6.3 | 14.1 |
| v6 medium, native | 5.2/2.4 | 7.7/7.9 | 13.3 |
| v6 medium, current prep | **3.9/1.9** | **2.4/2.6** | 3.0 |
| Windows, native | 20.9/14.6 | 13.9/11.1 | 14.1 |
| Windows, current prep | **9.1/1.5** | **9.1/9.5** | **9.6** |

Keep current prep for v6. It fixes punctuation (e.g. Genshin scene-01 ellipsis, scene-12 final `！`), small kana and v6's Chinese variants (mixed-ui native `攻擊力` → prep `攻撃力`; native 4.7% → 0.0%). Native is faster (see speed table) but not worth the accuracy loss. Note RapidOCR internally caps the detector at 2000 px, so the gain is likely mostly sharpening, not the extra 2600 px — worth testing 2000 px + unsharp later.

### Hybrids for Japanese orthography (v6 detector + other recognisers)

| config (current prep) | stress micro | Genshin full | Genshin tight | Wikipe | synthetic | mixed-ui |
|---|---|---|---|---|---|---|
| PP-OCRv6 small (reference) | **2.9/2.6** | 3.0/0.0 | **1.3/0.5** | **2.0/0.0** | **1.6/0.0** | **0.0/0.0** |
| v6 det + v4 japan rec | 7.2/6.9 | 7.4/1.0 | 7.8/2.4 | 20.0/17.4 | 12.7/11.9 | 4.7/2.7 |
| v6 det + v5 mobile rec | 4.8/2.1 | 3.5/0.0 | 3.9/0.0 | 12.0/8.7 | 9.5/3.4 | 2.3/0.0 |
| v6 det + v5 server rec | 7.2/3.7 | 7.8/2.9 | 6.5/1.9 | 10.0/4.3 | 4.8/3.4 | 2.3/0.0 |

v6 with current prep already outputs Japanese orthography on this corpus; enforcing the v4 Japanese dictionary costs large accuracy (Genshin tight 1.3→7.8 P), and v5 recognisers do not recover it. Hybrids are not recommended. The Chinese-variant risk is real: native v6 produced `攻擊力` on mixed-ui, and the v5-server-rec hybrid produced `残时間`; current prep removed both (`攻撃力`, `残り時間`). Stay with v6 small + current prep and monitor for variants rather than switching recognisers.

## Speed, size and install footprint

Clean, sequential pass over 8 representative inputs × 3 reps, no other jobs running. Latency = prep + OCR + ordering; p50 of the 8 per-input medians; range = min–max of those medians. Model load/first call is on a native stress image.

| config | models | cold init (load + first call) | warm p50 ms/image | range |
|---|---|---|---|---|
| Windows OCR current | 0 MB bundled | per-call spawn (no persistent model) | 741 | 550–1232 |
| PP-OCRv6 small + current prep | 31.16 MB (31.75 with cls) | 0.06 s load + 0.73 s first; 0.39 s warm-up | **503** | 296–1118 |
| PP-OCRv6 small native | 31.16 MB (31.75 with cls) | same | 233 | 156–422 |
| PP-OCRv5 mobile + current prep | 22.47 MB | 0.04 s + 0.82 s first; 0.42 s warm-up | 473 | 266–968 |
| PP-OCRv6 medium + current prep | 139.33 MB (incl. cls) | 0.06 s + 2.95 s first; 1.81 s warm-up | 1669 | 799–2519 |
| PP-OCRv4 japan native | 15.08 MB | 0.03 s + 1.21 s first; 0.40 s warm-up | 206 | 152–401 |
| Manga OCR 2025 (PyTorch) | 121.44 MB | 0.17 s load; 0.14 s warm-up | 419 | 146–511 |

- **v6 small current prep (503 ms p50) is faster than current Windows OCR (741 ms p50)**, and current prep adds ~270 ms over native (233 ms). v6 medium (1.67 s) is 3.3× slower; v5 server was ~2.8 s median in the main run. Manga OCR's 419 ms is not the issue — its accuracy/hallucination is. Speed is single-machine and CPU-only; Node/ORT 1.31 may differ, so re-measure in the worker.

- **Installer estimate:** current `release/Miyo-Setup-1.4.0.exe` is **173.5 MB**. Primary models are 31.16 MB det+rec (26.54 MB gzip; 31.75 MB with the optional classifier). For Node, `onnxruntime-node@1.30.0`'s Windows x64 CPU files measure 29.05 MB raw / 10.46 MB gzip; DirectML + dxcompiler + dxil add 38.03 MB raw / 17.92 MB gzip and are unnecessary for CPU inference. Summing measured gzip sizes and assuming NSIS compresses comparably: **expected CPU-only installer ~205–215 MB; ~225–235 MB if DirectML is included** (estimate; verify in electron-builder). Prune non-Windows/other-arch ORT binaries and DirectML: the unpruned `onnxruntime-node` tarball is 113.5 MB across all platforms. The existing sherpa `onnxruntime.dll` (16.97 MB, different version/binding) is not assumed reusable.
- **Bundle, don't download:** primary OCR is core functionality and only 32 MB. Runtime download adds first-use latency/proxy/update/verification failure modes. Bundle + SHA-verify the three v6 files; keep Windows fallback. v6 medium (139 MB) and Manga OCR (121 MB) should not be bundled; if ever offered, make them opt-in downloads (and re-run this benchmark).
- `rapidocr-node` 0.3.4 (Apache-2.0, TypeScript RapidOCR port, uses onnxruntime-node 1.30.0) exists as an implementation reference; it was **not benchmarked**. The measurements here are from RapidOCR 3.10.1/Python and were re-validated on the shipped Node pipeline through the E2E fixtures (`e2e-ocr-quality`, `e2e-ocr`, `e2e-smallfont`, `e2e-vertical`, `e2e-manga`).

## What fails / qualitative findings

- **v6 small remaining errors (current prep):** Genshin full misses leading `…` in scene-01/08, uses ASCII `!`/`?` there, drops `——` in scene-05; tight misses trailing `…` in scene-07 and turns `——` into `ー`; stress `game-outlined`/`stylized-title` get the text but use `一`/`ー` for the dash; Wikipe top-right misses the opening `「` only; synthetic misses only the `。` after ている. Stress manga-vertical: `前の力を見せてAろ` (clipped お; み→A), otherwise exact.
- **Windows current:** Genshin lexical CER 1.5–1.9% (full: background `イ」幻3` in scene-08; tight: `たふん`, stray `/を` in scene-11, dash artifacts), and ellipses/dashes are wrong; small-ui invents `兮`/`嵭`/`肖`; manga-vertical loses お/み/い; stylized-title reads 約東; Wikipe top-right inserts `し. 一` and reads 話 as ノ言; topmid `えっ？`.
- **Other engines:** v4 missed the scene-01 full screenshot entirely and misreads ポーション as ポ一ツョン; v5 mobile misses 星降る in stylized-title and still gets Wikipe 16%; v5 server is inconsistent (Genshin tight 16.5%, Genshin full 6.5%) and ~5× slower than v5 mobile; v6 medium is heavy and worse on real Genshin/Wikipe than small.
- **Manga OCR 2025:** good only on the clean Wikipe bubble + `えっ!?` (8.0% P on the two bubbles), but **hallucinates** on stress (`僕の方を見守ってるファン「面白いかかって」` for manga-vertical), all Genshin tight crops (`実はただガウェイで…`, `電話の間に一人の電話だけど…`), synthetic (generic Japanese prose), full Wikipe page (`あの娘さん`), and old scans (invented sentences). Not suitable as a second engine in v1.
- **Old scans (qualitative, no CER):** v6 small was clearly best on `hito-page12/28`, with useful column text (e.g. `幹人「つま子いか、此大黑樣…とナボレォンの像をじつと見詰め…`); Windows returned fragments (`設ヒをけ一し . し」カし」を` / `」は忠義な家老である。`); v4/v5 mobile returned much sparser fragments; Manga OCR invented unrelated prose (a manager/「マネージャ」 story for hito-page12). On the tiny NDL table, v6 normal mixed columns, while 90° CCW rotation made the table rows more readable — so rotation can help list/table old scans, but normal is better for the mixed vertical set and for v6 small overall. Do not promise old-scan accuracy from this qualitative sample.
- **Full manga page:** v6 reads many bubbles but panel/title order is unreliable (same for Windows and v5); Manga OCR only returned `あの娘さん`. Keep the product guidance: select one bubble; Edit text remains essential.

## Provenance, licences and pinned files

- **Windows OCR:** `Windows.Media.Ocr` (`ja`), OS component; no bundled bytes; Microsoft Windows terms; not redistributable. Requires the Japanese OCR language feature (present on this PC).
- **RapidOCR 3.10.1** — Apache-2.0; wheel `https://files.pythonhosted.org/packages/95/6b/9867b4316ef83931a631470c9a79145a4f1206866085363b012b7bf58c75/rapidocr-3.10.1-py3-none-any.whl`, SHA-256 `2ee479ab844a802aaffb22b8dd3ae05b5a5f73094578cfdd533c16bf8431a31d` (27,292,350 B). Models below are from revision **v3.10.0**; base URL `https://www.modelscope.cn/models/RapidAI/RapidOCR/resolve/v3.10.0/`. All models Apache-2.0 per [RapidOCR's model licence statement](https://rapidai.github.io/RapidOCRDocs/main/model_licenses/); upstream weights © Baidu/PaddleOCR. Runtime ONNX Runtime 1.22.0 is MIT. Full manifest: `.scratch/ocr-bench/models.json`.
- **Manga OCR 2025** `jzhang533/manga-ocr-base-2025` — Apache-2.0, revision `1e64d5beb41ee6bee72c200838ddb93ad541482a`, 121.44 MB total. Base URL `https://huggingface.co/jzhang533/manga-ocr-base-2025/resolve/1e64d5beb41ee6bee72c200838ddb93ad541482a/`: `model.safetensors` 121,337,608 B SHA `6152295c6d796ff92ed024b3ed5a0246a7865568e36d73c64b4bed2a71e4acb0`; `vocab.txt` SHA `344fbb6b8bf18c57839e924e2c9365434697e0227fac00b88bb4899b78aa594d`; `config.json` SHA `8661a5df24966f748b4bc89411b1706f5bc4b90ba6407e5d7656e4397f60b650`; `generation_config.json` SHA `71fcc7798c8f93b289eb97f175e6f6a41e7d4a887a283f4a37beb1dc986d14ee`; `preprocessor_config.json` SHA `df66dd58cabac706e70494a744b79b766960cf153f24aec38ba17afe1083cc04`.

| RapidOCR ONNX file (path under v3.10.0 base) | MB | SHA-256 |
|---|---|---|
| `onnx/PP-OCRv4/det/ch_PP-OCRv4_det_mobile.onnx` | 4.75 | `d2a7720d45a54257208b1e13e36a8479894cb74155a5efe29462512d42f49da9` |
| `onnx/PP-OCRv4/rec/japan_PP-OCRv4_rec_mobile.onnx` | 9.75 | `e1075a67dba758ecfc7ebc78a10ae61c95ac8fb66a9c86fab5541e33f085cb7a` |
| `onnx/PP-OCRv4/cls/ch_ppocr_mobile_v2.0_cls_mobile.onnx` | 0.59 | `e47acedf663230f8863ff1ab0e64dd2d82b838fceb5957146dab185a89d6215c` |
| `onnx/PP-OCRv5/det/ch_PP-OCRv5_det_mobile.onnx` | 4.82 | `4d97c44a20d30a81aad087d6a396b08f786c4635742afc391f6621f5c6ae78ae` |
| `onnx/PP-OCRv5/rec/ch_PP-OCRv5_rec_mobile.onnx` | 16.63 | `5825fc7ebf84ae7a412be049820b4d86d77620f204a041697b0494669b1742c5` |
| `onnx/PP-OCRv5/cls/ch_PP-LCNet_x0_25_textline_ori_cls_mobile.onnx` | 1.02 | `54379ae5174d026780215fc748a7f31910dee36818e63d49e17dc598ecc82df7` |
| `onnx/PP-OCRv5/det/ch_PP-OCRv5_det_server.onnx` | 88.12 | `0f8846b1d4bba223a2a2f9d9b44022fbc22cc019051a602b41a7fda9667e4cad` |
| `onnx/PP-OCRv5/rec/ch_PP-OCRv5_rec_server.onnx` | 84.58 | `e09385400eaaaef34ceff54aeb7c4f0f1fe014c27fa8b9905d4709b65746562a` |
| `onnx/PP-OCRv5/cls/ch_PP-LCNet_x1_0_textline_ori_cls_server.onnx` | 6.78 | `7d3c02ef6c7da8ae08b4347cc7695b2081aae68c325d64375724ecf39c99e743` |
| `onnx/PP-OCRv6/det/PP-OCRv6_det_small.onnx` | 9.93 | `090f04abcd9d9a7498bc4ebf677e4cb9bdce1fe4197ddb7e529f1ef44e1ff94f` |
| `onnx/PP-OCRv6/rec/PP-OCRv6_rec_small.onnx` | 21.23 | `6f327246b50388f3c176ae304bd95767ea6dc0c9ae92153ef8cbe210b3c14884` |
| `onnx/PP-OCRv6/det/PP-OCRv6_det_medium.onnx` | 62.12 | `92078b7355007ccfffcd4c8cd441a3afd4538904d06881b29a155e1e679907c2` |
| `onnx/PP-OCRv6/rec/PP-OCRv6_rec_medium.onnx` | 76.63 | `eef444829dbbe18d7fea59a3f6eb75647518d2b3a9568d27c92e42940204894b` |

Engine totals: v4 japan 15.08 MB; v5 mobile 22.47 MB; v5 server 179.47 MB; v6 small **31.16 MB det+rec** (31.75 MB with the optional classifier); v6 medium 139.33 MB; hybrids 20.27 / 27.58 / 101.28 MB. Manga OCR 121.44 MB (PyTorch checkpoint; ONNX export not benchmarked; speed above is PyTorch CPU). Model hashes were verified against `default_models.yaml` after download. Licences: models Apache-2.0; RapidOCR Apache-2.0; ONNX Runtime MIT; Manga OCR Apache-2.0; Windows OCR proprietary. Add PaddleOCR/RapidOCR attribution + Apache-2.0 text to `THIRD_PARTY_NOTICES.md`; Windows OCR is already listed as a built-in OS feature.

## Implementation notes for Miyo / Electron

1. **Input/prep:** keep `prepareImageForOcr` exactly (2600 long edge, 6× cap, Lanczos, 5-point RGB unsharp). Feed RGB to v6 small. Do not rotate the whole image. RapidOCR preprocesses internally: detector min side→736 px, max side≤2000 px, 32-px aligned, RGB mean/std 0.5, DBNet `thresh=0.3`, `box_thresh=0.5`, `unclip_ratio=1.6`, dilation; recognition resizes crops to **height 48**, dynamic width, batch 6. Detector max-side 2000 means current 2600 prep is partly downscaled; if optimizing, test 2000 px + unsharp (not measured here).
2. **ONNX models:** v6 det/rec accept dynamic NCHW (rec height 48, width dynamic); v6 rec is CTC with **18,710 classes and a dictionary embedded in ONNX metadata** (no external tokenizer/dict needed). v5 rec: 18,385 classes; v4 japan rec: 4,401 classes. Detector is DBNet; classifier is **only 0°/180°** (v4 cls 48×192; v5 cls 80×160; threshold 0.9) — it does not rotate vertical columns. Det+rec without it was **bit-identical on all 29 items**, so the 0.59 MB classifier can be omitted. Vertical crops are handled by RapidOCR's `get_rotate_crop_image`: tall boxes (h/w≥1.5) are rotated 90° before recognition. No whole-image rotation was needed; for a future table/list mode, optionally try CCW rotation when the selection is a vertical list (helpful on `ndl05-right`, hurt the mixed vertical set).
3. **Ordering layer (required):** RapidOCR returns boxes sorted y-then-x (left-to-right). We added ~80 lines in `benchlib.py`: group boxes into rows (vertical overlap ≥50% of the smaller height, sort lines top-down, boxes left-right) and, when vertical boxes dominate, group into columns by x-overlap and sort columns right-to-left, boxes top-down. Concatenate lines/columns without adding spaces. The shipped `electron/ocr-pipeline.cjs` implements the same row grouping and right-to-left column sort; the existing geometry cleanup then joins soft-wrapped lines, restores punctuation and preserves vertical blocks. Without ordering, v6 vertical CER-P is 77–87%; after it, 2–9%.
4. **Base64 / cleanup differences:** none of v4/v5/v6 requires base64. All accept RGB pixels; pass a buffer/nativeImage or temp PNG, not base64 (base64 adds ~33% and encode/decode time). Base64 only matters if a JSON bridge demands it. Cleanup differences are family-level: Windows needs `cleanOcrResult` geometry merging; PP-OCR needs the row/RTL ordering + joining; Manga OCR returns a single string with no boxes/scores. `mixed-ui` shows a recognizer difference, not a base64/cleanup one: native v6 emitted `攻擊力`, current prep emitted `攻撃力`; v4 japan rec hybrid avoids that but loses overall accuracy.
5. **Node/runtime:** benchmark used RapidOCR 3.10.1 Python + onnxruntime 1.22.0; Miyo 1.5.0 ships a lean Node worker (PP-OCR-style det/rec in `electron/ocr-pipeline.cjs`, ONNX Runtime 1.31.1 via `onnxruntime-node`, utility process) and `rapidocr-node` 0.3.4 (Apache-2.0; not benchmarked) was another reference. The shipped external `ppocrv6_dict.txt` was verified byte-for-byte equal to the model's embedded `character` metadata (18,708 entries), and the detection/recognition ports reproduce the benchmark outputs on the shipped E2E fixtures. The det+rec-only (no classifier) path was bit-identical to the classifier-enabled results on all 29 items, so the lean worker is aligned on that point. Remaining from this benchmark: clock-level parity between ONNX Runtime 1.31.1 (shipped) and 1.22.0 (benchmark), plus real-corpus coverage beyond the 29 images. Use CPU EP, x64; Miyo prunes non-Windows/other-arch ORT binaries and DirectML, bundles models under `resources/ocr/` with runtime SHA-256 verification, and records their hashes in `resources/ocr/README.md` and the release checksums.
6. **Fallback & confidence:** run v6 small first; if the result is empty or line scores are low (validate threshold in the TS port), run the existing Windows OCR fallback. Windows remains useful for old scans, synthetic vertical, and as a safety net; it requires the Japanese OCR feature. Manga OCR has no confidence output and should not be a fallback. Preserve the manual **Edit text** path.
7. **Risks to track:** (a) v6 rec can emit Chinese variants (native `攻擊力`); current prep fixed this here, but monitor and consider a conservative Japanese-orthography post-map or a targeted re-run, not a full v4/v5 hybrid. (b) Clipped glyphs at bubble edges remain (`お` in stress manga; `み→A`); selection guidance and Edit text stay important. (c) 10 Genshin + 2 Wikipe bubbles + 6 synthetic fixtures is a small, partly synthetic sample; verify on more real manga/UI before removing Windows. (d) ONNX Runtime native packaging / Electron N-API and CPU latency: first call ~0.7 s, warm p50 **0.50 s** with current prep (0.23 s native; Windows current 0.74 s); current prep adds ~0.27 s. (e) Installer size and Apache-2.0 notices. (f) Whole-image 2600 px prep is tuned for Windows; current prep helped v6 here but re-test after any prep change.

## Artifacts and reproduction

Everything this benchmark produced is under `.scratch/ocr-bench/` (untracked). **This benchmark did not edit repo source, `package.json`, or git**; the local-OCR integration (`electron/ocr-local.ts`, `ocr-pipeline.cjs`, `ocr-worker.ts`, `resources/ocr/`, `licenses/`, etc.) was added alongside it and follows the recommendation above. The few parity notes are in note 5.

- `README.md` — environment, run order, caveats. `gt.json`, `qualitative.json` — ground truth and qualitative corpus.
- `benchlib.py`, `rapid_configs.py`, `run_windows.py`, `run_rapid.py`, `run_mocr.py`, `run_qual.py`, `run_speed.py`, `run_v6_nocls.py`, `summarize.py`, `model_metadata.py`; `cleanup.cjs` (bundled real `electron/ocr.ts`) + `clean_batch.cjs`.
- `raw/` — all raw predictions, boxes, timings (Windows, RapidOCR variants/modes, Manga OCR, qual); `results.csv`, `results.json`, `all_aggregates.md`, `speed.json`, `models.json`, `models/` (downloaded ONNX + Manga checkpoint), `logs/`, `images/` (tight/qual/prepared).
- Re-run: `python .scratch/ocr-bench/run_windows.py`; `python .scratch/ocr-bench/run_rapid.py`; `python .scratch/ocr-bench/run_mocr.py`; `python .scratch/ocr-bench/run_qual.py`; `python .scratch/ocr-bench/run_v6_nocls.py`; `python .scratch/ocr-bench/summarize.py`; `python .scratch/ocr-bench/run_speed.py` (using `.scratch/ocr-bench/venv/Scripts/python.exe`).
- This report: `.scratch/ocr-benchmark-report.md`. Tesseract.js was not re-run; `docs/OCR-EVALUATION.md` already found it non-competitive, and it was out of scope once Manga OCR was measured. Genshin screenshots remain local only (not redistributed); Wikipe-tan page 2 is CC BY-SA 3.0 as documented.
