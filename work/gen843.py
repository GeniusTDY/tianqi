import numpy as np
from PIL import Image, ImageFilter, ImageDraw, ImageFont

W, H = 500, 32
S = 8
CW, CH = W * S, H * S


def binmask(rx, ry, inset=0.0):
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


def down1x(a):
    im = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))
    return np.asarray(im.resize((W, H), Image.BOX), dtype=np.float64) / 255.0


ST = 1.15
outer = binmask(22.6, 16.0)
inner = binmask(22.6 - ST, 16.0 - ST, inset=ST)
inner_glow = binmask(22.6 - ST - 3.0, 16.0 - ST - 3.0, inset=ST + 3.0)

base = vgrad(CH, [
    (0.0, (8, 18, 31)),
    (0.16, (13, 27, 44)),
    (0.55, (9, 20, 34)),
    (0.88, (8, 18, 30)),
    (1.0, (16, 33, 51)),
])
y1 = np.arange(CH)[:, None] / S
shadow = np.clip((3.0 - y1) / 3.0, 0, 1) * 0.45
base = base * (1 - shadow)
rim = np.clip((y1 - (H - 1.5)) / 1.5, 0, 1) * 0.5
base = base + (np.array([16, 34, 52])[None, :] - base) * rim

# 淡蓝白描边（贴近加载图边框）
stroke_col = vgrad(CH, [(0.0, (232, 249, 255)), (0.5, (208, 240, 255)), (1.0, (180, 226, 250))])
rgb8 = np.where(inner[:, :, None], np.repeat(base[:, None, :], CW, axis=1), stroke_col[:, None, :])

arr = np.dstack([np.clip(rgb8, 0, 255), outer.astype(np.float64) * 255])
im = Image.fromarray(arr.astype(np.uint8), 'RGBA').resize((W, H), Image.BOX)

# 边缘微光（贴内侧，很轻）
ring = np.clip(down1x(inner) - down1x(inner_glow), 0, 1)
ring_im = Image.fromarray((ring * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.0))
glow = np.asarray(ring_im, dtype=np.float64) / 255.0 * 0.30

rgba = np.asarray(im, dtype=np.float64)
gcol = np.array([88, 203, 255], dtype=np.float64)
rgba[:, :, :3] = rgba[:, :, :3] + (gcol[None, None, :] - rgba[:, :, :3]) * glow[:, :, None]
im = Image.fromarray(np.clip(rgba, 0, 255).astype(np.uint8), 'RGBA')
im.save('rev843_slot.webp', format='WEBP', lossless=True, quality=100, method=6)

# ---------------- 文字排版模拟预览 ----------------
fill = Image.open('rev842_fill.webp').convert('RGBA')
cjk = ImageFont.truetype('/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc', 14)
dig = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 14)

canvas = Image.new('RGBA', (600, 160), (6, 12, 24, 255))
for idx, p in enumerate([0.0, 0.4, 0.66, 1.0]):
    oy = 12 + idx * 36
    canvas.alpha_composite(im, (20, oy))
    fw = max(2, int(W * p))
    canvas.alpha_composite(fill.crop((0, 0, fw, H)), (20, oy))

# 66% 那行叠文字
oy = 12 + 2 * 36
d = ImageDraw.Draw(canvas)
def T(txt, x, y, anchor, font):
    d.text((x, y), txt, font=font, fill=(255, 255, 255, 255), anchor=anchor,
           stroke_width=1, stroke_fill=(0, 0, 0, 255))
T('正在进入', 20 + 173.9, oy + 16, 'mm', cjk)
T('我的家园', 20 + 207.9, oy + 16, 'lm', cjk)
T('66', 20 + 339.7, oy + 16, 'rm', dig)
T('%', 20 + 347.9, oy + 16, 'mm', dig)

canvas.save('preview843_1x.png')
canvas.resize((780, 208), Image.LANCZOS).save('preview843_13x.png')
print('ok')
