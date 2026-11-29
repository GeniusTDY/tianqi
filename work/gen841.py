import numpy as np
from PIL import Image

W, H = 500, 32
S = 8
CW, CH = W * S, H * S

# 与底槽同一外形，只向内缩 1px（正好顶到描边内侧，不留缝）
INSET = 1.0
RX, RY = 22.6 - INSET, 16.0 - INSET

yy, xx = np.mgrid[0:CH, 0:CW].astype(np.float64) / S
cx, cy = W / 2.0, H / 2.0
w2, h2 = W - 2 * INSET, H - 2 * INSET
qx = (np.abs(xx - cx) - (w2 / 2.0 - RX)) / RX
qy = (np.abs(yy - cy) - (h2 / 2.0 - RY)) / RY
mask = (np.maximum(qx, 0.0) ** 2 + np.maximum(qy, 0.0) ** 2) <= 1.0

ys = np.linspace(0, 1, CH)
stops = [
    (0.0, (128, 227, 252)),
    (0.14, (88, 201, 244)),
    (0.30, (69, 189, 242)),
    (0.55, (44, 152, 231)),
    (0.80, (30, 112, 199)),
    (1.0, (21, 80, 147)),
]
body = np.zeros((CH, 3))
for i in range(len(stops) - 1):
    p0, c0 = stops[i]
    p1, c1 = stops[i + 1]
    m = (ys >= p0) & (ys <= p1)
    t = (ys[m] - p0) / max(p1 - p0, 1e-9)
    for k in range(3):
        body[m, k] = c0[k] + (c1[k] - c0[k]) * t

rgb = np.repeat(body[:, None, :], CW, axis=1)
# 推进端微亮
xf = (np.arange(CW) / CW)[None, :]
lead = np.clip((xf - 0.86) / 0.14, 0, 1)
rgb[:, :, 0] += lead * 32
rgb[:, :, 1] += lead * 24
rgb[:, :, 2] += lead * 12

alpha = mask.astype(np.float64) * 255
arr = np.dstack([np.clip(rgb, 0, 255), alpha])
im = Image.fromarray(arr.astype(np.uint8), 'RGBA').resize((W, H), Image.BOX)
im.save('rev841_fill.webp', format='WEBP', lossless=True, quality=100, method=6)

# 预览
slot = Image.open('rev840_slot.webp').convert('RGBA')
canvas = Image.new('RGBA', (600, 240), (6, 12, 24, 255))
for idx, p in enumerate([0.0, 0.4, 0.66, 1.0]):
    oy = 14 + idx * 56
    canvas.alpha_composite(slot, (20, oy))
    fw = max(2, int(W * p))
    canvas.alpha_composite(im.crop((0, 0, fw, H)), (20, oy))
canvas.save('preview841_1x.png')
canvas.resize((int(600 * 1.3), int(240 * 1.3)), Image.LANCZOS).save('preview841_13x.png')
print('ok', im.size)
