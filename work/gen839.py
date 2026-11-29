import numpy as np
from PIL import Image

W, H = 500, 32
S = 4
CW, CH = W * S, H * S


def rr_mask(w, h, rx, ry, ox=0.0, oy=0.0):
    yy, xx = np.mgrid[0:CH, 0:CW].astype(np.float64) / S
    cx, cy = ox + w / 2.0, oy + h / 2.0
    rx = max(rx, 0.01); ry = max(ry, 0.01)
    qx = (np.abs(xx - cx) - (w / 2.0 - rx)) / rx
    qy = (np.abs(yy - cy) - (h / 2.0 - ry)) / ry
    qx = np.maximum(qx, 0.0); qy = np.maximum(qy, 0.0)
    d = qx * qx + qy * qy
    a = np.clip((1.0 - d) * min(rx, ry) / 0.9 + 0.5, 0.0, 1.0)
    return a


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


def down(a):
    return np.asarray(Image.fromarray((a * 255).astype(np.uint8)).resize((W, H), Image.LANCZOS), dtype=np.float64) / 255.0


# 填充：与旧版 155x14 完全同比例，放大到 500x32 原生分辨率
IX, IY = 5.0, 3.54
FW, FH = W - 2 * IX, H - 2 * IY
RX, RY = 14.35, 10.17
m = down(rr_mask(FW, FH, RX, RY, ox=IX, oy=IY))

body = vgrad(H, [
    (0.0, (2, 12, 24)),
    (0.09, (122, 226, 252)),
    (0.22, (72, 196, 244)),
    (0.50, (44, 152, 231)),
    (0.78, (30, 112, 199)),
    (0.92, (23, 86, 163)),
    (1.0, (14, 52, 104)),
])
arr = np.zeros((H, W, 4))
arr[:, :, :3] = body[:, None, :]

# 底部压暗（约 2.3px）
yy = np.arange(H)[:, None]
bot = (yy >= H - 2.3)
arr[:, :, 0] = np.where(bot, arr[:, :, 0] * 0.6, arr[:, :, 0])
arr[:, :, 1] = np.where(bot, arr[:, :, 1] * 0.6, arr[:, :, 1])
arr[:, :, 2] = np.where(bot, arr[:, :, 2] * 0.6, arr[:, :, 2])

# 推进端微亮（右侧 14%）
xx = (np.arange(W) / W)[None, :]
lead = np.clip((xx - 0.86) / 0.14, 0, 1)
arr[:, :, 0] += lead * 40
arr[:, :, 1] += lead * 30
arr[:, :, 2] += lead * 14

arr[:, :, 3] = m * 255
fill = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), 'RGBA')
fill.save('rev839_fill.webp', format='WEBP', lossless=True, quality=100, method=6)

# 预览
slot = Image.open('rev838_slot.webp').convert('RGBA')
canvas = Image.new('RGBA', (600, 200), (6, 12, 24, 255))
for idx, p in enumerate([0.0, 0.4, 1.0]):
    oy = 16 + idx * 62
    canvas.alpha_composite(slot, (20, oy))
    fw = max(2, int(W * p))
    canvas.alpha_composite(fill.crop((0, 0, fw, H)), (20, oy))
canvas.save('preview839_1x.png')
canvas.resize((int(600 * 1.3), int(200 * 1.3)), Image.LANCZOS).save('preview839_13x.png')
print('ok', fill.size)
