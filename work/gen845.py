import numpy as np
from PIL import Image
import gen_label as G


def fill_bottom(path, ymin):
    a = np.array(Image.open(path).convert('RGBA'))
    r = a[:, :, 0].astype(int); g = a[:, :, 1].astype(int); b = a[:, :, 2].astype(int)
    al = a[:, :, 3].astype(int)
    blue = (b > 120) & (b - r > 25) & (b - g > 5) & (al > 200)
    blue[:ymin] = False
    ys, xs = np.where(blue)
    return int(ys.max())


JOBS = [
    # tag, src, out, text, size, cx, disp_scale, erase, target_fill_bottom
    ('孵化常态',   'fullassets/3805034956.webp', 'fin3_3805034956.webp', '孵化', 25.0, 37.5, 1.2195, 63, 92),
    ('孵化悬停',   'fullassets/648529534.webp',  'fin3_648529534.webp',  '孵化', 25.0, 37.5, 1.2195, 59, 95),
    ('天启常态',   'fullassets/3168340070.webp', 'fin3_3168340070.webp', '天启星盘', 32.2, 66.5, 0.889, 82, 115),
    ('天启悬停',   'fullassets/1666869563.webp', 'fin3_1666869563.webp', '天启星盘', 35.5, 73.0, 0.816, 90, 128),
    ('天启禁用',   'fullassets/2672359188.webp', 'fin3_2672359188.webp', '天启星盘', 32.2, 66.5, 0.889, 82, 115),
    ('仓库常态',   'fullassets/3458348368.webp', 'fin3_3458348368.webp', '仓库', 24.5, 59.0, 1.171875, 73, 108),
    ('仓库悬停',   'fullassets/4119205833.webp', 'fin3_4119205833.webp', '仓库', 24.5, 59.0, 1.171875, 73, 108),
    ('背包常态',   'fullassets/288535618.webp',  'fin3_288535618.webp',  '背包', 20.0, 33.0, 1.846, 39, 66),
    ('背包悬停',   'fullassets/1266381458.webp', 'fin3_1266381458.webp', '背包', 20.0, 40.0, 1.481, 46, 77),
]

for tag, src, out, text, size, cx, sc, erase, target in JOBS:
    guess = target + 12
    tmp = '/tmp/_p.webp'
    G.compose(src, text, size, erase, cx, guess, tmp, sc)
    fb = fill_bottom(tmp, max(0, erase - 2))
    bottom = guess + (target - fb)
    G.compose(src, text, size, erase, cx, bottom, out, sc)
    fb2 = fill_bottom(out, max(0, erase - 2))
    print('%-8s size %.2f erase %d bottom %d -> fill_bottom %d (target %d)' % (tag, size, erase, bottom, fb2, target))
