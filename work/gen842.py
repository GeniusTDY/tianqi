import numpy as np
from PIL import Image

W, H = 500, 32
S = 8
CW, CH = W * S, H * S


def binmask(rx, ry, inset=0.0, ox=0.0, oy=0.0):
    yy, xx = np.mgrid[0:CH, 0:CW].astype(np.float64) / S
    w2, h2 = W - 2 * inset, H - 2 * inset
    cx, cy = W / 2.0, H / 2.0
    qx = (np.abs(xx - cx) - (w2 / 2.0 - rx)) / max(rx, 0.01)
    qy = (np.abs(yy - cy) - (h2 / 2.0 - ry)) / max(ry, 0.01)
    return (np.maximum(qx, 0.0) ** 2 + np.maximum(qy, 0.0) ** 2) <= 1.0


def vgrad(h, stops):
    ys = np.linspace(0, 1, h)
    out = np.zeros((h, 3))
    for i in range(len(stops) - 1):
        p0, c0 = stops[i]
        p1, c1 = stops[i + 1]
        m = (ys >= p0) & (ys <= p1)
        t = (ys[m] - p0) / max(p1 - p0, 1e-9)
        for k in range(3):
            out[m, k] = c0[k] + (c1[k] - c0[k]) * t
    return out


def save(arr, alpha, path):
    a = np.dstack([np.clip(arr, 0, 255), np.clip(alpha * 255, 0, 255)])
    im = Image.fromarray(a.astype(np.uint8), 'RGBA').resize((W, H), Image.BOX)
    im.save(path, format='WEBP', lossless=True, quality=100, method=6)
    return im


# ---------------- 底槽：均匀冷白细边 + 内凹玻璃 ----------------
ST = 1.1
outer = binmask(22.6, 16.0)
inner = binmask(22.6 - ST, 16.0 - ST, inset=ST)

# 槽内：上沿暗一点（内阴影），下沿一点反光，中间藏青
base = vgrad(CH, [
    (0.0, (8, 18, 31)),
    (0.16, (13, 27, 44)),
    (0.55, (9, 20, 34)),
    (0.88, (8, 18, 30)),
    (1.0, (16, 33, 51)),
])
yf = (np.arange(CH)[:, None] / S) / H
# 顶部 3px 内阴影
shadow = np.clip((3.0 - np.arange(CH)[:, None] / S) / 3.0, 0, 1) * 0.45
base = base * (1 - shadow)
# 底部 1.5px 微反光
rimlight = np.clip((np.arange(CH)[:, None] / S - (H - 1.5)) / 1.5, 0, 1) * 0.5
base = base + (np.array([16, 34, 52])[None, :] - base) * rimlight

stroke_col = np.array([233, 244, 251], dtype=np.float64)
rgb = np.where(inner[:, :, None], np.repeat(base[:, None, :], CW, axis=1), stroke_col[None, None, :])
slot = save(rgb, outer.astype(np.float64), 'rev842_slot.webp')

# ---------------- 填充：干净通高冷蓝 ----------------
INSET = 1.0
fm = binmask(22.6 - INSET, 16.0 - INSET, inset=INSET)
body = vgrad(CH, [
    (0.0, (132, 226, 250)),
    (0.16, (84, 199, 244)),
    (0.42, (56, 178, 238)),
    (0.66, (40, 146, 225)),
    (0.86, (30, 112, 198)),
    (1.0, (22, 84, 152)),
])
# 很细的顶部高光
hi = np.clip((1.4 - np.arange(CH)[:, None] / S) / 1.4, 0, 1) * 0.22
body = body + (np.array([255, 255, 255])[None, :] - body) * hi
rgb2 = np.repeat(body[:, None, :], CW, axis=1)
fill = save(rgb2, fm.astype(np.float64), 'rev842_fill.webp')

# ---------------- 预览 ----------------
canvas = Image.new('RGBA', (600, 240), (6, 12, 24, 255))
for idx, p in enumerate([0.0, 0.4, 0.66, 1.0]):
    oy = 14 + idx * 56
    canvas.alpha_composite(slot, (20, oy))
    fw = max(2, int(W * p))
    canvas.alpha_composite(fill.crop((0, 0, fw, H)), (20, oy))
canvas.save('preview842_1x.png')
canvas.resize((int(600 * 1.3), int(240 * 1.3)), Image.LANCZOS).save('preview842_13x.png')
print('ok')
