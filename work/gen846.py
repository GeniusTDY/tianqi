import numpy as np
from PIL import Image
import gen_label as G


def fill_top(path, ymin):
    a = np.array(Image.open(path).convert('RGBA'))
    r = a[:, :, 0].astype(int); g = a[:, :, 1].astype(int); b = a[:, :, 2].astype(int)
    al = a[:, :, 3].astype(int)
    m = (b > 120) & (b - r > 25) & (b - g > 5) & (al > 200)
    m[:ymin] = False
    ys, xs = np.where(m)
    return int(ys.min())


JOBS = [
    # tag, src, out, text, size, cx, scale, erase, target_fill_top
    ('孵化常态', 'fullassets/3805034956.webp', 'fin3_3805034956.webp', '孵化', 25.0, 37.5, 1.2195, 63, 66),
    ('孵化悬停', 'fullassets/648529534.webp', 'fin3_648529534.webp', '孵化', 25.0, 37.5, 1.2195, 62, 65),
    ('天启常态', 'fullassets/3168340070.webp', 'fin3_3168340070.webp', '天启星盘', 32.2, 66.5, 0.889, 82, 85),
    ('天启悬停', 'fullassets/1666869563.webp', 'fin3_1666869563.webp', '天启星盘', 35.5, 73.0, 0.816, 91, 94),
    ('天启禁用', 'fullassets/2672359188.webp', 'fin3_2672359188.webp', '天启星盘', 32.2, 66.5, 0.889, 82, 85),
    ('仓库常态', 'fullassets/3458348368.webp', 'fin3_3458348368.webp', '仓库', 24.5, 59.0, 1.171875, 73, 76),
    ('仓库悬停', 'fullassets/4119205833.webp', 'fin3_4119205833.webp', '仓库', 24.5, 59.0, 1.171875, 75, 78),
    ('背包常态', 'fullassets/288535618.webp', 'fin3_288535618.webp', '背包', 20.0, 33.0, 1.846, 39, 42),
    ('背包悬停', 'fullassets/1266381458.webp', 'fin3_1266381458.webp', '背包', 20.0, 40.0, 1.481, 49, 52),
]

for tag, src, out, text, size, cx, sc, erase, target in JOBS:
    guess = target + 20
    tmp = '/tmp/_q.webp'
    G.compose(src, text, size, erase, cx, guess, tmp, sc)
    ft = fill_top(tmp, max(0, erase - 1))
    bottom = guess + (target - ft)
    G.compose(src, text, size, erase, cx, bottom, out, sc)
    print('%-8s bottom %d -> fill_top %d (target %d)' % (tag, bottom, fill_top(out, max(0, erase - 1)), target))
