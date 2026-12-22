#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""天启星盘 v30：圆盘层与文字层分别精修。

输入：
- v27 已分层圆盘 /workspace/work/v27_recovered/work/starplate_v27/*_disc.png
- 原始三帧 /workspace/work/slim/assets/www/assets/images/*.webp
- 游戏自带方正粗圆字体

输出只写入：
- /workspace/work/starplate_v30/
- /workspace/starplate_v30_*.png

不修改游戏目录、data.json、v27 或 v29。
"""
from pathlib import Path
import os
import numpy as np
import cv2
from PIL import Image, ImageDraw, ImageFont

ROOT = Path('/workspace')
SRC = ROOT / 'work/slim/assets/www/assets/images'
V27 = ROOT / 'work/v27_recovered/work/starplate_v27'
OUT = ROOT / 'work/starplate_v30'
OUT.mkdir(parents=True, exist_ok=True)

FONT = str(SRC.parent / 'fonts/c958cdf4.ttf')
TEXT = '天启星盘'
SS = 8

ORDER = ['3168340070', '1666869563', '2672359188']
DISABLED = '2672359188'
CFG = {
    '3168340070': dict(w=135, h0=120, shift=5, disabled=False, label='普通态'),
    '1666869563': dict(w=147, h0=133, shift=6, disabled=False, label='悬停 / 按下'),
    '2672359188': dict(w=135, h0=120, shift=5, disabled=True, label='禁用态'),
}

INK = (238, 243, 255, 255)
DIM = (164, 176, 202, 255)
GOLD = (255, 214, 126, 255)
BLUE = (126, 174, 255, 255)
SILVER = (214, 224, 240, 255)
BG = (16, 21, 33, 255)
PANEL = (28, 36, 54, 255)
BORDER = (74, 86, 116, 255)


# ------------------------------------------------------------ 基础工具
def font(size):
    return ImageFont.truetype(FONT, max(8, int(round(size))))


def save_bundle(arr, stem):
    png = OUT / f'{stem}.png'
    webp = OUT / f'{stem}.webp'
    Image.fromarray(arr, 'RGBA').save(png)
    Image.fromarray(arr, 'RGBA').save(
        webp, format='WEBP', lossless=True, quality=100, method=6, exact=True)
    back = np.array(Image.open(webp).convert('RGBA'))
    if back.shape != arr.shape or not np.array_equal(back, arr):
        raise RuntimeError(f'WebP 无损回读失败: {stem}')
    return png, webp


def checker(w, h, tile=5):
    im = Image.new('RGBA', (w, h), (238, 240, 246, 255))
    d = ImageDraw.Draw(im)
    c1 = (226, 231, 240, 255)
    c2 = (207, 214, 228, 255)
    for y in range(0, h, tile):
        for x in range(0, w, tile):
            c = c1 if ((x // tile + y // tile) % 2 == 0) else c2
            d.rectangle([x, y, x + tile - 1, y + tile - 1], fill=c)
    return im


def on_checker(im, tile=5):
    bg = checker(im.width, im.height, tile)
    bg.alpha_composite(im)
    return bg


def paste_center(board, pic, box):
    x0, y0, x1, y1 = box
    board.alpha_composite(pic, (x0 + (x1 - x0 - pic.width) // 2,
                                y0 + (y1 - y0 - pic.height) // 2))


# ------------------------------------------------------------ 原始标题掩码
def build_title_mask(arr):
    """从原始 WebP 提取蓝字核心和完整白边标题连通掩码。"""
    r = arr[..., 0].astype(np.int16)
    g = arr[..., 1].astype(np.int16)
    b = arr[..., 2].astype(np.int16)
    a = arr[..., 3].astype(np.int16)

    blue = ((a > 128) & (b > 180) & (b - r > 75) &
            (b - g > 45) & (r < 175)).astype(np.uint8)
    n, lab, stats, _ = cv2.connectedComponentsWithStats(blue, 8)
    blue_clean = np.zeros_like(blue)
    for i in range(1, n):
        if stats[i, cv2.CC_STAT_AREA] >= 20:
            blue_clean[lab == i] = 1
    blue = blue_clean.astype(bool)

    dist = cv2.distanceTransform((~blue).astype(np.uint8), cv2.DIST_L2, 3)
    mn = arr[..., :3].min(axis=2)
    mx = arr[..., :3].max(axis=2)
    white = ((a > 150) & (mn > 198) & ((mx - mn) < 55) & (dist <= 8))

    bd = cv2.dilate(blue.astype(np.uint8), np.ones((5, 5), np.uint8)).astype(bool)
    seed = cv2.morphologyEx((bd | white).astype(np.uint8),
                            cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
    n2, l2, _, _ = cv2.connectedComponentsWithStats(seed, 8)
    m = np.zeros_like(seed)
    for i in range(1, n2):
        comp = (l2 == i)
        if (comp & blue).any():
            m[comp] = 1
    m = cv2.dilate(m, np.ones((3, 3), np.uint8)).astype(bool)

    bys, _ = np.where(blue)
    ymin = int(bys.min()) if len(bys) else 0
    yy = np.mgrid[0:arr.shape[0], 0:arr.shape[1]][0]
    m &= yy >= max(0, ymin - 6)
    return m, blue


# ------------------------------------------------------------ 圆盘精修
def refine_disc(disc, disabled):
    """对 v27 圆盘层做边缘保护降噪、杂色中和与 Alpha 净化。"""
    out = disc.copy()
    h, w = out.shape[:2]
    a0 = out[..., 3]
    valid = a0 > 0
    rgb0 = out[..., :3]

    # 透明区域先由边缘颜色补全，避免双边滤波把黑色透明底混入轮廓。
    filled_rgb = cv2.inpaint(
        rgb0, (~valid).astype(np.uint8) * 255, 3, cv2.INPAINT_TELEA)
    lab = cv2.cvtColor(filled_rgb, cv2.COLOR_RGB2LAB).astype(np.float32)
    l_chan, a_chan, b_chan = cv2.split(lab)

    l_b = cv2.bilateralFilter(l_chan, 5, 15, 2.4)
    a_b = cv2.bilateralFilter(a_chan, 7, 9, 3.0)
    b_b = cv2.bilateralFilter(b_chan, 7, 9, 3.0)

    l_chan = l_chan * 0.32 + l_b * 0.68
    a_chan = a_chan * 0.30 + a_b * 0.70
    b_chan = b_chan * 0.30 + b_b * 0.70

    if disabled:
        # 禁用帧本来就应是银灰；彻底去掉压缩/抽层留下的橙棕边。
        a_chan[:] = 128.0
        b_chan[:] = 125.5
        l_chan = np.clip((l_chan - 128.0) * 1.07 + 128.0, 0, 255)
    else:
        # 普通/悬停帧保留红金材质，只轻微恢复饱和度。
        a_chan = 128.0 + ((a_chan - 128.0) * 0.55 + (a_b - 128.0) * 0.45) * 1.05
        b_chan = 128.0 + ((b_chan - 128.0) * 0.55 + (b_b - 128.0) * 0.45) * 1.05

    lab2 = cv2.merge([
        np.clip(l_chan, 0, 255).astype(np.uint8),
        np.clip(a_chan, 0, 255).astype(np.uint8),
        np.clip(b_chan, 0, 255).astype(np.uint8),
    ])
    rgb = cv2.cvtColor(lab2, cv2.COLOR_LAB2RGB)

    # 极轻微亮度锐化，抵消降噪带来的发软；不处理透明底。
    blur = cv2.GaussianBlur(rgb, (0, 0), 0.75)
    rgb = cv2.addWeighted(rgb, 1.14, blur, -0.14, 0)

    # 外轮廓黑边中的红/橙/蓝压缩杂色统一压回近黑。
    gray = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)
    edge_dist = cv2.distanceTransform(valid.astype(np.uint8), cv2.DIST_L2, 5)
    dirty_dark_edge = valid & (edge_dist <= 4.6) & (gray < 102)
    rgb[dirty_dark_edge] = (7, 7, 9)

    # Alpha 边缘做保边平滑；完全不透明的内部保持 255。
    a2 = cv2.bilateralFilter(a0, 5, 26, 2.1)
    a2[a0 == 255] = 255
    a2[~valid] = 0

    clean = np.dstack([rgb, a2])
    clean[~valid] = (0, 0, 0, 0)
    return clean.astype(np.uint8)


# ------------------------------------------------------------ 文字渲染
def _load_font(size_px):
    return ImageFont.truetype(FONT, max(8, int(round(size_px))))


def _render_glyph_crop(size_final):
    f = _load_font(size_final * SS)
    tmp = Image.new('L', (2200, 430), 0)
    d = ImageDraw.Draw(tmp)
    d.text((40, 30), TEXT, font=f, fill=255)
    a = np.array(tmp)
    ys, xs = np.where(a > 40)
    if len(xs) == 0:
        raise RuntimeError('empty glyph mask')
    return tmp.crop((int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1))


def glyph_core_for_box(tw, th):
    lo, hi, best = 12.0, 60.0, 30.0
    probe = Image.new('L', (16, 16), 0)
    pd = ImageDraw.Draw(probe)
    while lo <= hi:
        mid = (lo + hi) / 2
        f = _load_font(mid)
        if f.getlength(TEXT) <= tw:
            best = mid
            lo = mid + 0.25
        else:
            hi = mid - 0.25
    crop = _render_glyph_crop(best)
    crop = crop.resize((tw * SS, th * SS), Image.Resampling.LANCZOS)
    return (np.array(crop) > 112).astype(np.uint8)


def fill_holes(m):
    inv = (1 - m).astype(np.uint8)
    n, lab = cv2.connectedComponents(inv, connectivity=4)
    border = np.unique(np.concatenate([lab[0, :], lab[-1, :], lab[:, 0], lab[:, -1]]))
    holes = np.zeros_like(m)
    for i in range(1, n):
        if i not in border:
            holes[lab == i] = 1
    return (m | holes).astype(np.uint8)


def expand_mask(m, r_final):
    dist = cv2.distanceTransform((1 - m).astype(np.uint8), cv2.DIST_L2, 5)
    return (dist <= max(0.0, float(r_final)) * SS).astype(np.uint8)


def color_layer(sw, sh, m, color):
    layer = Image.new('RGBA', (sw, sh), tuple(color) + (255,))
    alpha = Image.fromarray((m.astype(np.uint8) * 255), 'L')
    out = Image.new('RGBA', (sw, sh), (0, 0, 0, 0))
    out.paste(layer, (0, 0), alpha)
    return out


def vertical_gradient(sw, sh, y0, y1, stops):
    g = Image.new('RGBA', (sw, sh), (0, 0, 0, 0))
    d = ImageDraw.Draw(g)
    span = max(1.0, y1 - y0)
    for y in range(sh):
        t = min(1.0, max(0.0, (y - y0) / span))
        col = stops[-1][1]
        for i in range(len(stops) - 1):
            t0, c0 = stops[i]
            t1, c1 = stops[i + 1]
            if t0 <= t <= t1:
                k = 0.0 if t1 == t0 else (t - t0) / (t1 - t0)
                col = tuple(int(c0[j] + (c1[j] - c0[j]) * k) for j in range(3))
                break
        d.line([(0, y), (sw - 1, y)], fill=tuple(col) + (255,))
    return g


def original_cloud_shifted(mask, cfg):
    w, h0, shift = cfg['w'], cfg['h0'], cfg['shift']
    h = h0 + shift
    final = np.zeros((h, w), np.uint8)
    final[shift:shift + h0] = mask.astype(np.uint8)
    ss = np.array(Image.fromarray(final * 255, 'L').resize(
        (w * SS, h * SS), Image.Resampling.NEAREST)) > 0
    return fill_holes(ss.astype(np.uint8))


def render_text_layer(cfg, title_mask, blue, style):
    w, h0, shift = cfg['w'], cfg['h0'], cfg['shift']
    h = h0 + shift
    sw, sh = w * SS, h * SS

    bys, bxs = np.where(blue)
    bx0, bx1 = int(bxs.min()), int(bxs.max()) + 1
    by0 = int(bys.min()) + shift
    by1 = int(bys.max()) + 1 + shift
    tw, th = bx1 - bx0, by1 - by0

    glyph = glyph_core_for_box(tw, th)
    core = np.zeros((sh, sw), np.uint8)
    core[by0 * SS:by1 * SS, bx0 * SS:bx1 * SS] = glyph
    filled = fill_holes(core)
    cloud = original_cloud_shifted(title_mask, cfg)

    base = Image.new('RGBA', (sw, sh), (0, 0, 0, 0))

    if style == 'blue':
        # 高分辨率几何白边：沿填实后的圆润字形外扩，轮廓比低清抽层更干净；
        # 不再直接复用带圆盘杂色的原始 RGB，也避免像素云团造成臃肿毛边。
        white = expand_mask(filled, 3.0)
        base.alpha_composite(color_layer(sw, sh, white, (255, 255, 255)))
        base.alpha_composite(color_layer(sw, sh, core, (0, 60, 255)))

    elif style == 'gold':
        outer = expand_mask(filled, 3.65)
        dark = expand_mask(filled, 2.0)
        base.alpha_composite(color_layer(sw, sh, outer, (255, 246, 214)))
        base.alpha_composite(color_layer(sw, sh, dark, (88, 50, 14)))
        ys, _ = np.where(core > 0)
        grad = vertical_gradient(
            sw, sh, int(ys.min()), int(ys.max()) + 1,
            [(0.0, (255, 248, 214)), (0.42, (246, 194, 78)),
             (0.76, (214, 142, 34)), (1.0, (142, 82, 18))])
        ink = Image.new('RGBA', (sw, sh), (0, 0, 0, 0))
        ink.paste(grad, (0, 0), Image.fromarray(core * 255, 'L'))
        base.alpha_composite(ink)

    elif style == 'silver':
        outer = expand_mask(filled, 3.5)
        dark = expand_mask(filled, 1.9)
        base.alpha_composite(color_layer(sw, sh, outer, (248, 251, 255)))
        base.alpha_composite(color_layer(sw, sh, dark, (76, 85, 101)))
        ys, _ = np.where(core > 0)
        grad = vertical_gradient(
            sw, sh, int(ys.min()), int(ys.max()) + 1,
            [(0.0, (255, 255, 255)), (0.46, (222, 229, 241)),
             (0.78, (181, 191, 207)), (1.0, (128, 138, 156))])
        ink = Image.new('RGBA', (sw, sh), (0, 0, 0, 0))
        ink.paste(grad, (0, 0), Image.fromarray(core * 255, 'L'))
        base.alpha_composite(ink)
    else:
        raise ValueError(style)

    return np.array(base.resize((w, h), Image.Resampling.LANCZOS), dtype=np.uint8)


# ------------------------------------------------------------ 构建三帧
def build_all():
    results = {}
    for name in ORDER:
        cfg = CFG[name]
        src = np.array(Image.open(SRC / f'{name}.webp').convert('RGBA'))
        v27_disc = np.array(Image.open(V27 / f'{name}_disc.png').convert('RGBA'))
        expected_h = cfg['h0'] + cfg['shift']
        if v27_disc.shape != (expected_h, cfg['w'], 4):
            raise RuntimeError(f'{name} v27 圆盘尺寸异常 {v27_disc.shape}')

        title_mask, blue = build_title_mask(src)
        disc_clean = refine_disc(v27_disc, cfg['disabled'])

        layers = {'disc': disc_clean}
        comps = {}
        for style in ('blue', 'gold'):
            tl = render_text_layer(cfg, title_mask, blue, style)
            layers[style] = tl
            comp = Image.alpha_composite(
                Image.fromarray(disc_clean, 'RGBA'), Image.fromarray(tl, 'RGBA'))
            comps[style] = np.array(comp, dtype=np.uint8)

        if cfg['disabled']:
            tl = render_text_layer(cfg, title_mask, blue, 'silver')
            layers['silver'] = tl
            comp = Image.alpha_composite(
                Image.fromarray(disc_clean, 'RGBA'), Image.fromarray(tl, 'RGBA'))
            comps['silver'] = np.array(comp, dtype=np.uint8)

        for stem, arr in [
            (f'{name}_disc_clean', disc_clean),
            (f'{name}_text_blue', layers['blue']),
            (f'{name}_text_gold', layers['gold']),
            (f'{name}_v30_blue', comps['blue']),
            (f'{name}_v30_gold', comps['gold']),
        ]:
            save_bundle(arr, stem)
        if cfg['disabled']:
            for stem, arr in [
                (f'{name}_text_silver', layers['silver']),
                (f'{name}_v30_silver', comps['silver']),
            ]:
                save_bundle(arr, stem)

        results[name] = {
            'cfg': cfg,
            'disc': disc_clean,
            'blue_layer': layers['blue'],
            'gold_layer': layers['gold'],
            'silver_layer': layers.get('silver'),
            'blue': comps['blue'],
            'gold': comps['gold'],
            'silver': comps.get('silver'),
        }
        print(f"[v30] {name} {cfg['label']} {cfg['w']}x{expected_h} "
              f"blue_core={int(blue.sum())} title_mask={int(title_mask.sum())}")
    return results


# ------------------------------------------------------------ 预览：圆盘
def make_disc_proof(res):
    z = 4
    margin, label_w, gap = 48, 176, 36
    tile_w = 147 * z
    w = margin + label_w + gap + tile_w + gap + tile_w + margin
    top, head_h = 150, 52
    row_pitch = 133 * z + 78
    h = top + head_h + len(ORDER) * row_pitch + 34
    board = Image.new('RGBA', (w, h), BG)
    d = ImageDraw.Draw(board)
    d.text((margin, 34), '天启星盘 UI · v30 圆盘层精细去杂色', font=font(38), fill=GOLD)
    d.text((margin, 91), '左：v27 分层圆盘；右：v30 保边降噪、轮廓杂色压制；禁用帧额外清除橙棕边并统一银灰。',
           font=font(20, ), fill=DIM)

    x_label = margin
    x_before = margin + label_w + gap
    x_after = x_before + tile_w + gap
    d.text((x_before, 132), 'v27 圆盘层', font=font(25), fill=DIM)
    d.text((x_after, 132), 'v30 纯净圆盘层', font=font(25), fill=GOLD)

    for r, name in enumerate(ORDER):
        cfg = CFG[name]
        y = top + head_h + r * row_pitch
        d.text((x_label, y + 20), cfg['label'], font=font(28), fill=INK)
        d.text((x_label, y + 62), f"{cfg['w']}×{cfg['h0']}", font=font(19), fill=DIM)

        before = Image.open(V27 / f'{name}_disc.png').convert('RGBA').crop(
            (0, 0, cfg['w'], cfg['h0']))
        after = Image.fromarray(res[name]['disc'], 'RGBA').crop(
            (0, 0, cfg['w'], cfg['h0']))
        for x, im in [(x_before, before), (x_after, after)]:
            pic = on_checker(im).resize((im.width * z, im.height * z), Image.Resampling.NEAREST)
            board.alpha_composite(pic, (x, y))
            d.rectangle([x, y, x + pic.width - 1, y + pic.height - 1], outline=BORDER, width=2)

    p = ROOT / 'starplate_v30_disc.png'
    board.convert('RGB').save(p, optimize=True)
    print('saved', p, board.size, p.stat().st_size)


# ------------------------------------------------------------ 预览：文字
def make_text_proof(res):
    z = 7
    crop_normal = (0, 80, 135, 125)
    crop_disabled = (0, 80, 135, 125)
    items = [
        ('旧抽层 · 顶部混入圆盘红/金/黑杂色',
         Image.open(V27 / '3168340070_text_original.png').convert('RGBA'), crop_normal),
        ('v30 A · 干净蓝白文字层', res['3168340070']['blue_layer'], crop_normal),
        ('v30 B · 金漆精修文字层', res['3168340070']['gold_layer'], crop_normal),
        ('v30 C · 禁用银灰文字层', res[DISABLED]['silver_layer'], crop_disabled),
    ]
    pads = 44
    head = 58
    cw = (crop_normal[2] - crop_normal[0]) * z
    ch = (crop_normal[3] - crop_normal[1]) * z
    gap_x, gap_y = 34, 34
    w = pads * 2 + 2 * cw + gap_x
    h = 158 + 2 * (head + ch) + gap_y + pads
    board = Image.new('RGBA', (w, h), BG)
    d = ImageDraw.Draw(board)
    d.text((pads, 34), '天启星盘 UI · v30 文字层净化与精细重绘', font=font(38), fill=GOLD)
    d.text((pads, 91), '不再直接使用带杂色的抽层 RGB；原版白边只提取为二值形状，蓝字/金漆/银灰均由高分辨率掩码重绘。',
           font=font(20), fill=DIM)

    for i, (title, arr, crop) in enumerate(items):
        row, col = divmod(i, 2)
        x = pads + col * (cw + gap_x)
        y = 142 + row * (head + ch + gap_y)
        color = BLUE if i == 1 else GOLD if i == 2 else SILVER if i == 3 else (220, 150, 150, 255)
        d.text((x, y), title, font=font(24), fill=color)
        im = (arr if isinstance(arr, Image.Image) else Image.fromarray(arr, 'RGBA')).crop(crop)
        pic = on_checker(im).resize((cw, ch), Image.Resampling.NEAREST)
        board.alpha_composite(pic, (x, y + head))
        d.rectangle([x, y + head, x + cw - 1, y + head + ch - 1], outline=BORDER, width=2)

    p = ROOT / 'starplate_v30_text.png'
    board.convert('RGB').save(p, optimize=True)
    print('saved', p, board.size, p.stat().st_size)


# ------------------------------------------------------------ 预览：总览
def make_overview(res):
    w = 2560
    margin, label_w, gap = 56, 142, 22
    cols = 4
    cw = (w - 2 * margin - label_w - (cols - 1) * gap) // cols
    top, head_h, card_h = 188, 54, 520
    row_gap = 24
    h = top + head_h + len(ORDER) * card_h + (len(ORDER) - 1) * row_gap + 118
    board = Image.new('RGBA', (w, h), BG)
    d = ImageDraw.Draw(board)
    d.text((margin, 38), '天启星盘 · v30 分层精修三态总览', font=font(46), fill=INK)
    d.text((margin + 2, 102), '列：纯净圆盘层 / A 蓝白合成 / B 金漆合成 / C 银灰合成（银灰仅用于禁用态）；行：普通、悬停按下、禁用。',
           font=font(22, ), fill=DIM)

    headers = [('纯净圆盘层', GOLD), ('A · 蓝白精修', BLUE),
               ('B · 金漆统一', GOLD), ('C · 银灰配套', SILVER)]
    gx0 = margin + label_w
    for c, (title, col) in enumerate(headers):
        x = gx0 + c * (cw + gap) + cw // 2
        d.text((x, top), title, font=font(29), fill=col, anchor='ma')

    for r, name in enumerate(ORDER):
        cfg = CFG[name]
        y = top + head_h + r * (card_h + row_gap)
        cy = y + card_h // 2
        d.text((margin + 2, cy - 34), cfg['label'], font=font(31), fill=INK)
        d.text((margin + 2, cy + 12), f"{cfg['w']}×{cfg['h0'] + cfg['shift']}",
               font=font(20), fill=DIM)

        pics = [res[name]['disc'], res[name]['blue'], res[name]['gold'], res[name]['silver']]
        for c, arr in enumerate(pics):
            x0 = gx0 + c * (cw + gap)
            box = (x0, y, x0 + cw, y + card_h)
            d.rounded_rectangle(box, radius=20, fill=(245, 247, 252, 255))
            if arr is None:
                d.rounded_rectangle(box, radius=20, outline=BORDER, width=2)
                d.text((x0 + cw // 2, cy - 16), '银灰配套', font=font(26), fill=(120, 132, 158, 255), anchor='ma')
                d.text((x0 + cw // 2, cy + 22), '仅禁用态', font=font(20), fill=(142, 152, 174, 255), anchor='ma')
                continue
            im = Image.fromarray(arr, 'RGBA')
            scale = min((cw - 44) / im.width, (card_h - 44) / im.height)
            pic = on_checker(im, tile=4).resize(
                (round(im.width * scale), round(im.height * scale)), Image.Resampling.LANCZOS)
            paste_center(board, pic, (x0 + 12, y + 12, x0 + cw - 12, y + card_h - 12))
            d.rounded_rectangle(box, radius=20, outline=BORDER, width=2)

    fy = h - 88
    d.line([margin, fy - 14, w - margin, fy - 14], fill=(42, 52, 78, 255), width=2)
    d.text((margin, fy), 'v30 仅生成预览、独立图层与无损 WebP；未替换游戏素材，未修改 data.json，未提交或发布。',
           font=font(21), fill=DIM)
    d.text((margin, fy + 34), '建议：普通/悬停优先 A 蓝白以延续原版识别；禁用态优先 C 银灰；B 金漆作为更华丽的统一风格备选。',
           font=font(21), fill=GOLD)

    p = ROOT / 'starplate_v30_overview.png'
    board.convert('RGB').save(p, optimize=True)
    print('saved', p, board.size, p.stat().st_size)


# ------------------------------------------------------------ 预览：实机局部
def make_mock():
    shot = Image.open(ROOT / 'work/starplate3.png').convert('RGB')
    ext = Image.new('RGB', (1200, 726), (255, 255, 255))
    ext.paste(shot, (0, 0))
    arr = np.array(ext)
    arr[585:700, 288:428] = 255
    base = Image.fromarray(arr).convert('RGBA')

    def mock_for(path):
        im = Image.open(path).convert('RGBA')
        im = im.resize((round(im.width * 0.88), round(im.height * 0.88)), Image.Resampling.LANCZOS)
        out = base.copy()
        out.alpha_composite(im, (296, 592))
        return out.convert('RGB')

    mocks = [
        ('普通态 · v30 A 蓝白', mock_for(OUT / '3168340070_v30_blue.png')),
        ('普通态 · v30 B 金漆', mock_for(OUT / '3168340070_v30_gold.png')),
        ('禁用态 · v30 C 银灰', mock_for(OUT / '2672359188_v30_silver.png')),
    ]
    crop = (285, 575, 475, 726)
    z = 4
    cw, ch = (crop[2] - crop[0]) * z, (crop[3] - crop[1]) * z
    w = cw + 72
    head, gap, pads = 54, 26, 36
    h = 118 + len(mocks) * (ch + head + gap) + pads
    board = Image.new('RGB', (w, h), (18, 23, 34))
    d = ImageDraw.Draw(board)
    d.text((pads, 32), '天启星盘 v30 · 实机比例局部模拟', font=font(34), fill=GOLD)
    d.text((pads, 78), '按 v27 相同 0.88× 比例与坐标贴回；仅用于检查可读性、边缘和实际位置。',
           font=font(19), fill=DIM)
    y = 118
    for title, im in mocks:
        d.text((pads, y), title, font=font(24), fill=INK)
        pic = im.crop(crop).resize((cw, ch), Image.Resampling.NEAREST)
        board.paste(pic, (pads, y + head))
        d.rectangle([pads, y + head, pads + cw - 1, y + head + ch - 1], outline=BORDER, width=2)
        y += ch + head + gap

    p = ROOT / 'starplate_v30_mock_zoom.png'
    board.save(p, optimize=True)
    print('saved', p, board.size, p.stat().st_size)


def verify_outputs():
    expected = [
        ROOT / 'starplate_v30_disc.png',
        ROOT / 'starplate_v30_text.png',
        ROOT / 'starplate_v30_overview.png',
        ROOT / 'starplate_v30_mock_zoom.png',
    ]
    for p in expected:
        im = Image.open(p)
        im.verify()
        im2 = Image.open(p)
        print('verify', p.name, im2.size, p.stat().st_size)
    for name in ORDER:
        for suffix in ['disc_clean.png', 'text_blue.png', 'text_gold.png',
                       'v30_blue.png', 'v30_gold.png', 'disc_clean.webp',
                       'text_blue.webp', 'text_gold.webp', 'v30_blue.webp', 'v30_gold.webp']:
            p = OUT / f'{name}_{suffix}'
            if not p.exists() or p.stat().st_size == 0:
                raise RuntimeError(f'missing output {p}')
    for suffix in ['text_silver.png', 'v30_silver.png', 'text_silver.webp', 'v30_silver.webp']:
        p = OUT / f'{DISABLED}_{suffix}'
        if not p.exists() or p.stat().st_size == 0:
            raise RuntimeError(f'missing disabled output {p}')


if __name__ == '__main__':
    result = build_all()
    make_disc_proof(result)
    make_text_proof(result)
    make_overview(result)
    make_mock()
    verify_outputs()
    print('V30_DONE')
