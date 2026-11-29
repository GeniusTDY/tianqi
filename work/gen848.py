import numpy as np
from PIL import Image
import gen_label as G


def fill_box(a):
    r = a[:, :, 0].astype(int); g = a[:, :, 1].astype(int); b = a[:, :, 2].astype(int)
    al = a[:, :, 3].astype(int)
    m = (b > 120) & (b - r > 25) & (b - g > 5) & (al > 200)
    ys, xs = np.where(m)
    return int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())


def build(src, out, text, size, sc, erase, tbox):
    lab = G.render_label(text, size, sc)
    lx0, ly0, lx1, ly1 = fill_box(np.array(lab))
    tw = tbox[2] - tbox[0] + 1
    th = tbox[3] - tbox[1] + 1
    sx = tw / (lx1 - lx0 + 1)
    sy = th / (ly1 - ly0 + 1)
    nw = max(1, int(round(lab.width * sx)))
    nh = max(1, int(round(lab.height * sy)))
    lab2 = lab.resize((nw, nh), Image.LANCZOS)
    # 放置：让局部填充框对齐目标填充框
    x = int(round(tbox[0] - lx0 * sx))
    y = int(round(tbox[1] - ly0 * sy))

    im = Image.open(src).convert('RGBA')
    a = np.array(im).copy()
    a[erase:, :, 3] = 0
    im = Image.fromarray(a, 'RGBA')
    im.alpha_composite(lab2, (x, y))
    im.save(out, format='WEBP', lossless=True, quality=100, method=6)
    print('%-8s size %.1f -> sx %.3f sy %.3f at (%d,%d) canvas %s' % (text, size, sx, sy, x, y, im.size))


JOBS = [
    # text, size, sc, erase, target fill bbox (x0,y0,x1,y1)
    ('孵化', 25.0, 1.2195, 63, (13, 66, 62, 92)),
    ('仓库', 24.5, 1.171875, 73, (30, 76, 88, 108)),
    ('背包', 20.0, 1.846, 39, (12, 42, 54, 66)),
    ('天启星盘', 32.2, 0.889, 82, (4, 85, 129, 115)),
]

for text, size, sc, erase, tbox in JOBS:
    pass
