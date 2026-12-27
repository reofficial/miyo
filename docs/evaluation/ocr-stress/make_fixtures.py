from PIL import Image, ImageDraw, ImageFont, ImageFilter
import os, json, random

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", ".."))
OUT = HERE
os.makedirs(OUT, exist_ok=True)
FONT = os.path.join(ROOT, "src", "renderer", "fonts", "NotoSansJP-VF.ttf")
FONT_SERIF = os.path.join(ROOT, "src", "renderer", "fonts", "NotoSerifJP-VF.ttf")

def font(size, serif=False):
    try:
        return ImageFont.truetype(FONT_SERIF if serif else FONT, size)
    except Exception:
        return ImageFont.truetype(r"C:\Windows\Fonts\YuGothB.ttc", size)

def outlined_text(draw, xy, text, fnt, fill=(255,255,255,255), stroke=(10,10,10,255), sw=3):
    draw.text(xy, text, font=fnt, fill=fill, stroke_width=sw, stroke_fill=stroke)

gt = {}

# 1) Game dialogue: white outlined text over busy colourful background, small.
w, h = 660, 170
im = Image.new("RGB", (w, h), (22, 30, 50))
d = ImageDraw.Draw(im, "RGBA")
random.seed(1)
for i in range(30):
    x, y = random.randint(0, w), random.randint(0, h)
    r = random.randint(20, 90)
    d.ellipse((x-r, y-r, x+r, y+r), fill=(random.randint(20,120), random.randint(40,110), random.randint(60,160), 90))
for i in range(8):
    d.polygon([(random.randint(0,w), random.randint(0,h)) for _ in range(3)], fill=(random.randint(60,180), random.randint(60,150), random.randint(80,200), 80))
for yy in range(h-70, h):
    a = int(150 * (yy-(h-70))/70)
    d.rectangle((0, yy, w, yy+1), fill=(8, 10, 18, a))
outlined_text(d, (16, h-66), "異世界の門が開く——さあ、冒険の始まりだ！", font(24), sw=3)
outlined_text(d, (18, h-30), "冒険者ギルドへようこそ！", font(20), fill=(255, 236, 150, 255), sw=3)
im.save(os.path.join(OUT, "game-outlined.png"))
gt["game-outlined.png"] = ["異世界の門が開く——さあ、冒険の始まりだ！", "冒険者ギルドへようこそ！"]

# 2) Small UI text, low contrast, 11-13px on dark panel.
w, h = 480, 120
im = Image.new("RGB", (w, h), (18, 22, 30))
d = ImageDraw.Draw(im, "RGBA")
d.rounded_rectangle((8, 8, w-8, h-8), radius=12, fill=(32, 38, 50, 255), outline=(90, 100, 120, 255), width=1)
d.text((22, 20), "クエスト達成！報酬を受け取りますか？", font=font(19), fill=(255, 215, 110))
d.text((22, 52), "※受け取らない場合、24時間後に消滅します。", font=font(13), fill=(190, 195, 205))
d.text((22, 78), "推奨レベル 35  報酬 4500 ゴールド", font=font(14), fill=(150, 210, 255))
im.save(os.path.join(OUT, "small-ui.png"))
gt["small-ui.png"] = ["クエスト達成！報酬を受け取りますか？", "※受け取らない場合、24時間後に消滅します。", "推奨レベル 35 報酬 4500 ゴールド"]

# 3) Manga bubble: vertical Japanese, right-to-left, on noisy art, thick bubble border.
w, h = 420, 320
random.seed(2)
im = Image.new("RGB", (w, h), (190, 190, 188))
d = ImageDraw.Draw(im, "RGBA")
for i in range(80):
    x0, y0 = random.randint(0, w), random.randint(0, h)
    x1, y1 = x0 + random.randint(-80, 80), y0 + random.randint(-60, 60)
    d.line((x0, y0, x1, y1), fill=(random.randint(80, 170),)*3 + (110,), width=random.randint(1, 4))
