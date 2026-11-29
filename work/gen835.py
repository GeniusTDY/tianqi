import numpy as np
from PIL import Image, ImageDraw, ImageFont

W, H = 155, 14
S = 8
CW, CH = W * S, H * S


def rounded_mask(w, h, radius, inset=0.0):
    """SDF-based anti-aliased rounded-rect alpha at S resolution."""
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
    """stops: list of (pos0..1, (r,g,b)) -> array CHx3"""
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


# ---------- 底槽：深空玻璃，一条克制的冰蓝细边 ----------
a_bg, d_bg = rounded_mask(W, H, 7)
base = vgrad([(0.0, (17, 34, 54)), (0.45, (10, 21, 36)), (1.0, (5, 12, 21))])
arr = np.zeros((CH, CW, 4))
arr[:, :, :3] = base[:, None, :]

# 细边：只在内侧 1px，颜色为低饱和冰蓝，顶部略亮、底部略暗
edge_depth = -d_bg  # >0 表示在内部，0 在边缘
rim = edge_depth <= 1.0 * S
rim_t = np.clip(1.0 - edge_depth / (1.0 * S), 0, 1)  # 越靠外越强
rim_col = vgrad([(0.0, (108, 172, 204)), (0.55, (66, 124, 158)), (1.0, (38, 82, 112))])
for k in range(3):
    arr[:, :, k] = np.where(rim, arr[:, :, k] * (1 - 0.62 * rim_t) + rim_col[:, None, k] * (0.62 * rim_t), arr[:, :, k])

# 内侧顶部一丝冷光，极淡
top_hi = (edge_depth > 1.0 * S) & (edge_depth <= 1.9 * S) & (np.arange(CH)[:, None] < CH * 0.5)
arr[:, :, 0] = np.where(top_hi, arr[:, :, 0] * 0.75 + 150 * 0.25, arr[:, :, 0])
arr[:, :, 1] = np.where(top_hi, arr[:, :, 1] * 0.75 + 205 * 0.25, arr[:, :, 1])
arr[:, :, 2] = np.where(top_hi, arr[:, :, 2] * 0.75 + 228 * 0.25, arr[:, :, 2])

arr[:, :, 3] = a_bg * 255
bg = save(arr, 'rev835_slot.webp')

# ---------- 填充：冷蓝玻璃，顶部高光，尖端微亮 ----------
a_f, d_f = rounded_mask(W, H, 6, inset=1.0)
body = vgrad([
    (0.0, (2, 12, 24)),      # 顶部 1px 暗边（凹槽感）
    (0.09, (122, 226, 252)),  # 高光
    (0.22, (72, 196, 244)),
    (0.50, (44, 152, 231)),
    (0.78, (30, 112, 199)),
    (0.92, (23, 86, 163)),
    (1.0, (14, 52, 104)),
])
arr2 = np.zeros((CH, CW, 4))
arr2[:, :, :3] = body[:, None, :]

# 左侧圆头比右侧略暗一点，右侧是推进的“能量前沿”稍亮
xx = (np.arange(CW) / CW)[None, :]
lead = np.clip((xx - 0.86) / 0.14, 0, 1)
arr2[:, :, 0] += lead * 40
arr2[:, :, 1] += lead * 30
arr2[:, :, 2] += lead * 14

# 底部 1px 压暗
bot = d_f > -1.0 * S
arr2[:, :, 0] = np.where(bot, arr2[:, :, 0] * 0.6, arr2[:, :, 0])
arr2[:, :, 1] = np.where(bot, arr2[:, :, 1] * 0.6, arr2[:, :, 1])
arr2[:, :, 2] = np.where(bot, arr2[:, :, 2] * 0.6, arr2[:, :, 2])

arr2[:, :, 3] = a_f * 255
fill = save(arr2, 'rev835_fill.webp')

# ---------- 预览：按真实几何 467x32（纹理 155x14 非等比拉伸） ----------
pw, ph = 467, 32
canvas = Image.new('RGBA', (1200, 260), (6, 12, 24, 255))
d = ImageDraw.Draw(canvas)
for i in range(70):
    rnd = np.random.RandomState(i * 7 + 3)
    x = int(rnd.randint(0, 1200)); y = int(rnd.randint(0, 260))
    b = int(rnd.randint(40, 120))
    d.point((x, y), (b, b + 30, b + 50, 255))

bg_big = bg.resize((pw, ph), Image.BILINEAR)
fill_big = fill.resize((pw, ph), Image.BILINEAR)

font = None
for fp in ['/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc', '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf']:
    try:
        font = ImageFont.truetype(fp, 15); break
    except Exception:
        pass

for idx, p in enumerate([0.0, 0.4, 0.72, 1.0]):
    oy = 20 + idx * 58
    canvas.alpha_composite(bg_big, (367, oy))
    fw = max(6, int(pw * p))
    piece = fill_big.resize((fw, ph), Image.BILINEAR)
    canvas.alpha_composite(piece, (367, oy))
    # 文字：白字黑描边，模拟引擎文字
    txt = '正在校验存档……  40 %'
    if font:
        d.text((410, oy + 9), txt, font=font, fill=(255, 255, 255, 255),
               stroke_width=2, stroke_fill=(0, 0, 0, 255))

canvas.resize((1200, 260), Image.LANCZOS).save('preview835.png')
print('slot', bg.size, 'fill', fill.size)
