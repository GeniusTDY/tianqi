import numpy as np
from PIL import Image, ImageDraw, ImageFont

W, H = 155, 14
S = 8
CW, CH = W * S, H * S


def rounded_mask(w, h, radius, inset=0.0):
    r = max(radius - inset, 0.0) * S
    x0 = inset * S
    wpx = (w - 2 * inset) * S
    hpx = (h - 2 * inset) * S
    yy, xx = np.mgrid[0:CH, 0:CW].astype(np.float64)
    cx = x0 + wpx / 2.0
    cy = x0 + hpx / 2.0
    dx = np.abs(xx + 0.5 - cx) - (wpx / 2.0 - r)
    dy = np.abs(yy + 0.5 - cy) - (hpx / 2.0 - r)
    dx = np.maximum(dx, 0)
    dy = np.maximum(dy, 0)
    dist = np.sqrt(dx * dx + dy * dy) - r
    alpha = np.clip(0.5 - dist, 0.0, 1.0)
    return alpha, dist


def vgrad(stops):
    ys = np.linspace(0, 1, CH)
    out = np.zeros((CH, 3))
    for i in range(len(stops) - 1):
        p0, c0 = stops[i]
        p1, c1 = stops[i + 1]
        m = (ys >= p0) & (ys <= p1)
        t = (ys[m] - p0) / max(p1 - p0, 1e-9)
        for k in range(3):
            out[m, k] = c0[k] + (c1[k] - c0[k]) * t
    return out


def save(arr, path):
    im = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), 'RGBA')
    im = im.resize((W, H), Image.LANCZOS)
    im.save(path, format='WEBP', lossless=True, quality=100, method=6)
    return im


# ---------- 底槽：深空藏青 + 硬边银白描边 ----------
a_bg, d_bg = rounded_mask(W, H, 7)
base = vgrad([(0.0, (18, 36, 56)), (0.45, (10, 21, 36)), (1.0, (5, 12, 22))])
arr = np.zeros((CH, CW, 4))
arr[:, :, :3] = base[:, None, :]

depth = -d_bg
STROKE = 1.0 * S
stroke = (depth >= 0) & (depth <= STROKE)
stroke_col = vgrad([(0.0, (255, 255, 255)), (0.45, (228, 240, 248)), (1.0, (186, 205, 220))])
for k in range(3):
    arr[:, :, k] = np.where(stroke, stroke_col[:, None, k], arr[:, :, k])

inner = (depth > STROKE) & (depth <= STROKE + 0.75 * S)
arr[:, :, 0] = np.where(inner, arr[:, :, 0] * 0.42, arr[:, :, 0])
arr[:, :, 1] = np.where(inner, arr[:, :, 1] * 0.42, arr[:, :, 1])
arr[:, :, 2] = np.where(inner, arr[:, :, 2] * 0.42, arr[:, :, 2])

arr[:, :, 3] = a_bg * 255
bg = save(arr, 'rev837_slot.webp')

# ---------- 填充 ----------
a_f, d_f = rounded_mask(W, H, 6, inset=1.55)
body = vgrad([
    (0.0, (2, 12, 24)),
    (0.09, (122, 226, 252)),
    (0.22, (72, 196, 244)),
    (0.50, (44, 152, 231)),
    (0.78, (30, 112, 199)),
    (0.92, (23, 86, 163)),
    (1.0, (14, 52, 104)),
])
arr2 = np.zeros((CH, CW, 4))
arr2[:, :, :3] = body[:, None, :]
xx = (np.arange(CW) / CW)[None, :]
lead = np.clip((xx - 0.86) / 0.14, 0, 1)
arr2[:, :, 0] += lead * 40
arr2[:, :, 1] += lead * 30
arr2[:, :, 2] += lead * 14
bot = d_f > -1.0 * S
arr2[:, :, 0] = np.where(bot, arr2[:, :, 0] * 0.6, arr2[:, :, 0])
arr2[:, :, 1] = np.where(bot, arr2[:, :, 1] * 0.6, arr2[:, :, 1])
arr2[:, :, 2] = np.where(bot, arr2[:, :, 2] * 0.6, arr2[:, :, 2])
arr2[:, :, 3] = a_f * 255
fill = save(arr2, 'rev837_fill.webp')

# ---------- 模拟引擎：155x14 双线性放大到 500x32 ----------
pw, ph = 500, 32
bg_big = bg.resize((pw, ph), Image.BILINEAR)
fill_big = fill.resize((pw, ph), Image.BILINEAR)
canvas = Image.new('RGBA', (1080, 240), (6, 12, 24, 255))
for idx, p in enumerate([0.0, 0.4, 1.0]):
    oy = 20 + idx * 70
    canvas.alpha_composite(bg_big, (30, oy))
    canvas.alpha_composite(fill_big.resize((max(6, int(pw * p)), ph), Image.BILINEAR), (30, oy))
canvas.resize((2160, 480), Image.LANCZOS).save('preview837.png')
print('ok')
