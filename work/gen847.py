import numpy as np
from PIL import Image
import gen_label as G


def label_metrics(text, size, sc):
    lab = G.render_label(text, size, sc)
    a = np.array(lab)
    r = a[:, :, 0].astype(int); g = a[:, :, 1].astype(int); b = a[:, :, 2].astype(int)
    al = a[:, :, 3].astype(int)
    m = (b > 120) & (b - r > 25) & (b - g > 5) & (al > 200)
    ys, xs = np.where(m)
    return lab, int(ys.min()), int(ys.max()), int(xs.min()), int(xs.max())


JOBS = [
    # tag, src, out, text, size, cx, scale, erase, target_fill_top, target_fill_bottom
    ('孵化常态', 'fullassets/3805034956.webp', 'fin3_3805034956.webp', '孵化', 25.0, 37.5, 1.2195, 63, 66, 92),
    ('孵化悬停', 'fullassets/648529534.webp', 'fin3_648529534.webp', '孵化', 25.0, 37.5, 1.2195, 62, 65, 95),
    ('天启常态', 'fullassets/3168340070.webp', 'fin3_3168340070.webp', '天启星盘', 32.2, 66.5, 0.889, 82, 85, 115),
    ('天启悬停', 'fullassets/1666869563.webp', 'fin3_1666869563.webp', '天启星盘', 35.5, 73.0, 0.816, 91, 94, 128),
    ('天启禁用', 'fullassets/2672359188.webp', 'fin3_2672359188.webp', '天启星盘', 32.2, 66.5, 0.889, 82, 85, 115),
    ('仓库常态', 'fullassets/3458348368.webp', 'fin3_3458348368.webp', '仓库', 24.5, 59.0, 1.171875, 73, 76, 108),
    ('仓库悬停', 'fullassets/4119205833.webp', 'fin3_4119205833.webp', '仓库', 24.5, 59.0, 1.171875, 75, 78, 108),
    ('背包常态', 'fullassets/288535618.webp', 'fin3_288535618.webp', '背包', 20.0, 33.0, 1.846, 39, 42, 66),
    ('背包悬停', 'fullassets/1266381458.webp', 'fin3_1266381458.webp', '背包', 20.0, 40.0, 1.481, 49, 52, 77),
]

for tag, src, out, text, size, cx, sc, erase, ttop, tbot in JOBS:
    lab, fty, fby, ftx, fbx = label_metrics(text, size, sc)
    # compose: y = round(bottom - lab.height + 1); 需要 y+fty == ttop
    bottom = ttop - fty + lab.height - 1
    G.compose(src, text, size, erase, cx, bottom, out, sc)
    print('%-8s size %.2f lab %dx%d fill_local %d..%d -> bottom %d  (fill top %d, expected bottom %d)'
          % (tag, size, lab.width, lab.height, fty, fby, bottom, ttop, ttop + (fby - fty)))
