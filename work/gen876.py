import os
from PIL import Image

OUT = '/workspace/work/rev876/assets/www/assets/images'
os.makedirs(OUT, exist_ok=True)

K = 1.25
R = 126 / 97.0
S2 = 83 / 123.0 * R
SCALE = 1.15          # 运行时按压缩放（与 app.js v3.8.75 一致）

# 普通帧文字在 78x85 中的归一化矩形（v3.8.69 构图：text 43x26 @ (18,56)）
U0, U1 = 18 / 78.0, 61 / 78.0
V0, V1 = 56 / 85.0, 82 / 85.0

# 反算：运行时以底边中心缩放 SCALE，文字需在贴图里预先反向变换
u0 = 0.5 + (U0 - 0.5) / SCALE
u1 = 0.5 + (U1 - 0.5) / SCALE
v0 = 1 + (V0 - 1) / SCALE
v1 = 1 + (V1 - 1) / SCALE

W = H = 126
x0, y0 = round(u0 * W), round(v0 * H)
x1, y1 = round(u1 * W), round(v1 * H)
tw, th = x1 - x0, y1 - y0


def load(p):
    return Image.open(p).convert('RGBA')


def rs(im, w, h):
    return im.resize((max(1, int(round(w))), max(1, int(round(h)))), Image.LANCZOS)


base = rs(load('/workspace/work/按下_图标+底板.png'), 140 * S2, 138 * S2)
text = rs(load('/workspace/work/split_背包_文字.png'), tw, th)

ox = round((W - base.width) / 2)
oy = round(85 * R - 117 * S2)

img = Image.new('RGBA', (W, H), (0, 0, 0, 0))
img.alpha_composite(base, (ox, oy))
img.alpha_composite(text, (x0, y0))
img.save(f'{OUT}/1266381458.webp', format='WEBP', lossless=True, quality=100, method=6)
print(f'base={base.size}@{(ox,oy)} text={text.size}@{(x0,y0)} rect=({x0},{y0})-({x1},{y1})')