d.ellipse((20, 10, 400, 310), fill=(250, 250, 248, 255), outline=(20, 20, 20, 255), width=5)
cols = ["お前の力を見せてみろ", "フッ…面白い", "かかってこい"]
x = 356
for col in cols:
    y = 42
    for ch in col:
        f = font(18, serif=True) if ch == "…" else font(20, serif=True)
        d.text((x-14, y), ch, font=f, fill=(15, 15, 15))
        y += 12 if ch == "…" else 26
    x -= 52
im.save(os.path.join(OUT, "manga-vertical.png"))
gt["manga-vertical.png"] = ["お前の力を見せてみろ", "フッ…面白い", "かかってこい"]

# 4) Old scan style: blur, noise, low contrast, serif.
w, h = 520, 150
im = Image.new("RGB", (w, h), (238, 232, 214))
d = ImageDraw.Draw(im)
d.text((18, 20), "第一話　放課後の待ち合わせ", font=font(28, serif=True), fill=(38, 32, 26))
d.text((18, 66), "彼女は駅前のカフェで友達と待ち合わせをしている。", font=font(20, serif=True), fill=(52, 46, 40))
im = im.filter(ImageFilter.GaussianBlur(0.8))
px = im.load()
random.seed(3)
for y in range(h):
    for x in range(w):
        n = random.randint(-14, 14)
        px[x, y] = tuple(max(0, min(255, px[x, y][c] + n)) for c in range(3))
im.save(os.path.join(OUT, "old-scan.png"))
gt["old-scan.png"] = ["第一話　放課後の待ち合わせ", "彼女は駅前のカフェで友達と待ち合わせをしている。"]

# 5) Stylized/italic/glowing game title.
w, h = 520, 140
im = Image.new("RGB", (w, h), (34, 16, 40))
d = ImageDraw.Draw(im, "RGBA")
for yy in range(h):
    d.rectangle((0, yy, w, yy+1), fill=(30+yy//8, 16+yy//20, 44+yy//6, 255))
glow = Image.new("RGBA", (w, h), (0,0,0,0))
gd = ImageDraw.Draw(glow)
gd.text((36, 32), "星降る夜の約束", font=font(40), fill=(255, 210, 120, 255), stroke_width=2, stroke_fill=(255, 120, 40, 255))
glow = glow.filter(ImageFilter.GaussianBlur(6))
im = Image.alpha_composite(im.convert("RGBA"), glow).convert("RGB")
d = ImageDraw.Draw(im)
d.text((36, 32), "星降る夜の約束", font=font(40), fill=(255, 245, 210), stroke_width=2, stroke_fill=(120, 30, 20))
d.text((40, 92), "― 限定イベント開催中 ―", font=font(18), fill=(255, 220, 160))
im.save(os.path.join(OUT, "stylized-title.png"))
gt["stylized-title.png"] = ["星降る夜の約束", "― 限定イベント開催中 ―"]

# 6) Mixed English/numbers/Japanese UI line, tiny.
w, h = 460, 80
im = Image.new("RGB", (w, h), (245, 246, 248))
d = ImageDraw.Draw(im)
d.text((14, 18), "HP 120/300  攻撃力 +15%  装備を強化する", font=font(17), fill=(30, 35, 45))
d.text((14, 46), "所持金: 12,800 G  残り時間 02:45", font=font(14), fill=(70, 80, 95))
im.save(os.path.join(OUT, "mixed-ui.png"))
gt["mixed-ui.png"] = ["HP 120/300 攻撃力 +15% 装備を強化する", "所持金: 12,800 G 残り時間 02:45"]

with open(os.path.join(OUT, "ground-truth.json"), "w", encoding="utf-8") as f:
    json.dump(gt, f, ensure_ascii=False, indent=2)
print("wrote", len(gt), "fixtures to", OUT)
