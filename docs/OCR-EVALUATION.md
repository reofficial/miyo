# OCR evaluation — real game and manga images

This note records how Miyo's OCR pipeline was checked against Japanese text that
was **not** designed for OCR: in-game dialogue screenshots and vertical manga.
Evaluation was run on 2026-12-26 on Windows 11 with the Japanese OCR language
feature, 1920×1080 primary display at 100% scale, using the built app.

The pipeline under test was: crop → upscale toward a 2600 px long edge → RGB
5-point unsharp mask → Windows.Media.Ocr (`ja`) → geometry-aware cleanup
(including vertical-column detection and right-to-left ordering).

The Genshin Impact screenshots are **not redistributed in this repository**
(they belong to their respective rights holders; see the source link below).
The CC BY-SA manga page is included unmodified in
[`docs/evaluation/`](evaluation/) for reproducibility. The synthetic vertical
test in [`scripts/e2e-vertical.mjs`](../scripts/e2e-vertical.mjs) needs no
third-party images at all.

## 1. Genshin Impact Japanese dialogue

Ten in-game dialogue screenshots were taken from Game8's Japanese guide for the
"Promo-Ad-Venture" event ([game8.jp/genshin/668555](https://game8.jp/genshin/668555)).
The images are small (436×220) and have white Japanese text over a dark gradient
overlay on a colorful scene. Both full screenshots and tighter crops around the
dialogue box were tried.

| # | Expected dialogue | What Miyo read | Notes |
| --- | --- | --- | --- |
| 1 | …そんなポーションで大丈夫？ | ・・・そんなポーションで大丈夫？ | Correct words; ellipsis becomes ・・ |
| 2 | 問題ありません！たぶん… | 問題ありません！たぶん・・ | Correct; trailing ellipsis shortened |
| 3 | ううっ…昨日は夜遅くまで復習していたので、ちゃんと休めていなかったみたいです… | ううっ・・・昨日は夜遅くまで復習していたので、ちゃんと休めていなかったみたいです・・ | Correct words; ellipsis shortened |
| 4 | ははっ——よくあることだ。 | ははっーよくあることだ。 / ははっよくあることだ。 | Long dash shortened or dropped, depending on the crop |
| 5 | こういうことは、モンド中で起きている。君の身にも起こり得るかもしれないね。 | Exact | |
| 6 | だが、君が人生最大の決断をするなら話は別だ… | だが、君が人生最大の決断をするなら話は別だ・・ | Correct words |
| 7 | …そんなポーションで大丈夫？ | ・・・そんなポーションで大丈夫？ | Full screenshot also picked up `イ」幻3` from the background; a tight crop was clean |
| 8 | 一番良いポーションをお願いします！ | Exact | |
| 9 | さあ、全部綺麗にお掃除しますよ！ | Exact | |
| 10 | 疲労にサヨナラして、本来の自分を取り戻そう！西風騎士団の専売特許、安全安心の錬金ポーション！ | Exact | Two-line dialogue |

**Takeaway:** all ten dialogue lines were recovered with the correct words.
The remaining errors were punctuation-width related (ellipses and long dashes
shortened to `・・` / `ー`) and one noisy background prefix when the selection
included non-text art. Selecting tightly around the dialogue box matters.

## 2. Vertical Japanese (manga / tategaki)

### Synthetic tategaki — automated

[`scripts/e2e-vertical.mjs`](../scripts/e2e-vertical.mjs) renders right-to-left
vertical text in a test window (using the bundled-style Noto Serif JP font),
screens it, drags a selection around it, and checks the OCR result. It contains:

- a one-column bubble: 今日はとてもいい天気ですね。
- a one-column bubble: ちょっと待って、それマジ？
- a wrapped two-column bubble: 彼女は駅前のカフェで友達と待ち合わせをしている。
- a left-hand caption: 第一話　放課後の待ち合わせ

Result (Windows OCR lines are tall columns with words ordered top-to-bottom):

```text
今日はとてもいい天気ですね。

ちょっと待って、それマジ？

彼女は駅前のカフェで友達と待ち合わせをしている。

第一話放課麦の待ち合わせ
```

- Right-to-left column order is correct for all four blocks.
- The three speech-bubble lines are correct, including マジ and 待ち合わせ.
- Windows OCR split the caption into two overlapping lines (and read 後 as
  彳/麦 in the process). Miyo merges overlapping same-column lines, eliminating
  the duplicated glyph and the scrambled order; the caption still ends up with
  one wrong kanji. This is an OCR-engine limitation, not an ordering bug.

### Real manga — Wikipe-tan manga page 2

A modern manga page from Wikimedia Commons was used for a real-world vertical
check: [Wikipe-tan manga page 2](https://commons.wikimedia.org/wiki/File:Wikipe-tan_manga_page2.jpg)
by Kasuga (User:Kasuga~commonswiki), licensed
[CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). The page is
540×720, has multiple speech bubbles, artwork and a title. It is included
unmodified as [`docs/evaluation/wikipetan-manga-2.jpg`](evaluation/wikipetan-manga-2.jpg)
(see [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md)); the automated check is
[`scripts/e2e-manga.mjs`](../scripts/e2e-manga.mjs).

<p align="center">
  <img src="evaluation/wikipetan-manga-2.jpg" alt="Wikipe-tan manga page 2, a vertical-text manga page" width="300" />
</p>

*Wikipe-tan manga page 2 by Kasuga (User:Kasuga~commonswiki), CC BY-SA 3.0,
via Wikimedia Commons. Unmodified.*

- **Whole page selected:** output was noisy and bubble order was not reliable
  (panels, title, art and bubbles interleave). This is not the intended
  workflow for manga.
- **Top-right speech bubble selected** (a six-column bubble):
  - Expected: あーあ せっかくここから「みんな知ってるけど名前は知らない物」の話がふくらむとこだったのにさあ
  - Miyo read: あーあせつかくここから第、.,.『みんな知ってるけど名前は知らない物」のノ言がふくらむとこだったのにさあ
  - The columns were assembled right-to-left in the right order. Errors were
    small-kana (`っ` → `つ`), `話` → `ノ言`, and stray noise from the bubble
    edge/art. The gist remained readable.
- **Small top-middle bubble selected:** `えっ!?` came back as `えつ` (small っ
  and punctuation dropped).
- **Old scanned manga** (public-domain NDL scans on Commons, small type with
  furigana) performed poorly and slowly; that is beyond what Windows OCR can
  reliably read.

**Takeaway:** Miyo detects tall vertical columns, reads them top-to-bottom,
groups wrapped columns, orders blocks right-to-left and separates caption-like
gaps. For manga, **select one speech bubble at a time**. Stylised lettering,
small kana and very small print can still be misread; **Edit text** shows the
original crop and lets you fix the result.

## Alternatives evaluated

Two open-source engines were tested as potential additions for manga:

- **Tesseract.js with `jpn_vert`** (v7, WASM). With `SINGLE_BLOCK_VERT_TEXT`
  page-segmentation mode it read the synthetic vertical text well, but skipped a
  speech bubble and misread マジ; on the real manga page it returned mostly
  garbage or empty output. Not shipped.
- **Manga OCR 2025 ONNX** (`jzhang533/manga-ocr-base-2025`, Apache-2.0; ~140 MB
  encoder+decoder, plus ONNX Runtime). It handles single text blocks well —
  e.g. it read `えっ!?` cleanly — but needs tightly cropped single bubbles and
  hallucinated on multi-bubble or full-page inputs. Bundling it would add a
  large model and a second OCR stack for a modest gain over the current
  Windows OCR pipeline. Deferred rather than shipped in 1.0.

If you have a game or manga page that Miyo struggles with, the most useful
workaround today is a tight selection + **Edit text**. The test scripts make it
easy to add new fixtures when tuning the pipeline.
