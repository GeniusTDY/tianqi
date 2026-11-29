import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

FONT = 'slim/assets/www/assets/fonts/c958cdf4.ttf'
SS = 8  # supersample

GRAD = [
    (0.00, (158, 224, 252)),
    (0.22, (104, 200, 250)),
    (0.45, (48, 158, 240)),
    (0.68, (20, 110, 210)),
    (0.88, (12, 82, 172)),
    (1.00, (8, 60, 130)),
]


def _font(size_px):
    return ImageFont.truetype(FONT, size_px)


def render_label(text, size, disp_scale=1.0):
    """返回 RGBA 文本贴图（含白描边、黑外描边、黑色软阴影），约以 ink 为基准。"""
    S = size * SS
    # 屏幕统一：白描边 2px、黑 0.85px、阴影 blur 2.2 / offset 1.6，按显示缩放折算到贴图
    w_white = max(1, round(1.4 / disp_scale * SS))
    w_black = max(1, round(0.6 / disp_scale * SS))
    blur = max(1, round(2.0 / disp_scale * SS))
    dy = round(1.6 / disp_scale * SS)

    pad = w_white + w_black + blur * 3 + abs(dy) + 8
    W = int(S * len(text) * 1.2) + pad * 2
    H = int(S * 1.5) + pad * 2

    f = _font(S)
    # 黑色外描边 = 文字 + 全宽描边
    im_black = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(im_black)
    d.text((W // 2, H // 2), text, font=f, fill=(0, 0, 0, 255), anchor='mm',
           stroke_width=w_white + w_black, stroke_fill=(0, 0, 0, 255))

    # 白色描边
    im_white = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(im_white)
    d.text((W // 2, H // 2), text, font=f, fill=(255, 255, 255, 255), anchor='mm',
           stroke_width=w_white, stroke_fill=(255, 255, 255, 255))

    # 渐变填充（无描边）
    im_fill = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(im_fill)
    d.text((W // 2, H // 2), text, font=f, fill=(255, 255, 255, 255), anchor='mm')

    # 阴影：黑描边轮廓整体模糊
    shadow = im_black.filter(ImageFilter.GaussianBlur(blur))
    sh = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    sh.paste(shadow, (0, dy), shadow.split()[3])
    # 把阴影染成 35% 黑
    sa = sh.split()[3].point(lambda v: int(v * 0.32))
    sh.putalpha(sa)

    out = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    out.alpha_composite(sh)
    out.alpha_composite(im_black)
    out.alpha_composite(im_white)

    # 渐变贴到 no-stroke 文字 mask 上
    mask = im_fill.split()[3]
    ys = np.arange(H)
    t = np.clip((ys - (H / 2 - S * 0.5)) / (S * 1.0), 0, 1)
    grad = np.zeros((H, 3))
    for i in range(len(GRAD) - 1):
        p0, c0 = GRAD[i]
        p1, c1 = GRAD[i + 1]
        m = (t >= p0) & (t <= p1)
        k = (t[m] - p0) / max(p1 - p0, 1e-9)
        for ch in range(3):
            grad[m, ch] = c0[ch] + (c1[ch] - c0[ch]) * k
    gimg = Image.new('RGBA', (W, H))
    ga = np.dstack([np.repeat(grad[:, None, :], W, axis=1), np.ones((H, W)) * 255]).astype(np.uint8)
    gimg = Image.fromarray(ga, 'RGBA')
    gimg.putalpha(mask)
    out.alpha_composite(gimg)

    # 裁剪到有效区域
    bb = out.split()[3].getbbox()
    out = out.crop(bb)

    # 降采样
    out = out.resize((max(1, out.width // SS), max(1, out.height // SS)), Image.LANCZOS)
    return out


def compose(base_path, text, size, top, center_x, bottom, out_path, disp_scale=1.0):
    im = Image.open(base_path).convert('RGBA')
    a = np.asarray(im).copy()
    a[top:, :, 3] = 0
    im = Image.fromarray(a, 'RGBA')

    lab = render_label(text, size, disp_scale)
    x = int(round(center_x - lab.width / 2))
    y = int(round(bottom - lab.height + 1))
    im.alpha_composite(lab, (x, y))
    im.save(out_path, format='WEBP', lossless=True, quality=100, method=6)
    print(out_path, im.size, 'label', lab.size, 'at', x, y)
    return im


if __name__ == '__main__':
    compose('fullassets/2316322479.webp', '信息卡', 26, 84, 67.5, 125, 'test_info_rebuilt.webp')
    a = Image.open('fullassets/2316322479.webp').convert('RGBA').crop((0, 70, 139, 137))
    b = Image.open('test_info_rebuilt.webp').convert('RGBA').crop((0, 70, 139, 137))
    sheet = Image.new('RGBA', (139 * 2 * 5 + 30, 67 * 5), (28, 32, 40, 255))
    for i, c in enumerate((a, b)):
        sheet.alpha_composite(c.resize((c.width * 5, c.height * 5), Image.LANCZOS), (i * (c.width * 5 + 30), 0))
    sheet.save('cmp_info_label.png')
