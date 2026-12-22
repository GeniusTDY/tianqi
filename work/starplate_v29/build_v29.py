#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
天启星盘 v29 精简自包含重建（环境快照回滚后的恢复版）
链路：原始 WebP -> 蓝字/白边掩码 -> 环中位数补圆盘 -> 蓝白/金漆/银灰文字层 -> 合成三帧 -> 预览图
只写 /workspace/work/starplate_v29 与 /workspace/starplate_v29_*.png，不修改游戏目录。
"""
import os
import math
import numpy as np
import cv2
from PIL import Image, ImageDraw, ImageFont

SRC = '/workspace/work/slim/assets/www/assets/images'
OUT = '/workspace/work/starplate_v29'
ROOT = '/workspace'
os.makedirs(OUT, exist_ok=True)

FB = '/workspace/work/slim/assets/www/assets/fonts/c958cdf4.ttf'  # 方正粗圆 FZCuYuan-M03S：最接近原版圆厚标题
FB_FALLBACK = '/usr/share/fonts/opentype/noto-cjk-otf/NotoSansCJKsc-Bold.otf'
TEXT = '天启星盘'
SS = 8  # 超采样倍数

CFG = {
    '3168340070': dict(cx=63.56, cy=60.71, Rg=43.45, W=135, H=120, disabled=False),
    '2672359188': dict(cx=63.56, cy=60.71, Rg=43.45, W=135, H=120, disabled=True),
    '1666869563': dict(cx=69.50, cy=67.68, Rg=48.19, W=147, H=133, disabled=False),
}
ORDER = ['3168340070', '1666869563', '2672359188']


# ---------------------------------------------------------------- 文字掩码
def build_mask(arr):
    R = arr[..., 0].astype(np.int16)
    G = arr[..., 1].astype(np.int16)
    B = arr[..., 2].astype(np.int16)
    A = arr[..., 3].astype(np.int16)
    blue = ((A > 128) & (B > 180) & (B - R > 75) & (B - G > 45) & (R < 175)).astype(np.uint8)
    n, lab, stats, _ = cv2.connectedComponentsWithStats(blue, 8)
    bm = np.zeros_like(blue)
    for i in range(1, n):
        if stats[i, cv2.CC_STAT_AREA] >= 20:
            bm[lab == i] = 1
    blue = bm.astype(bool)

    dist = cv2.distanceTransform((~blue).astype(np.uint8), cv2.DIST_L2, 3)
    mn = arr[..., :3].min(axis=2)
    mx = arr[..., :3].max(axis=2)
    white = ((A > 150) & (mn > 198) & ((mx - mn) < 55) & (dist <= 8))

    bd = cv2.dilate(blue.astype(np.uint8), np.ones((5, 5), np.uint8)).astype(bool)
    seed = cv2.morphologyEx((bd | white).astype(np.uint8), cv2.MORPH_CLOSE,
                            np.ones((3, 3), np.uint8))
    n2, l2, _, _ = cv2.connectedComponentsWithStats(seed, 8)
    m = np.zeros_like(seed)
    for i in range(1, n2):
        comp = (l2 == i)
        if (comp & blue).any():
            m[comp] = 1
    m = cv2.dilate(m, np.ones((3, 3), np.uint8)).astype(bool)

    bys, bxs = np.where(blue)
    ymin = int(bys.min()) if len(bys) else 0
    yy = np.mgrid[0:arr.shape[0], 0:arr.shape[1]][0]
    m = m & (yy >= max(0, ymin - 6))
    return m, blue


# ---------------------------------------------------------------- 圆盘修复
def repair_disc(arr, mask, cfg):
    h, w = arr.shape[:2]
    cx, cy, Rg = cfg['cx'], cfg['cy'], cfg['Rg']
    alpha = arr[..., 3].copy()
    lab = cv2.cvtColor(arr[..., :3], cv2.COLOR_RGB2LAB).astype(np.float32)

    yy, xx = np.mgrid[0:h, 0:w]
    rr = np.sqrt((xx - cx) ** 2 + (yy - cy) ** 2)
    th = np.arctan2(yy - cy, xx - cx)
    good = (~mask) & (alpha > 200)

    rb = np.round(rr * 2).astype(int)
    refs = {}
    gy, gx = np.where(good)
    for y, x in zip(gy, gx):
        refs.setdefault(int(rb[y, x]), []).append(
            (th[y, x], lab[y, x, 0], lab[y, x, 1], lab[y, x, 2]))
    refs = {k: np.array(v) for k, v in refs.items()}

    out = lab.copy()
    mys, mxs = np.where(mask)
    for y, x in zip(mys, mxs):
        if rr[y, x] > Rg + 9:
            alpha[y, x] = 0
            continue
        fill = None
        key = int(rb[y, x])
        cand = [refs[k] for k in (key - 1, key, key + 1) if k in refs]
        if cand:
            c = np.concatenate(cand, axis=0)
            dth = np.abs((c[:, 0] - th[y, x] + math.pi) % (2 * math.pi) - math.pi)
            sel = c[dth <= 2.10]
            if len(sel) >= 8:
                fill = np.median(sel[:, 1:4], axis=0)
        if fill is None:
            row_gx = np.where(good[y])[0]
            if len(row_gx):
                lx = row_gx[row_gx < x]
                rx = row_gx[row_gx > x]
                if len(lx) and len(rx) and (rx[0] - lx[-1]) <= 45:
                    x0, x1 = lx[-1], rx[0]
                    t = (x - x0) / (x1 - x0)
                    fill = lab[y, x0] * (1 - t) + lab[y, x1] * t
        if fill is None:
            for y2 in range(y - 1, -1, -1):
                if good[y2, x]:
                    fill = lab[y2, x]
                    break
        if fill is None and key in refs:
            fill = np.median(refs[key][:, 1:4], axis=0)
        if fill is not None:
            out[y, x] = fill
            alpha[y, x] = 255

    rgb = cv2.cvtColor(np.clip(out, 0, 255).astype(np.uint8), cv2.COLOR_LAB2RGB)
    return np.dstack([rgb, alpha])


# ---------------------------------------------------------------- 文字渲染
def _load_title_font(size_px):
    return ImageFont.truetype(FB, max(8, int(round(size_px))))


def _render_glyph_crop(size_final):
    """高分辨率渲染标题，返回裁剪后的字形 L 掩码（SS 分辨率）。"""
    f = _load_title_font(size_final * SS)
    tmp = Image.new('L', (2200, 420), 0)
    d = ImageDraw.Draw(tmp)
    d.text((40, 30), TEXT, font=f, fill=255)
    a = np.array(tmp)
    ys, xs = np.where(a > 40)
    if len(xs) == 0:
        raise RuntimeError('empty glyph mask')
    return tmp.crop((int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1))


def _core_mask(blue, W, H):
    """方正粗圆渲染后，把字形掩码归一化到该帧原版蓝色核心 bbox（1:1 几何校准）。"""
    bys, bxs = np.where(blue)
    bx0, bx1 = int(bxs.min()), int(bxs.max())
    by0, by1 = int(bys.min()), int(bys.max())
    tw, th = bx1 - bx0 + 1, by1 - by0 + 1
    # 选前进宽度接近原版蓝核宽的字号（最终像素）
    lo, hi, best = 12.0, 60.0, 30.0
    while lo <= hi:
        mid = (lo + hi) / 2
        w = _load_title_font(mid * SS).getlength(TEXT) / SS
        if w <= tw:
            best = mid
            lo = mid + 0.25
        else:
            hi = mid - 0.25
    crop = _render_glyph_crop(best).resize((tw * SS, th * SS), Image.LANCZOS)
    cm = (np.array(crop) > 110).astype(np.uint8)
    full = np.zeros((H * SS, W * SS), np.uint8)
    full[by0 * SS:(by0 + th) * SS, bx0 * SS:(bx0 + tw) * SS] = cm
    return full, (bx0, by0, tw, th)


def _fill_holes(m):
    """填实被笔画包围的字谷（如 启 口、星 日、盘 皿），让衬底层统一兜底。"""
    inv = (1 - m).astype(np.uint8)
    n, lab = cv2.connectedComponents(inv, connectivity=4)
    border = np.unique(np.concatenate([lab[0, :], lab[-1, :], lab[:, 0], lab[:, -1]]))
    holes = np.zeros_like(m)
    for i in range(1, n):
        if i not in border:
            holes[lab == i] = 1
    return (m | holes).astype(np.uint8)


def _expand(m, r_final):
    """从形状边缘向外欧氏膨胀 r_final 个最终像素（输入/输出均为 SS 分辨率 0/1）。"""
    dist = cv2.distanceTransform((1 - m).astype(np.uint8), cv2.DIST_L2, 5)
    return (dist <= max(0.0, float(r_final)) * SS).astype(np.uint8)


def _vgrad(size_ss, y0, y1, stops):
    Wss, Hss = size_ss
    g = Image.new('RGBA', (Wss, Hss), (0, 0, 0, 0))
    d = ImageDraw.Draw(g)
    span = max(1.0, y1 - y0)
    for y in range(Hss):
        t = min(1.0, max(0.0, (y - y0) / span))
        for i in range(len(stops) - 1):
            t0, c0 = stops[i]
            t1, c1 = stops[i + 1]
            if t0 <= t <= t1:
                k = 0.0 if t1 == t0 else (t - t0) / (t1 - t0)
                col = tuple(int(c0[j] + (c1[j] - c0[j]) * k) for j in range(3))
                break
        else:
            col = stops[-1][1]
        d.line([(0, y), (Wss - 1, y)], fill=col + (255,))
    return g


def _color_layer(size_ss, mask, color):
    layer = Image.new('RGBA', size_ss, color + (255,))
    out = Image.new('RGBA', size_ss, (0, 0, 0, 0))
    out.paste(layer, (0, 0), mask)
    return out


# layers 按“外 → 内”叠加，半径为相对填实字形的膨胀量（最终像素）
STYLES = {
    'blue': dict(kind='flat', core=(0, 60, 255),
                 layers=[(3.4, (255, 255, 255))]),
    'gold': dict(kind='grad',
                 stops=[(0.0, (255, 248, 214)), (0.45, (244, 190, 74)), (1.0, (150, 92, 24))],
                 layers=[(6.4, (255, 245, 206)),
                         (3.9, (88, 50, 14))]),
    'silver': dict(kind='grad',
                   stops=[(0.0, (252, 253, 255)), (0.5, (206, 214, 230)), (1.0, (132, 140, 160))],
                   layers=[(5.8, (230, 236, 248)),
                           (3.5, (78, 84, 100))]),
}


def render_text_layer(cfg, mask, blue, style_name):
    W, H = cfg['W'], cfg['H']
    sw, sh = W * SS, H * SS
    style = STYLES[style_name]

    core, _box = _core_mask(blue, W, H)
    filled = _fill_holes(core)

    # A 蓝白款：白色衬底直接复用原图提取的“连通云团”白边掩码，彻底盖住字间凹槽漏点
    cloud_ss = (np.array(Image.fromarray((mask.astype(np.uint8) * 255), 'L')
                         .resize((sw, sh), Image.NEAREST)) > 0).astype(np.uint8)

    base = Image.new('RGBA', (sw, sh), (0, 0, 0, 0))
    for li, (r_final, color) in enumerate(style['layers']):
        em = _expand(filled, r_final)
        if style_name == 'blue' and li == 0:
            em = (em | cloud_ss).astype(np.uint8)
        lm = Image.fromarray((em * 255).astype(np.uint8), 'L')
        base.alpha_composite(_color_layer((sw, sh), lm, color))

    core_L = Image.fromarray((core * 255).astype(np.uint8), 'L')
    if style['kind'] == 'flat':
        layer = Image.new('RGBA', (sw, sh), style['core'] + (255,))
        ink = Image.new('RGBA', (sw, sh), (0, 0, 0, 0))
        ink.paste(layer, (0, 0), core_L)
        base.alpha_composite(ink)
    else:
        ys, _xs = np.where(core > 0)
        grad = _vgrad((sw, sh), int(ys.min()), int(ys.max()) + 1, style['stops'])
        gcol = Image.new('RGBA', (sw, sh), (0, 0, 0, 0))
        gcol.paste(grad, (0, 0), core_L)
        base.alpha_composite(gcol)

    return base.resize((W, H), Image.LANCZOS)


# ---------------------------------------------------------------- 主流程
def build_frames():
    results = {}
    for name in ORDER:
        cfg = CFG[name]
        src = Image.open(f'{SRC}/{name}.webp').convert('RGBA')
        arr = np.array(src)
        assert arr.shape[1] == { '3168340070':135, '2672359188':135, '1666869563':147 }[name]
        mask, blue = build_mask(arr)
        disc = repair_disc(arr, mask, cfg)
        disc_img = Image.fromarray(disc, 'RGBA')

        canvas0 = Image.new('RGBA', (cfg['W'], cfg['H']), (0, 0, 0, 0))
        canvas0.alpha_composite(disc_img, (0, 0))

        results[name] = {}
        disc_img.save(f'{OUT}/{name}_disc.png')
        for style in ('blue', 'gold', 'silver'):
            if style == 'silver' and not cfg['disabled']:
                continue
            tl = render_text_layer(cfg, mask, blue, style)
            comp = canvas0.copy()
            comp.alpha_composite(tl)
            comp.save(f'{OUT}/{name}_{style}.png')
            comp.save(f'{OUT}/{name}_{style}.webp', format='WEBP', lossless=True,
                      quality=100, method=6, exact=True)
            # 回读校验
            im = Image.open(f'{OUT}/{name}_{style}.webp')
            im.load()
            assert im.size == (cfg['W'], cfg['H'])
            results[name][style] = f'{OUT}/{name}_{style}.png'
        # 原始帧拷贝（用于对照列）
        src.save(f'{OUT}/{name}_orig.png')
        results[name]['orig'] = f'{OUT}/{name}_orig.png'
        print(f'[v29] {name} mask={int(mask.sum())} blue={int(blue.sum())} '
              f'styles={list(results[name].keys())}')
    return results


# ---------------------------------------------------------------- 预览图
INK = (238, 243, 255)
DIM = (160, 172, 198)
FAINT = (112, 124, 152)
BORDER = (68, 80, 110)
CARD = (245, 247, 252)
BLUE_C = (96, 148, 255)
GOLD_C = (240, 196, 96)
SILVER_C = (202, 212, 230)
BG0 = (16, 21, 33)
BG1 = (27, 34, 52)


def F(size, bold=True):
    return ImageFont.truetype(FB, size)


def tsize(d, t, f):
    b = d.textbbox((0, 0), t, font=f)
    return b[2] - b[0], b[3] - b[1]


def checker(w, h, tile=4):
    im = Image.new('RGB', (w, h), (255, 255, 255))
    d = ImageDraw.Draw(im)
    for y in range(0, h, tile):
        for x in range(0, w, tile):
            if (x // tile + y // tile) % 2:
                d.rectangle([x, y, x + tile - 1, y + tile - 1], fill=(223, 228, 238))
    return im


def card_pic(path, k):
    im = Image.open(path).convert('RGBA')
    bg = checker(*im.size).convert('RGBA')
    bg.alpha_composite(im)
    return bg.convert('RGB').resize((round(im.width * k), round(im.height * k)),
                                    Image.LANCZOS)


def rmask(size, r):
    m = Image.new('L', size, 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, size[0] - 1, size[1] - 1], r, fill=255)
    return m


def board_bg(W, H):
    g = Image.new('RGB', (1, H))
    for y in range(H):
        t = y / max(1, H - 1)
        g.putpixel((0, y), tuple(int(BG0[i] + (BG1[i] - BG0[i]) * t) for i in range(3)))
    return g.resize((W, H))


def header(d, W, title, sub):
    d.text((56, 40), title, font=F(48), fill=INK)
    d.text((58, 104), sub, font=F(24, False), fill=DIM)
    d.line([58, 150, W - 58, 150], fill=(48, 58, 84), width=2)


def paste_card(board, cx, cy, cw, ch, path, k):
    x0, y0 = cx - cw // 2, cy - ch // 2
    card = Image.new('RGB', (cw, ch), CARD)
    if path:
        pic = card_pic(path, k)
        card.paste(pic, ((cw - pic.width) // 2, (ch - pic.height) // 2))
    board.paste(card, (x0, y0), rmask((cw, ch), 20))
    ImageDraw.Draw(board).rounded_rectangle([x0, y0, x0 + cw - 1, y0 + ch - 1],
                                            radius=20, outline=BORDER, width=2)


def make_hero(res):
    W, M, G = 2480, 56, 28
    CW = (W - 2 * M - 2 * G) // 3
    head_top, card_top, card_h = 182, 286, 712
    H = card_top + card_h + 132
    b = board_bg(W, H)
    d = ImageDraw.Draw(b)
    header(d, W, '天启星盘 · 普通态三方案放大对比（v29 校准版）',
           '同一罗盘底图、同一“天启星盘”；文字按原版蓝字框 1:1 校准，采用游戏自带方正粗圆与实测配色')
    cols = [
        ('原始素材', '游戏当前效果 · 蓝字 #003CFF + 白边（烘焙在整图中）', res['3168340070']['orig'], INK),
        ('方案 A · 蓝白精修', '忠实原版 · 纯色蓝、紧贴白边、字谷填白', res['3168340070']['blue'], BLUE_C),
        ('方案 B · 金漆统一', '金漆渐变 + 深棕衬边 · 与红金罗盘更统一', res['3168340070']['gold'], GOLD_C),
    ]
    for i, (t1, t2, p, col) in enumerate(cols):
        cx = M + CW // 2 + i * (CW + G)
        d.text((cx, head_top), t1, font=F(33), fill=col, anchor='ma')
        d.text((cx, head_top + 50), t2, font=F(21, False), fill=DIM, anchor='ma')
        paste_card(b, cx, card_top + card_h // 2, CW, card_h, p, 5.1)
    fy = card_top + card_h + 22
    d.line([58, fy, W - 58, fy], fill=(40, 49, 72), width=1)
    d.text((58, fy + 16),
           '怎么选：A 与现行版本一脉相承、最稳；B 更华丽，和红金罗盘呼应最强。禁用态（灰盘）另配银灰方案，见三态总览。',
           font=F(23), fill=INK)
    d.text((58, fy + 56),
           '当前仅生成预览与独立图层，未替换游戏素材、未改 data.json；你确认方向后我再做圆盘像素精修、三帧导出与部署。',
           font=F(21, False), fill=DIM)
    p = f'{ROOT}/starplate_v29_hero.png'
    b.save(p, optimize=True)
    print('saved', p, b.size)


def make_overview(res):
    W, M, LW, G = 2560, 56, 150, 22
    COLS = 4
    CW = (W - 2 * M - LW - (COLS - 1) * G) // COLS
    K, CH = 3.4, 512
    top, head_h, row_gap, foot_h = 186, 86, 22, 118
    H = top + head_h + 3 * CH + 2 * row_gap + foot_h
    b = board_bg(W, H)
    d = ImageDraw.Draw(b)
    header(d, W, '天启星盘 · 三态 × 方案总览（v29）',
           '行：普通 / 悬停按下 / 禁用；列：原始 / A 蓝白 / B 金漆 / C 银灰（银灰仅禁用态）')
    titles = [('原始素材', INK), ('A · 蓝白精修', BLUE_C),
              ('B · 金漆统一', GOLD_C), ('C · 银灰配套', SILVER_C)]
    gx0 = M + LW
    for c, (t, col) in enumerate(titles):
        cx = gx0 + c * (CW + G) + CW // 2
        d.text((cx, top + 8), t, font=F(29), fill=col, anchor='ma')

    rows = [('普通态', '3168340070'), ('悬停 / 按下', '1666869563'), ('禁用态', '2672359188')]
    y = top + head_h
    for label, key in rows:
        cy = y + CH // 2
        d.text((M + 4, cy - 30), label, font=F(31), fill=INK)
        d.text((M + 4, cy + 12), f"{CFG[key]['W']}×{CFG[key]['H']}", font=F(20, False), fill=FAINT)
        r = res[key]
        paths = [r['orig'], r['blue'], r['gold'], r.get('silver')]
        for c, p in enumerate(paths):
            cx = gx0 + c * (CW + G) + CW // 2
            if p is None:
                x0, y0 = cx - CW // 2, cy - CH // 2
                d.rounded_rectangle([x0, y0, x0 + CW - 1, y0 + CH - 1], 20,
                                    outline=(58, 68, 96), width=2)
                d.text((cx, cy - 16), '银灰配套', font=F(26), fill=FAINT, anchor='ma')
                d.text((cx, cy + 22), '仅用于禁用态', font=F(20, False), fill=FAINT, anchor='ma')
            else:
                paste_card(b, cx, cy, CW, CH, p, K)
        y += CH + row_gap

    fy = H - foot_h + 16
    d.line([58, fy - 12, W - 58, fy - 12], fill=(40, 49, 72), width=1)
    d.text((58, fy),
           '说明：预览统一放大以便看清；v29 输出与原始帧同尺寸（135×120 / 147×133），原始三帧与 data.json 均未改动。',
           font=F(21, False), fill=DIM)
    d.text((58, fy + 34),
           '推荐：求稳选 A 蓝白；追求精致统一选 B 金漆；禁用态建议 C 银灰（与灰罗盘最协调，原版禁用态本身为灰盘+蓝字）。',
           font=F(21, False), fill=GOLD_C)
    p = f'{ROOT}/starplate_v29_overview.png'
    b.save(p, optimize=True)
    print('saved', p, b.size)


if __name__ == '__main__':
    res = build_frames()
    make_hero(res)
    make_overview(res)
    for p in ['/workspace/starplate_v29_hero.png', '/workspace/starplate_v29_overview.png']:
        im = Image.open(p)
        im.verify()
        print('verify ok', p, Image.open(p).size, os.path.getsize(p), 'bytes')
    print('V29_DONE')
