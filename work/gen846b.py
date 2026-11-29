import numpy as np
from PIL import Image
import gen_label as G


def labfill(text, size, sc):
    lab = G.render_label(text, size, sc)
    a = np.array(lab)
    r = a[:, :, 0].astype(int); g = a[:, :, 1].astype(int); b = a[:, :, 2].astype(int)
    al = a[:, :, 3].astype(int)
    m = (b > 120) & (b - r > 25) & (b - g > 5) & (al > 200)
    ys, xs = np.where(m)
    return lab, int(ys.min())


def compose_fill(src, text, size, cx, sc, erase, top, out):
    lab, fty = labfill(text, size, sc)
    bottom = top - fty + lab.height - 1
    y = int(round(bottom - lab.height + 1))
    x = int(round(cx - lab.width / 2))

    base = Image.open(src).convert('RGBA')
    a = np.array(base).copy()
    gap_end = max(erase, min(y, erase + 18))
    # 图标底边向下延展，填掉擦除带，避免底栏蓝色透出
    if erase - 1 >= 0 and gap_end > erase:
        row = a[erase - 1:erase].copy()
        n = gap_end - erase
        block = np.repeat(row, n, axis=0)
        fade = np.linspace(1.0, 0.55, n)[:, None, None]
        block[:, :, 3] = np.clip(block[:, :, 3] * fade, 0, 255).astype(np.uint8)
        a[erase:, :, 3] = 0
        a[erase:gap_end] = block
    a[gap_end:, :, 3] = 0
    im = Image.fromarray(a, 'RGBA')
    if erase > 0:
        keep = im.crop((0, 0, im.width, erase))
        rest = Image.fromarray(a, 'RGBA').crop((0, erase, im.width, im.height))
        im = Image.new('RGBA', im.size, (0, 0, 0, 0))
        im.paste(keep, (0, 0))
        im.paste(rest, (0, erase))
    im.alpha_composite(lab, (x, y))
    im.save(out, format='WEBP', lossless=True, quality=100, method=6)
    print(out, 'bottom', bottom, 'gap', erase, gap_end)


JOBS = [
    ('fullassets/3805034956.webp', '孵化', 25.0, 37.5, 1.2195, 67, 70, 'fin4_3805034956.webp'),
    ('fullassets/648529534.webp', '孵化', 25.0, 37.5, 1.2195, 66, 69, 'fin4_648529534.webp'),
    ('fullassets/3168340070.webp', '天启星盘', 32.2, 66.5, 0.889, 82, 85, 'fin4_3168340070.webp'),
    ('fullassets/1666869563.webp', '天启星盘', 35.5, 73.0, 0.816, 91, 94, 'fin4_1666869563.webp'),
    ('fullassets/2672359188.webp', '天启星盘', 32.2, 66.5, 0.889, 82, 85, 'fin4_2672359188.webp'),
    ('fullassets/3458348368.webp', '仓库', 26.0, 61.5, 1.171875, 79, 82, 'fin4_3458348368.webp'),
    ('fullassets/4119205833.webp', '仓库', 26.0, 61.5, 1.171875, 79, 82, 'fin4_4119205833.webp'),
    ('fullassets/288535618.webp', '背包', 18.5, 33.0, 1.846, 48, 50, 'fin4_288535618.webp'),
    ('fullassets/1266381458.webp', '背包', 22.0, 42.0, 1.481, 56, 58, 'fin4_1266381458.webp'),
]

for src, text, size, cx, sc, erase, top, out in JOBS:
    compose_fill(src, text, size, cx, sc, erase, top, out)
