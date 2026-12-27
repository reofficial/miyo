# Synthetic OCR stress set

Six small images that reproduce the failures users hit with Windows OCR: white
outlined text over a busy game background, 13–19 px UI text, a dense vertical
manga bubble, a noisy old scan, a glowing title and mixed Latin/Japanese UI.

They are generated locally with Pillow and the bundled Noto Sans/Serif JP fonts
(SIL OFL 1.1); no copyrighted screenshots are included. `ground-truth.json`
contains the intended lines, and `make_fixtures.py` regenerates the images.

| Fixture | What it stresses | Expected lines |
| --- | --- | --- |
| `game-outlined.png` | game dialogue, white text + dark outline over art | 異世界の門が開く——さあ、冒険の始まりだ！ / 冒険者ギルドへようこそ！ |
| `small-ui.png` | 13–19 px UI text, low contrast, mixed width | クエスト達成！報酬を受け取りますか？ / ※受け取らない場合、24時間後に消滅します。 / 推奨レベル 35 報酬 4500 ゴールド |
| `manga-vertical.png` | vertical columns right-to-left, text near bubble border | お前の力を見せてみろ / フッ…面白い / かかってこい |
| `old-scan.png` | blur, paper tint and noise | 第一話　放課後の待ち合わせ / 彼女は駅前のカフェで友達と待ち合わせをしている。 |
| `stylized-title.png` | glow, outline, display lettering | 星降る夜の約束 / ― 限定イベント開催中 ― |
| `mixed-ui.png` | small Latin/numbers + Japanese; Chinese variant traps | HP 120/300 攻撃力 +15% 装備を強化する / 所持金: 12,800 G 残り時間 02:45 |

`scripts/e2e-ocr-quality.mjs` captures five of these through Miyo's overlay
(the real capture → OCR → layout path) and checks the phrases users would
notice. The manga bubble is covered by the real-manga test (`e2e-manga.mjs`) and
the benchmark; the difficult border-adjacent first column is a known limit.
