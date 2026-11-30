import os
from PIL import Image

OUT = '/workspace/work/rev872/assets/www/assets/images'
os.makedirs(OUT, exist_ok=True)

K = 1.25          # 文字相对原生字号倍率（沿用 3.8.69）
R = 126 / 97.0    # 相对 3.8.69 的整体放大（画布 97 -> 126，约 1.155x）
S2 = 83 / 123.0 * R


def load(p):
    return Image.open(p).convert('RGBA')


def rs(im, w, h):
    return im.resize((max(1, int(round(w))), max(1, int(round(h)))), Image.LANCZOS)


base = rs(load('/workspace/work/按下_图标+底板.png'), 140 * S2, 138 * S2)
text = rs(load('/workspace/work/split_背包_文字.png'), 49 * S2 * K, 30 * S2 * K)

ox = round((126 - base.width) / 2)
oy = round(85 * R - 117 * S2)          # 底板底边同比例下移（85 -> 98）
tx = ox + 69.5 * S2 - text.width / 2
ty = oy + (130 - 15 * K) * S2 - text.height / 2

pressed = Image.new('RGBA', (126, 126), (0, 0, 0, 0))
pressed.alpha_composite(base, (ox, oy))
pressed.alpha_composite(text, (round(tx), round(ty)))
pressed.save(f'{OUT}/1266381458.webp', format='WEBP', lossless=True, quality=100, method=6)
print(f'base={base.size}@{(ox, oy)} text={text.size}@{(round(tx), round(ty))}')
