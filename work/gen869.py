import os
from PIL import Image

OUT = '/workspace/work/rev869/assets/www/assets/images'
os.makedirs(OUT, exist_ok=True)

K = 1.25          # 文字放大倍率（大一号）
SHIFT = 3         # 整体下移（目标画布像素）


def load(p):
    return Image.open(p).convert('RGBA')


def rs(im, w, h):
    return im.resize((max(1, int(round(w))), max(1, int(round(h)))), Image.LANCZOS)


# ---------- 静态：78x85 ----------
# 图层原生位置（180 画布）：图标(85x87)@(48,79)，文字(49x30)@(66,154)
# 文字底边锚定，放大后向上生长；整体内容居中后下移 SHIFT
s = 59 / 85.0
icon = rs(load('/workspace/work/split_背包_图标.png'), 85 * s, 87 * s)      # 59x60
text = rs(load('/workspace/work/split_背包_文字.png'), 49 * s * K, 30 * s * K)  # 39x24

# 内容高度沿用原排版（文字底边不动）：icon 顶 79 -> 文字底 184
content_h = (184 - 79) * s
oy = round((85 - content_h) / 2 + SHIFT)
ox = round((78 - icon.width) / 2)

# 文字中心：x 不变 90.5；y 为新文字块中心（底边 184，高 30*K -> 中心 184-15*K）
tx = ox + (90.5 - 48) * s - text.width / 2
ty = oy + (184 - 15 * K - 79) * s - text.height / 2

static = Image.new('RGBA', (78, 85), (0, 0, 0, 0))
static.alpha_composite(icon, (ox, oy))
static.alpha_composite(text, (round(tx), round(ty)))
static.save(f'{OUT}/288535618.webp', format='WEBP', lossless=True, quality=100, method=6)
print('static icon', icon.size, '@', (ox, oy), 'text', text.size, '@', (round(tx), round(ty)))

# ---------- 按压：97x97 ----------
# 图标+底板 140x138；文字(49x30)@(45,100)，底边 130 锚定放大
s2 = 83 / 123.0
base = rs(load('/workspace/work/按下_图标+底板.png'), 140 * s2, 138 * s2)   # 94x93
text2 = rs(load('/workspace/work/split_背包_文字.png'), 49 * s2 * K, 30 * s2 * K)  # 38x23

ox2 = round((97 - base.width) / 2)
oy2 = round(85 - 117 * s2)          # 底板底边对齐 82 + SHIFT
tx2 = ox2 + (69.5 * s2) - text2.width / 2
ty2 = oy2 + (130 - 15 * K) * s2 - text2.height / 2

pressed = Image.new('RGBA', (97, 97), (0, 0, 0, 0))
pressed.alpha_composite(base, (ox2, oy2))
pressed.alpha_composite(text2, (round(tx2), round(ty2)))
pressed.save(f'{OUT}/1266381458.webp', format='WEBP', lossless=True, quality=100, method=6)
print('pressed base', base.size, '@', (ox2, oy2), 'text', text2.size, '@', (round(tx2), round(ty2)))
