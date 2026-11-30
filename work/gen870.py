import os, sys
from PIL import Image

OUT = '/workspace/work/rev870/assets/www/assets/images'
os.makedirs(OUT, exist_ok=True)

K = 1.25      # 文字相对原生字号的倍率（沿用 3.8.69）
SHIFT = 3     # 静态整体下移
F = float(sys.argv[1]) if len(sys.argv) > 1 else 1.06   # 按压态整体放大倍率


def load(p):
    return Image.open(p).convert('RGBA')


def rs(im, w, h):
    return im.resize((max(1, int(round(w))), max(1, int(round(h)))), Image.LANCZOS)


# ---------- 静态：78x85（与 3.8.69 相同） ----------
s = 59 / 85.0
icon = rs(load('/workspace/work/split_背包_图标.png'), 85 * s, 87 * s)
text = rs(load('/workspace/work/split_背包_文字.png'), 49 * s * K, 30 * s * K)
content_h = (184 - 79) * s
oy = round((85 - content_h) / 2 + SHIFT)
ox = round((78 - icon.width) / 2)
tx = ox + (90.5 - 48) * s - text.width / 2
ty = oy + (184 - 15 * K - 79) * s - text.height / 2
static = Image.new('RGBA', (78, 85), (0, 0, 0, 0))
static.alpha_composite(icon, (ox, oy))
static.alpha_composite(text, (round(tx), round(ty)))
static.save(f'{OUT}/288535618.webp', format='WEBP', lossless=True, quality=100, method=6)

# ---------- 按压：97x97，整体放大 F ----------
s2 = 83 / 123.0 * F          # 相对原生的缩放
base = rs(load('/workspace/work/按下_图标+底板.png'), 140 * s2, 138 * s2)
text2 = rs(load('/workspace/work/split_背包_文字.png'), 49 * s2 * K, 30 * s2 * K)

ox2 = round(48.5 - 70.5 * s2)          # 底板水平居中
oy2 = round(85 - 117 * s2)             # 底板底边保持在 y=85
tx2 = ox2 + (69.5 * s2) - text2.width / 2
ty2 = oy2 + ((130 - 15 * K) * s2) - text2.height / 2

pressed = Image.new('RGBA', (97, 97), (0, 0, 0, 0))
pressed.alpha_composite(base, (ox2, oy2))
pressed.alpha_composite(text2, (round(tx2), round(ty2)))
pressed.save(f'{OUT}/1266381458.webp', format='WEBP', lossless=True, quality=100, method=6)
print(f'F={F} base={base.size}@{ox2,oy2} text={text2.size}@{round(tx2),round(ty2)}')
