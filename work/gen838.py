import numpy as np
from PIL import Image, ImageDraw, ImageFont

W, H = 500, 32
S = 4
CW, CH = W * S, H * S


def rr_mask(w, h, rx, ry, ox=0.0, oy=0.0):
    """elliptical-corner rounded rect alpha (supersampled)."""
    yy, xx = np.mgrid[0:CH, 0:CW].astype(np.float64) / S
    cx, cy = ox + w / 2.0, oy + h / 2.0
    rx = max(rx, 0.01); ry = max(ry, 0.01)
    qx = np.abs(xx - cx) - (w / 2.0 - rx)
    qy = np.abs(yy - cy) - (h / 2.0 - ry)
    qx = np.maximum(qx, 0.0) / rx
    qy = np.maximum(qy, 0.0) / ry
    d = qx * qx + qy * qy
    # 0.5px 抗锯齿（以最终像素为单位）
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


# 外轮廓与内轮廓
outer = rr_mask(W, H, 22.6, 16.0)
inner = rr_mask(W - 4.0, H - 4.0, 20.6, 14.0, ox=2.0, oy=2.0)
inner2 = rr_mask(W - 8.0, H - 8.0, 18.6, 12.0, ox=4.0, oy=4.0)

base = vgrad(H, [(0.0, (20, 40, 62)), (0.45, (11, 23, 39)), (1.0, (5, 12, 22))])
arr = np.zeros((H, W, 4))
arr[:, :, :3] = base[:, None, :]

stroke_col = vgrad(H, [(0.0, (255, 255, 255)), (0.45, (230, 242, 250)), (1.0, (188, 207, 222))])

# 上采样：先把三层轮廓缩到 1x（W,H），再合成
def down(a):
    return np.asarray(Image.fromarray((a * 255).astype(np.uint8)).resize((W, H), Image.LANCZOS), dtype=np.float64) / 255.0

o = down(outer); i1 = down(inner); i2 = down(inner2)
stroke_a = np.clip(o - i1, 0, 1) * o
band_a = np.clip(i1 - i2, 0, 1)

arr[:, :, 0] = np.where(stroke_a > 0, stroke_col[:, None, 0], arr[:, :, 0])
arr[:, :, 1] = np.where(stroke_a > 0, stroke_col[:, None, 1], arr[:, :, 1])
arr[:, :, 2] = np.where(stroke_a > 0, stroke_col[:, None, 2], arr[:, :, 2])
# 描边内侧压暗
arr[:, :, :3] = np.where(band_a[:, :, None] > 0, arr[:, :, :3] * 0.42 * band_a[:, :, None] + arr[:, :, :3] * (1 - band_a[:, :, None]), arr[:, :, :3])
arr[:, :, 3] = o * 255

im = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), 'RGBA')
im.save('rev838_slot.webp', format='WEBP', lossless=True, quality=100, method=6)

# 填充沿用 155x14（引擎按 3.2x 拉伸）
fill = Image.open('rev836_fill.webp').convert('RGBA')

# 预览 1:1 与 1.3x
canvas = Image.new('RGBA', (600, 200), (6, 12, 24, 255))
for idx, p in enumerate([0.0, 0.4, 1.0]):
    oy = 16 + idx * 62
    canvas.alpha_composite(im, (20, oy))
    fw = max(2, int(W * p))
    canvas.alpha_composite(fill.resize((fw, H), Image.BILINEAR), (20, oy))
canvas.save('preview838_1x.png')
canvas.resize((int(600 * 1.3), int(200 * 1.3)), Image.LANCZOS).save('preview838_13x.png')
print('ok', im.size)
