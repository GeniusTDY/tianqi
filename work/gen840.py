import numpy as np
from PIL import Image

W, H = 500, 32
S = 8
CW, CH = W * S, H * S


def shape(w, h, rx, ry, inset=0.0):
    yy, xx = np.mgrid[0:CH, 0:CW].astype(np.float64) / S
    w2, h2 = w - 2 * inset, h - 2 * inset
    rx2, ry2 = max(rx - inset, 0.01), max(ry - inset, 0.01)
    cx, cy = w / 2.0, h / 2.0
    qx = (np.abs(xx - cx) - (w2 / 2.0 - rx2)) / rx2
    qy = (np.abs(yy - cy) - (h2 / 2.0 - ry2)) / ry2
    qx = np.maximum(qx, 0.0)
    qy = np.maximum(qy, 0.0)
    return (qx * qx + qy * qy) <= 1.0


def vgrad(stops, rows=CH):
    ys = np.linspace(0, 1, rows)
    out = np.zeros((rows, 3))
    for i in range(len(stops) - 1):
        p0, c0 = stops[i]
        p1, c1 = stops[i + 1]
        m = (ys >= p0) & (ys <= p1)
        t = (ys[m] - p0) / max(p1 - p0, 1e-9)
        for k in range(3):
            out[m, k] = c0[k] + (c1[k] - c0[k]) * t
    return out


def compose(rgb, alpha):
    arr = np.dstack([np.clip(rgb, 0, 255), np.clip(alpha * 255, 0, 255)])
    im = Image.fromarray(arr.astype(np.uint8), 'RGBA')
    return im.resize((W, H), Image.BOX)


# ---------------- 底槽：1px 银白描边，无内描边 ----------------
STROKE = 1.1
outer = shape(W, H, 22.6, 16.0)
inner = shape(W, H, 22.6, 16.0, inset=STROKE)

base = vgrad([(0.0, (20, 40, 62)), (0.45, (11, 23, 39)), (1.0, (5, 12, 22))])
stroke_col = vgrad([(0.0, (250, 253, 255)), (0.5, (230, 242, 250)), (1.0, (200, 218, 232))])

rgb = np.where(inner[:, :, None], base[:, None, :], stroke_col[:, None, :])
slot = compose(rgb, outer.astype(np.float64))
slot.save('rev840_slot.webp', format='WEBP', lossless=True, quality=100, method=6)

# ---------------- 填充：同比例，平滑边缘 ----------------
IX, IY = 5.0, 3.54
FW, FH = W - 2 * IX, H - 2 * IY
RX, RY = 14.35, 10.17
fm = shape(W, H, 14.35, 10.17, inset=0)  # placeholder replaced below
# 以 (IX,IY) 为偏移的内嵌形状
yy, xx = np.mgrid[0:CH, 0:CW].astype(np.float64) / S
cx, cy = IX + FW / 2.0, IY + FH / 2.0
qx = (np.abs(xx - cx) - (FW / 2.0 - RX)) / RX
qy = (np.abs(yy - cy) - (FH / 2.0 - RY)) / RY
fm = (np.maximum(qx, 0.0) ** 2 + np.maximum(qy, 0.0) ** 2) <= 1.0

body = vgrad([
    (0.0, (2, 12, 24)),
    (0.09, (122, 226, 252)),
    (0.22, (72, 196, 244)),
    (0.50, (44, 152, 231)),
    (0.78, (30, 112, 199)),
    (0.92, (23, 86, 163)),
    (1.0, (14, 52, 104)),
])
rgb2 = np.repeat(body[:, None, :], CW, axis=1).astype(np.float64)

ypos = np.arange(CH)[:, None] / S
bot = (ypos >= H - 2.3)
rgb2[:, :, 0] = np.where(bot, rgb2[:, :, 0] * 0.6, rgb2[:, :, 0])
rgb2[:, :, 1] = np.where(bot, rgb2[:, :, 1] * 0.6, rgb2[:, :, 1])
rgb2[:, :, 2] = np.where(bot, rgb2[:, :, 2] * 0.6, rgb2[:, :, 2])

xf = (np.arange(CW) / CW)[None, :]
lead = np.clip((xf - 0.86) / 0.14, 0, 1)
rgb2[:, :, 0] += lead * 40
rgb2[:, :, 1] += lead * 30
rgb2[:, :, 2] += lead * 14

fill = compose(rgb2, fm.astype(np.float64))
fill.save('rev840_fill.webp', format='WEBP', lossless=True, quality=100, method=6)

# ---------------- 预览 ----------------
canvas = Image.new('RGBA', (600, 200), (6, 12, 24, 255))
for idx, p in enumerate([0.0, 0.4, 1.0]):
    oy = 16 + idx * 62
    canvas.alpha_composite(slot, (20, oy))
    fw = max(2, int(W * p))
    canvas.alpha_composite(fill.crop((0, 0, fw, H)), (20, oy))
canvas.save('preview840_1x.png')
canvas.resize((int(600 * 1.3), int(200 * 1.3)), Image.LANCZOS).save('preview840_13x.png')
slot.crop((0, 0, 90, 32)).resize((540, 192), Image.NEAREST).save('z840_slot_left.png')
fill.crop((0, 0, 90, 32)).resize((540, 192), Image.NEAREST).save('z840_fill_left.png')
print('ok')
