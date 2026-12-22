#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""天启星盘 v28：环境重置后的自包含分层重建版。

输入：游戏目录中三张原始 WebP（哈希未变）。
产出（/workspace/work/starplate_v28）：
  {name}_disc.png/webp            无文字圆盘层（径向/同行参考修复）
  {name}_text_original.png/webp   从原图抽出的原标题像素层（下移 k）
  {name}_text_blue.png/webp       蓝白精修文字层
  {name}_text_gold.png/webp       金漆统一文字层
  {name}_text_silver.png/webp     银灰配套文字层（仅禁用帧）
  {name}_v28_*.png/webp           圆盘 + 对应文字的合成稿

注意：旧 v10/v26/v27 脚本与 donor 图已随环境重置丢失，本脚本不依赖它们，
圆盘修复采用“同行双向插值 + 同半径角度参考”的轻量重建，用于分层方案目检。
"""
import os
import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

SRC = '/workspace/work/slim/assets/www/assets/images'
OUT = '/workspace/work/starplate_v28'
os.makedirs(OUT, exist_ok=True)

FONT_PATH = '/usr/share/fonts/opentype/noto-cjk-otf/NotoSansCJKsc-Bold.otf'
TEXT = '天启星盘'
SS = 8

CFG = {
    '3168340070': dict(k=5, cx=63.56, cy=60.71, Rg=43.45, disabled=False),
    '2672359188': dict(k=5, cx=63.56, cy=60.71, Rg=43.45, disabled=True),
    '1666869563': dict(k=6, cx=69.50, cy=67.68, Rg=48.19, disabled=False),
}
ORDER = ['3168340070', '1666869563', '2672359188']

BLUE_STOPS = [
    (0.00, (42, 102, 255)),
    (0.42, (17, 66, 244)),
    (0.74, (8, 45, 218)),
    (1.00, (3, 26, 174)),
]
GOLD_STOPS = [
    (0.00, (255, 246, 190)),
    (0.24, (250, 214, 105)),
    (0.58, (220, 153, 38)),
    (0.82, (174, 105, 22)),
    (1.00, (116, 67, 13)),
]
SILVER_STOPS = [
    (0.00, (255, 255, 255)),
    (0.38, (232, 236, 242)),
    (0.72, (184, 193, 205)),
    (1.00, (126, 137, 153)),
]


def load_rgba(path):
    return np.array(Image.open(path).convert('RGBA'), dtype=np.uint8)


def save_bundle(arr, stem):
    png = os.path.join(OUT, stem + '.png')
    webp = os.path.join(OUT, stem + '.webp')
    Image.fromarray(arr, 'RGBA').save(png)
    Image.fromarray(arr, 'RGBA').save(
        webp, format='WEBP', lossless=True, quality=100, method=6, exact=True)
    back = np.array(Image.open(webp).convert('RGBA'))
    if back.shape != arr.shape or not np.array_equal(back, arr):
        raise RuntimeError(f'WebP 回读不一致: {stem}')
    return png, webp


def build_masks(arr):
    """返回 (text_mask, blue_f)。

    text_mask 只包含蓝色字形核心 + 紧贴的白色描边 + 1px 抗锯齿，
    尽量不把白边外侧的罗盘金/红/灰高光纳入，避免文字层带彩色碎片、
    圆盘修复区被无谓扩大。
    """
    h, w = arr.shape[:2]
    a = arr[..., 3]
    r = arr[..., 0].astype(int)
    g = arr[..., 1].astype(int)
    b = arr[..., 2].astype(int)

    blue = ((a > 128) & (b > 180) & (b - r > 75) &
            (b - g > 45) & (r < 175)).astype('uint8')
    n, lab, stats, _ = cv2.connectedComponentsWithStats(blue, 8)
    blue_f = np.zeros((h, w), bool)
    for i in range(1, n):
        if stats[i, cv2.CC_STAT_AREA] >= 20:
            blue_f[lab == i] = True

    if not blue_f.any():
        raise RuntimeError('未检测到蓝色标题核心')

    bys, _ = np.where(blue_f)
    blue_ymin = int(bys.min())

    # 距蓝色核心 <=8 的严格白/浅蓝白描边（排除金色/灰色罗盘高光）
    dist = cv2.distanceTransform((~blue_f).astype('uint8'), cv2.DIST_L2, 5)
    near = dist <= 8.0
    mx = np.maximum.reduce([r, g, b])
    mn = np.minimum.reduce([r, g, b])
    white_strict = ((a > 150) & (mn > 198) & ((mx - mn) < 55) & near)

    blue_d = cv2.dilate(
        blue_f.astype('uint8'), np.ones((5, 5), np.uint8), iterations=1).astype(bool)
    sel = (blue_d | white_strict).astype('uint8')
    sel = cv2.morphologyEx(
        sel, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8), iterations=1)

    # 连通域必须含蓝色核心，防止远处白色高光被桥接进来
    n2, lab2, _, _ = cv2.connectedComponentsWithStats(sel, 8)
    keep = np.zeros((h, w), bool)
    for i in range(1, n2):
        comp = lab2 == i
        if (comp & blue_f).any():
            keep |= comp

    # 锚定标题纵向范围：排除禁用帧灰色圆盘上部的误检高光
    yy = np.arange(h)[:, None]
    keep &= yy >= max(0, blue_ymin - 4)

    # 外扩 1px 吸收抗锯齿边缘（仅此一次，避免吃进罗盘）
    text_mask = cv2.dilate(
        keep.astype('uint8'), np.ones((3, 3), np.uint8), iterations=1).astype(bool)
    return text_mask, blue_f


def repair_disc(arr, mask, cfg):
    """用同行插值 + 同半径角度参考修复标题覆盖区，返回无文字圆盘。"""
    h, w = arr.shape[:2]
    cx, cy, rg = cfg['cx'], cfg['cy'], cfg['Rg']
    yy, xx = np.mgrid[0:h, 0:w]
    dx = xx - cx
    dy = yy - cy
    rad = np.sqrt(dx * dx + dy * dy)
    theta = np.arctan2(dy, dx)  # 弧度，0=右，pi/2=下

    rgb = arr[..., :3].astype(np.float32)
    lab = cv2.cvtColor(arr[..., :3], cv2.COLOR_RGB2LAB).astype(np.float32)
    alpha = arr[..., 3]

    valid = (~mask) & (alpha > 200)

    # 按 0.5px 半径建参考箱
    bins = {}
    vys, vxs = np.where(valid)
    for vy, vx in zip(vys, vxs):
        key = int(round(rad[vy, vx] * 2.0))
        bins.setdefault(key, []).append((
            theta[vy, vx], lab[vy, vx], alpha[vy, vx]))

    def ring_ref(py, px, red_only=False):
        """同半径（±1.5px）环上、角度最近的干净像素的 Lab 中位数。

        中位数对环上的金色三角/黑描边等异常材质更稳健；red_only 时优先
        筛选红色珐琅候选，避免底部红环被金/棕材质污染。
        """
        key = int(round(rad[py, px] * 2.0))
        want = theta[py, px]
        rows = []
        for dk in (0, 1, -1, 2, -2, 3, -3):
            rows.extend(bins.get(key + dk, ()))
        if not rows:
            return None
        arr_ref = np.array(
            [(th, float(c[0]), float(c[1]), float(c[2]), al)
             for th, c, al in rows], np.float32)
        d = np.abs((arr_ref[:, 0] - want + np.pi) % (2 * np.pi) - np.pi)
        keep_d = d <= 2.10  # ±120°
        arr_ref = arr_ref[keep_d]
        d = d[keep_d]
        if len(arr_ref) == 0:
            return None
        order = np.argsort(d)
        pool = arr_ref[order[:80]]
        if red_only:
            # OpenCV Lab：a 列偏高为红，且 a-b 为正
            red = pool[(pool[:, 2] > 145) & (pool[:, 2] - pool[:, 3] > 5)]
            if len(red) >= 10:
                pool = red
        sel = pool[:36]
        return np.median(sel[:, 1:4], axis=0), float(np.median(sel[:, 4]))

    out = arr.copy()
    mys, mxs = np.where(mask)
    for y in range(h):
        xs_row = np.where(mask[y])[0]
        if len(xs_row) == 0:
            continue
        # 拆成连续段
        segs = []
        l = int(xs_row[0])
        prev = l
        for x in xs_row[1:]:
            x = int(x)
            if x == prev + 1:
                prev = x
            else:
                segs.append((l, prev))
                l = prev = x
        segs.append((l, prev))

        for lx, rx in segs:
            xl = lx - 1
            while xl >= 0 and not valid[y, xl]:
                xl -= 1
            xr = rx + 1
            while xr < w and not valid[y, xr]:
                xr += 1

            for x in range(lx, rx + 1):
                r_here = rad[y, x]
                if r_here > rg + 9.0:
                    out[y, x] = (0, 0, 0, 0)
                    continue

                fill_lab = None
                fill_a = 255.0
                # 只有左右参考距离足够近时才使用行插值，避免横跨全宽的假渐变
                near_span = xl >= 0 and xr < w and 0 < (xr - xl) <= 45

                def row_interp():
                    t = (x - xl) / max(1, xr - xl)
                    return (lab[y, xl] * (1 - t) + lab[y, xr] * t,
                            float(alpha[y, xl]) * (1 - t) + float(alpha[y, xr]) * t)

                if r_here >= 27.0:
                    # 外环/中环：同半径环参考优先，保持红珐琅/金环/黑描边的环向材质
                    red_zone = 30.0 <= r_here <= 41.0 and dy[y, x] > 0
                    ref = ring_ref(y, x, red_only=red_zone)
                    if ref is not None:
                        fill_lab, fill_a = ref
                    elif near_span:
                        fill_lab, fill_a = row_interp()
                else:
                    # 中心盘区域：局部行插值优先，环参考兜底
                    if near_span:
                        fill_lab, fill_a = row_interp()
                    else:
                        ref = ring_ref(y, x)
                        if ref is not None:
                            fill_lab, fill_a = ref

                if fill_lab is None:
                    # 最后兜底：同列向上找最近干净像素
                    yu = y - 1
                    while yu >= 0 and not valid[yu, x]:
                        yu -= 1
                    if yu >= 0:
                        fill_lab = lab[yu, x]
                        fill_a = float(alpha[yu, x])
                    else:
                        out[y, x] = (0, 0, 0, 0)
                        continue

                fill_lab_img = np.clip(fill_lab[None, None, :], 0, 255).astype(np.uint8)
                fill_rgb = cv2.cvtColor(fill_lab_img, cv2.COLOR_LAB2RGB)[0, 0]
                out[y, x, 0] = int(fill_rgb[0])
                out[y, x, 1] = int(fill_rgb[1])
                out[y, x, 2] = int(fill_rgb[2])
                out[y, x, 3] = int(np.clip(fill_a, 0, 255))

    # 素材为硬边像素风：mask 已外扩 1px 覆盖 AA，不再做整圈高斯模糊，
    # 避免把修复色扩散成小尖刺/糊边。
    return out


def gradient_array(w, h, stops):
    ys = np.linspace(0, 1, h, dtype=np.float32)
    pos = np.array([p for p, _ in stops], np.float32)
    cols = np.array([c for _, c in stops], np.float32)
    g = np.empty((h, w, 3), np.uint8)
    for c in range(3):
        line = np.interp(ys, pos, cols[:, c]).astype(np.uint8)
        g[..., c] = np.repeat(line[:, None], w, axis=1)
    return g


def color_mask(m, rgb):
    arr = np.zeros((m.shape[0], m.shape[1], 4), np.uint8)
    arr[..., 0] = rgb[0]
    arr[..., 1] = rgb[1]
    arr[..., 2] = rgb[2]
    arr[..., 3] = m
    return arr


def fit_font(draw, tw, th, stroke_s):
    best = None
    for size in range(10 * SS, 76 * SS + 1, 2):
        font = ImageFont.truetype(FONT_PATH, size)
        b = draw.textbbox((0, 0), TEXT, font=font, stroke_width=stroke_s)
        if b[2] - b[0] <= tw and b[3] - b[1] <= th:
            best = (font, b)
        elif best is not None:
            break
    if best is None:
        raise RuntimeError('字体适配失败')
    return best


def render_text_layer(ch, cw, box, style):
    x0, y0, x1, y1 = box
    bw, bh = x1 - x0, y1 - y0
    tw, th = bw * SS, bh * SS
    scale = bh / 39.0

    if style == 'blue':
        outer_w, outer_col = 3.05 * scale, (249, 252, 255)
        mid_w, mid_col, stops = 0.0, None, BLUE_STOPS
    elif style == 'gold':
        outer_w, outer_col = 4.15 * scale, (255, 244, 202)
        mid_w, mid_col, stops = 2.35 * scale, (83, 47, 12), GOLD_STOPS
    elif style == 'silver':
        outer_w, outer_col = 4.05 * scale, (247, 250, 255)
        mid_w, mid_col, stops = 2.30 * scale, (78, 87, 101), SILVER_STOPS
    else:
        raise ValueError(style)

    probe = Image.new('L', (16, 16), 0)
    pd = ImageDraw.Draw(probe)
    outer_s = int(round(outer_w * SS))
    font, fbox = fit_font(pd, tw, th, outer_s)

    pad = outer_s + 24 * SS
    tmp_w = (fbox[2] - fbox[0]) + pad * 2
    tmp_h = (fbox[3] - fbox[1]) + pad * 2
    origin = (pad - fbox[0], pad - fbox[1])

    def make_mask(stroke_final):
        sw = int(round(stroke_final * SS))
        im = Image.new('L', (tmp_w, tmp_h), 0)
        d = ImageDraw.Draw(im)
        d.text(origin, TEXT, font=font, fill=255,
               stroke_width=sw, stroke_fill=255)
        return im

    outer_im = make_mask(outer_w)
    crop = outer_im.getbbox()
    if crop is None:
        raise RuntimeError('文字外框为空')

    def norm(im):
        return np.array(im.crop(crop).resize((tw, th), Image.LANCZOS), np.uint8)

    outer_a = norm(outer_im)
    inner_a = norm(make_mask(0.0))

    sheet = Image.new('RGBA', (tw, th), (0, 0, 0, 0))
    sheet.alpha_composite(Image.fromarray(color_mask(outer_a, outer_col), 'RGBA'))
    if mid_w > 0:
        mid_a = norm(make_mask(mid_w))
        sheet.alpha_composite(Image.fromarray(color_mask(mid_a, mid_col), 'RGBA'))

    fill = np.zeros((th, tw, 4), np.uint8)
    fill[..., :3] = gradient_array(tw, th, stops)
    fill[..., 3] = inner_a
    sheet.alpha_composite(Image.fromarray(fill, 'RGBA'))

    patch = sheet.resize((bw, bh), Image.LANCZOS)
    layer = Image.new('RGBA', (cw, ch), (0, 0, 0, 0))
    layer.alpha_composite(patch, (x0, y0))
    return np.array(layer, np.uint8)


def over(dst, src):
    """标准 alpha over（src 覆盖 dst）。"""
    sa = src[..., 3:4].astype(np.float32) / 255.0
    da = dst[..., 3:4].astype(np.float32) / 255.0
    out_a = sa + da * (1 - sa)
    with np.errstate(divide='ignore', invalid='ignore'):
        rgb = (src[..., :3].astype(np.float32) * sa +
               dst[..., :3].astype(np.float32) * da * (1 - sa)) / np.maximum(out_a, 1e-6)
    out = np.zeros_like(dst)
    out[..., :3] = np.clip(rgb, 0, 255).astype(np.uint8)
    out[..., 3] = np.clip(out_a[..., 0] * 255, 0, 255).astype(np.uint8)
    return out


def main():
    summary = []
    for name in ORDER:
        cfg = CFG[name]
        k = cfg['k']
        orig = load_rgba(os.path.join(SRC, name + '.webp'))
        h0, w = orig.shape[:2]

        text_mask, blue = build_masks(orig)
        disc0 = repair_disc(orig, text_mask, cfg)

        h = h0 + k
        disc = np.zeros((h, w, 4), np.uint8)
        disc[:h0] = disc0

        text_orig = np.zeros((h, w, 4), np.uint8)
        text_orig[k:k + h0] = np.where(
            text_mask[..., None], orig, 0).astype(np.uint8)

        ys, xs = np.where(text_orig[..., 3] > 0)
        box = (int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1)

        layers = {
            'blue': render_text_layer(h, w, box, 'blue'),
            'gold': render_text_layer(h, w, box, 'gold'),
        }
        if cfg['disabled']:
            layers['silver'] = render_text_layer(h, w, box, 'silver')

        save_bundle(disc, f'{name}_disc')
        save_bundle(text_orig, f'{name}_text_original')
        save_bundle(over(disc, text_orig), f'{name}_v28_original_split')

        for style, layer in layers.items():
            save_bundle(layer, f'{name}_text_{style}')
            save_bundle(over(disc, layer), f'{name}_v28_{style}')

        blue_in_mask = int((blue & text_mask).sum())
        summary.append((name, f'{w}x{h}', box, int(text_mask.sum()), blue_in_mask))
        print(f'[v28] {name}: size={w}x{h} box={box} '
              f'mask={int(text_mask.sum())} blue_in_mask={blue_in_mask}')

    print('[v28] done ->', OUT)
    for row in summary:
        print('  ', row)


if __name__ == '__main__':
    main()
