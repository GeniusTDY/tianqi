#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
修复 355193004.jpg（我的家园地图）边缘三条纯色浅蓝条带（左上横/左竖/右上横）。
方法：在蓝带肋线处用结构张量估计切线斜率，缺失处做列间插值+平滑得到连续斜率场，
沿斜率场把接缝下方的画心内容（参考行先剔除奶白飞檐、阴影、青色螺丝并用背景桥接）
连续延拓到画布边缘，避免平涂/模糊/拖影/竖直接缝。
"""
import os
import numpy as np
import cv2

ROOT = "/workspace"
SRC = f"{ROOT}/work/starplate_v41/map_src/355193004.jpg"
OUT = f"{ROOT}/work/map_clean"
os.makedirs(OUT, exist_ok=True)

TOP_ZONE_X_TL = 181
TOP_ZONE_X_TR = 919
YS = 12.2
XS = 7.0


def load_bgr(path):
    return cv2.imdecode(np.fromfile(path, dtype=np.uint8), cv2.IMREAD_COLOR)


def strip_color_mask(bgr):
    im = bgr.astype(np.int32)
    b, g, r = im[..., 0], im[..., 1], im[..., 2]
    return (b >= 190) & (g >= 145) & (r <= 150) & (b - r >= 110) & (g - r >= 40)


def cream_mask(bgr):
    im = bgr.astype(np.int32)
    b, g, r = im[..., 0], im[..., 1], im[..., 2]
    return (r >= 150) & (g >= 170) & (r >= b - 70) & (g >= b - 45)


def dark_mask(bgr):
    im = bgr.astype(np.int32)
    b, g, r = im[..., 0], im[..., 1], im[..., 2]
    return (r < 120) & (g < 140) & (b < 200)


def dilate(mask, r):
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1))
    return cv2.dilate(mask.astype(np.uint8), k).astype(bool)


def _screw_boxes(bgr):
    im = bgr.astype(np.int32)
    b, g, r = im[..., 0], im[..., 1], im[..., 2]
    cyan = (g > 175) & (b > 200) & (r < 160) & (g - r > 55)
    n, lab, stats, cent = cv2.connectedComponentsWithStats(cyan.astype(np.uint8), 8)
    boxes = []
    for i in range(1, n):
        x, y, w, h, a = stats[i]
        if a < 55 or a > 400 or w > 22 or h > 20 or y <= 2:
            continue
        if not (0.55 <= w / max(h, 1) <= 1.8):
            continue
        boxes.append((int(x), int(y), int(w), int(h)))
    return boxes


def screw_mask(bgr):
    mask = np.zeros(bgr.shape[:2], np.uint8)
    for x, y, w, h in _screw_boxes(bgr):
        mask[max(0, y - 5):y + h + 5, max(0, x - 5):x + w + 5] = 1
    return mask.astype(bool)


def screw_core_mask(bgr, grow=4.5, top_pad=3):
    """螺丝本体+暗环+外圈柔光的保护掩码（圆盘状，不含上方背景），避免修复时擦掉描边。
    保护圈内若仍是旧覆盖层的亮青平涂色（如球顶紧邻的 y=8 行），不保护、交由重建清除残留。"""
    h, w = bgr.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w]
    core = np.zeros((h, w), bool)
    for x, y, bw, bh in _screw_boxes(bgr):
        cx = x + (bw - 1) / 2.0
        cy = y + (bh - 1) / 2.0
        rad = max(bw, bh) / 2.0 + grow
        core |= ((xx - cx) ** 2 + (yy - cy) ** 2 <= rad * rad) & (yy >= y - top_pad)
    im = bgr.astype(np.int32)
    b, g, r = im[..., 0], im[..., 1], im[..., 2]
    strip_bg = (b >= 220) & (r >= 55) & (r <= 125) & (g >= 150) & (g <= 192)
    return core & ~strip_bg


def build_masks(bgr):
    h, w = bgr.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w]
    sc = strip_color_mask(bgr)
    im = bgr.astype(np.int32)
    b, g, r = im[..., 0], im[..., 1], im[..., 2]
    # 左竖条覆盖 x=0..6（x=7 起为原画内容），整带按真实结构斜率重建，避免逐色阈值漏填造成竖缝与台阶
    left_geo = (xx <= 6) & (yy >= 12) & (yy <= 147)
    top_geo = (yy <= 11) & ((xx <= TOP_ZONE_X_TL) | (xx >= TOP_ZONE_X_TR))
    mt = top_geo & sc
    # 补掉接缝混合行 y=11 上的暗蓝过渡像素（保留奶白/描边/螺丝）
    seam = (yy == 11) & top_geo & (b >= 150) & (b - r >= 80) & (g <= 150)
    # 接缝行 y=9..10 上被覆盖层边缘压暗/混色的蓝色过渡像素（保留深色肋线/奶白/螺丝）
    seam10 = (yy == 10) & top_geo & (b >= 180) & (r <= 135) & (g <= 160) & (~cream_mask(bgr)) & (~screw_mask(bgr))
    seam9 = (yy == 9) & top_geo & (b >= 180) & (r <= 100) & (g <= 150) & (~cream_mask(bgr)) & (~screw_mask(bgr))
    # 右上飘带穿过覆盖层左边界处(x=921..922)残留的混色 AA 列，一并按参考行重建以免出现竖向折痕
    wing_edge = (yy <= 8) & (xx >= 921) & (xx <= 922)
    # 右上 y=9 行在奶白/描边之间的覆盖层边缘偏暗青蓝残留，不重建会在飘带里留下一条细青线
    seam9_wing = ((yy == 9) & (xx >= TOP_ZONE_X_TR) & (b >= 140) & (b - r >= 40)
                  & (~cream_mask(bgr)) & (~screw_mask(bgr)))
    # 右上覆盖层内未落入亮色阈值的偏暗蓝残留（如 x=942..945,y=8），不重建会在延展出的奶白飘带中留下蓝色碎片
    wing_rest = ((yy <= 8) & (xx >= TOP_ZONE_X_TR) & (b >= 150) & (b - r >= 60)
                 & (~cream_mask(bgr)) & (~dark_mask(bgr)) & (~screw_mask(bgr)))
    mask_top = mt | seam | seam10 | seam9 | wing_edge | wing_rest | seam9_wing
    mask_top &= ~screw_core_mask(bgr)
    return left_geo, mask_top


def structure_tangent(bgr, sigma=1.8):
    img = bgr.astype(np.float32)
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    gx = cv2.Sobel(gray, cv2.CV_32F, 1, 0, ksize=3)
    gy = cv2.Sobel(gray, cv2.CV_32F, 0, 1, ksize=3)
    Jxx = cv2.GaussianBlur(gx * gx, (0, 0), sigma)
    Jxy = cv2.GaussianBlur(gx * gy, (0, 0), sigma)
    Jyy = cv2.GaussianBlur(gy * gy, (0, 0), sigma)
    tmp = np.sqrt((Jxx - Jyy) ** 2 + 4 * Jxy ** 2)
    lam1 = (Jxx + Jyy + tmp) / 2
    lam2 = (Jxx + Jyy - tmp) / 2
    coh = (lam1 - lam2) / (lam1 + lam2 + 1e-6)
    nx = Jxy
    ny = lam1 - Jxx
    norm = np.sqrt(nx * nx + ny * ny) + 1e-6
    nx /= norm
    ny /= norm
    tx, ty = -ny, nx
    return tx, ty, coh


def smooth_1d(arr, sigma):
    r = int(np.ceil(sigma * 3))
    k = np.exp(-0.5 * (np.arange(-r, r + 1) / sigma) ** 2)
    k /= k.sum()
    return np.convolve(arr, k, mode="same")


def _bridge_1d(vec, inv, dilate_px):
    w = len(inv)
    if dilate_px > 0:
        inv = cv2.dilate(inv.astype(np.uint8)[None, :], np.ones((1, 2 * dilate_px + 1), np.uint8))[0].astype(bool)
    out = vec.astype(np.float32).copy()
    x = 0
    while x < w:
        if inv[x]:
            x0 = x
            while x < w and inv[x]:
                x += 1
            x1 = x - 1
            lx, rx = x0 - 1, x1 + 1
            while lx >= 0 and inv[lx]:
                lx -= 1
            while rx < w and inv[rx]:
                rx += 1
            if lx >= 0 and rx < w:
                cl, cr = out[lx].copy(), out[rx].copy()
                for xx in range(x0, x1 + 1):
                    t = (xx - lx) / (rx - lx)
                    out[xx] = cl * (1 - t) + cr * t
            elif lx >= 0:
                out[x0:x1 + 1] = out[lx]
            elif rx < w:
                out[x0:x1 + 1] = out[rx]
        else:
            x += 1
    return out


def build_ref_row_subpix(img_bgr, y_float, invalid, dilate_px=6):
    y0 = int(np.floor(y_float))
    fy = y_float - y0
    row = img_bgr[y0].astype(np.float32) * (1 - fy) + img_bgr[y0 + 1].astype(np.float32) * fy
    inv = invalid[y0] | invalid[y0 + 1]
    return _bridge_1d(row, inv, dilate_px)


def build_ref_col(img_bgr, x_col, invalid, dilate_px=4):
    col = img_bgr[:, x_col].astype(np.float32)
    inv = invalid[:, x_col]
    w = len(inv)
    if dilate_px > 0:
        inv = cv2.dilate(inv.astype(np.uint8)[:, None], np.ones((2 * dilate_px + 1, 1), np.uint8))[:, 0].astype(bool)
    out = col.copy()
    y = 0
    while y < w:
        if inv[y]:
            y0 = y
            while y < w and inv[y]:
                y += 1
            y1 = y - 1
            ly, ry = y0 - 1, y1 + 1
            while ly >= 0 and inv[ly]:
                ly -= 1
            while ry < w and inv[ry]:
                ry += 1
            if ly >= 0 and ry < w:
                cl, cr = out[ly].copy(), out[ry].copy()
                for yy in range(y0, y1 + 1):
                    t = (yy - ly) / (ry - ly)
                    out[yy] = cl * (1 - t) + cr * t
            elif ly >= 0:
                out[y0:y1 + 1] = out[ly]
            elif ry < w:
                out[y0:y1 + 1] = out[ry]
        else:
            y += 1
    return out


def slope_dxdy_zone(work, x0, x1, y0, y1, invalid, sigma_t=2.0, smooth_x=3.0):
    """在 x0..x1 列、y0..y1 行内估计每列肋线斜率 dx/dy；
    仅有肋线的列给出可靠值，其余列做一维插值后整体平滑，得到连续斜率场。"""
    tx, ty, coh = structure_tangent(work, sigma=sigma_t)
    h, w = tx.shape
    s_acc = np.zeros(w)
    w_acc = np.zeros(w)
    for yy in range(y0, y1 + 1):
        txi, tyi, ci = tx[yy], ty[yy], coh[yy]
        ok = (ci > 0.32) & (np.abs(tyi) > 0.25) & (~invalid[yy])
        sv = np.where(ok, txi / np.where(np.abs(tyi) < 1e-6, 1e-6, tyi), 0.0)
        ok = ok & (np.abs(sv) < 4.2)
        wt = np.where(ok, ci * ci * np.abs(tyi), 0.0)
        s_acc += np.where(ok, sv, 0.0) * wt
        w_acc += wt
    valid = w_acc > 0.15
    xs = np.arange(x0, x1 + 1)
    vals = np.where(valid[xs], s_acc[xs] / np.maximum(w_acc[xs], 1e-6), 0.0)
    idx_valid = xs[valid[xs]]
    if len(idx_valid) >= 1:
        # 只用 zone 内有效列插值
        est = np.interp(xs, idx_valid, vals[valid[xs]])
    else:
        est = np.zeros(len(xs))
    est = np.clip(smooth_1d(est, smooth_x), -4.2, 4.2)
    field = np.zeros(w)
    field[xs] = est
    # zone 外沿用端点值（供迭代查询）
    field[:x0] = est[0]
    field[x1 + 1:] = est[-1]
    return field


def slope_dydx_field(work, x0, x1, invalid, sigma_t=1.5, smooth_y=2.0):
    tx, ty, coh = structure_tangent(work, sigma=sigma_t)
    h, w = tx.shape
    k_acc = np.zeros(h)
    w_acc = np.zeros(h)
    for xx in range(x0, x1 + 1):
        txi, tyi, ci = tx[:, xx], ty[:, xx], coh[:, xx]
        ok = (ci > 0.3) & (np.abs(txi) > 0.25) & (~invalid[:, xx])
        kv = np.where(ok, tyi / np.where(np.abs(txi) < 1e-6, 1e-6, txi), 0.0)
        ok = ok & (np.abs(kv) < 1.6)
        wt = np.where(ok, ci * ci * np.abs(txi), 0.0)
        k_acc += np.where(ok, kv, 0.0) * wt
        w_acc += wt
    num = smooth_1d(k_acc, smooth_y)
    den = smooth_1d(w_acc, smooth_y)
    return np.clip(np.where(den > 1e-3, num / np.maximum(den, 1e-6), 0.0), -1.6, 1.6)


def left_slope_field(bgr, y0=12, y1=150, x0=8, x1=16, sigma=2.2):
    """左侧各高度结构的真实斜率 dy/dx（随高度变化：上部 ~0.55-1.0，下部 ~0.12-0.4）。"""
    tx, ty, coh = structure_tangent(bgr, sigma=2.0)
    h, w = tx.shape
    ks = np.full(h, np.nan)
    for yy in range(y0, y1 + 1):
        vals = []
        for xx in range(x0, x1 + 1):
            if coh[yy, xx] > 0.3 and abs(tx[yy, xx]) > 0.25:
                k = ty[yy, xx] / tx[yy, xx]
                if abs(k) < 1.6:
                    vals.append(k)
        if len(vals) >= 2:
            ks[yy] = float(np.median(vals))
    good = np.isfinite(ks)
    ys_all = np.arange(h)
    filled = np.interp(ys_all, ys_all[good], ks[good]) if good.any() else np.zeros(h)
    r = int(np.ceil(sigma * 3))
    kker = np.exp(-0.5 * (np.arange(-r, r + 1) / sigma) ** 2)
    kker /= kker.sum()
    smooth = np.convolve(filled, kker, mode="same")
    return np.clip(smooth, -0.2, 1.4)


def fill_left(bgr, mask, invalid, k_field=None):
    """左竖条：沿各高度真实斜率剪切延拓参考列，避免恒定斜率造成的折线/错位。"""
    out = bgr.copy()
    h, w = bgr.shape[:2]
    if k_field is None:
        k_field = left_slope_field(bgr)
    ref_col = build_ref_col(bgr, int(XS), invalid, dilate_px=4)
    ys, xs = np.where(mask)
    for y, x in zip(ys, xs):
        dx = XS - x
        k1 = k_field[min(max(y, 0), h - 1)]
        yq = y + k1 * dx
        k2 = k_field[min(max(int(round(yq)), 0), h - 1)]
        Qy = y + 0.5 * (k1 + k2) * dx
        yy = float(np.clip(Qy, 0, h - 1.001))
        y0 = int(np.floor(yy))
        fy = yy - y0
        col = ref_col[y0] * (1 - fy) + ref_col[y0 + 1] * fy
        out[y, x] = np.clip(col, 0, 255).astype(np.uint8)
    return out


# 顶部肋线斜率模型（由拟合得到）：
# 左上为扇形递增（x=20.6 处 dx/dy=0.98；x=126.5 处 2.42）；
# 右上近飞檐飘带处约 -3.5，向右平滑过渡到蓝带肋线的 -2.77
def top_slope_tl(x):
    return 0.98 + (x - 20.6) * (2.42 - 0.98) / (126.5 - 20.6)


def top_slope_tr(x):
    if x <= 955:
        return -3.5
    if x >= 1035:
        return -2.77
    t = (x - 955) / (1035.0 - 955.0)
    return -3.5 + t * (-2.77 + 3.5)


def fill_top(bgr, mask, invalid):
    out = bgr.copy()
    h, w = bgr.shape[:2]
    ref_row = build_ref_row_subpix(bgr, YS, invalid, dilate_px=6)
    ys, xs = np.where(mask)
    for y, x in zip(ys, xs):
        s = top_slope_tl(x) if x <= 230 else top_slope_tr(x)
        Qx = x + s * (YS - y)
        xx = float(np.clip(Qx, 0, w - 1.001))
        x0 = int(np.floor(xx))
        fx = xx - x0
        col = ref_row[x0] * (1 - fx) + ref_row[x0 + 1] * fx
        out[y, x] = np.clip(col, 0, 255).astype(np.uint8)
    return out


def remove_tl_corner_stroke(img):
    """去掉左上顶角突兀的短粗笔触（原覆盖层切剩的短肋段）及其晕边。
    整块左上角蓝带(矩形)用调和插值重建：右侧/下侧以干净带面为边界，顶/左边 Neumann，
    避免窄条修补时把残段周围的暗晕/杂色一并留在角部。"""
    out = img.astype(np.float32).copy()
    H, W = 20, 12
    mask = np.zeros((H, W), bool)
    mask[0:17, 0:10] = True
    reg = out[:H, :W]
    # 扩散时忽略深色主肋线像素（避免把肋线黑色当边界吸进角部）
    lum = reg.mean(axis=2)
    usable = mask | (lum >= 125)
    for _ in range(2200):
        p = np.pad(reg, ((1, 1), (1, 1), (0, 0)), mode="edge")
        u = np.pad(usable.astype(np.float32), 1, mode="constant", constant_values=0.0)
        num = (p[:-2, 1:-1] * u[:-2, 1:-1, None] + p[2:, 1:-1] * u[2:, 1:-1, None]
               + p[1:-1, :-2] * u[1:-1, :-2, None] + p[1:-1, 2:] * u[1:-1, 2:, None])
        den = (u[:-2, 1:-1] + u[2:, 1:-1] + u[1:-1, :-2] + u[1:-1, 2:])[..., None] + 1e-6
        avg = num / den
        reg[mask] = avg[mask]
    out[:H, :W] = reg
    return np.clip(out + 0.5, 0, 255).astype(np.uint8)


def _wing_L(y):
    return 181.0 + 3.9 * (y - 10.0)


def _wing_R(y):
    return 181.1 + 2.875 * y


def _smooth01(t):
    t = np.clip(t, 0.0, 1.0)
    return t * t * (3 - 2 * t)


def build_wing_profile(img):
    """从右下方完整飞檐截面统计配色（BGR），用于补全左上被旧条带切掉的羽翼角。"""
    rows = list(range(10, 14))
    bins = 12
    acc = np.zeros((bins, 3)); cnt = np.zeros(bins)
    for y in rows:
        l, r = _wing_L(y), _wing_R(y)
        for x in range(int(np.ceil(l)) + 2, int(np.floor(r))):
            b, g, rr = [float(v) for v in img[y, x]]
            if b - g > 45 and rr < 140:   # 天空/蓝带，跳过
                continue
            u = (x - l) / max(1e-6, r - l)
            if u < 0 or u > 1:
                continue
            k = min(bins - 1, int(u * bins))
            acc[k] += (b, g, rr); cnt[k] += 1
    prof = np.full((bins, 3), np.nan)
    for k in range(bins):
        if cnt[k] > 0:
            prof[k] = acc[k] / cnt[k]
    idx = np.arange(bins)
    for c in range(3):
        good = ~np.isnan(prof[:, c])
        prof[:, c] = np.interp(idx, idx[good], prof[good, c])
    prof[0] = 0.5 * prof[0] + 0.5 * np.array([252, 246, 225])
    prof[-1] = 0.5 * prof[-1] + 0.5 * np.array([246, 238, 208])
    sm = prof.copy()
    sm[1:-1] = 0.25 * prof[:-2] + 0.5 * prof[1:-1] + 0.25 * prof[2:]
    return sm


def complete_tl_wing_corner(img):
    """补上左上被旧蓝条覆盖切掉的飞檐/天花板飘带一角：
    沿飞檐原有下缘深蓝描边的斜率向上延拓到顶边，奶白羽带用右下完整截面配色，
    深蓝描边、奶白羽带、软 AA 与微弱颗粒一并还原。"""
    out = img.astype(np.float32).copy()
    prof = build_wing_profile(img)
    bins = len(prof)
    H, W = out.shape[:2]
    rng = np.random.default_rng(7)
    noise = rng.normal(0, 1.8, size=(H, W, 1)).astype(np.float32)

    def ramp(v):
        return np.clip(v, 0.0, 1.0)

    def pcolor(u):
        f = np.clip(u, 0, 1) * (bins - 1)
        i = int(np.floor(f)); i2 = min(bins - 1, i + 1); t = f - i
        return prof[i] * (1 - t) + prof[i2] * t

    # 外圈白弧配色（自右下完整段实测：核心近白微青）
    arc_col = np.array([253.0, 254.0, 235.0])
    for y in range(0, 10):
        l, r = _wing_L(y), _wing_R(y)
        sr = l - 3.2
        sl = sr - 10.5
        x0 = max(0, int(np.floor(sl)) - 12)
        x1 = min(W - 1, int(np.ceil(r)) + 3)
        if y == 9:
            x1 = min(x1, 184)   # 第 9 行只修到旧切边附近，右侧保留原画
        for x in range(x0, x1 + 1):
            base = out[y, x].copy()
            col = base
            # 外圈白弧：位于深蓝描边外侧，与描边平行，细白微青、左缘羽化
            d = x - sl
            a_w = ramp((d + 10.3) / 3.6) * ramp((0.8 - d) / 3.0)
            if a_w > 0:
                col = col * (1 - a_w) + (arc_col + noise[y, x, 0]) * a_w
            # 深蓝描边
            a_s = ramp((x + 0.5 - (sl - 0.8)) / 2.0) * ramp(((sr + 1.2) - (x - 0.5)) / 2.0)
            t_s = np.clip((x - sl) / max(1e-6, sr - sl), 0, 1)
            s_col = np.array([66.0, 36.0, 2.0]) * (1 - 0.35 * np.abs(t_s - 0.5) * 2) \
                    + np.array([105.0, 62.0, 6.0]) * (0.35 * np.abs(t_s - 0.5) * 2)
            col = col * (1 - a_s) + s_col * a_s
            # 奶白主羽带
            a_c = _smooth01((x + 0.5 - (l - 0.8)) / 2.4) * _smooth01(((r + 1.0) - (x - 0.5)) / 2.6)
            if a_c > 0:
                u = (x - l) / max(1e-6, r - l)
                c_col = pcolor(u)
                col = col * (1 - a_c) + c_col * a_c
                col = col + noise[y, x, 0] * a_c
            out[y, x] = col
    return np.clip(out + 0.5, 0, 255).astype(np.uint8)


def main():
    bgr = load_bgr(SRC)
    mask_left, mask_top = build_masks(bgr)
    cream = cream_mask(bgr)
    screw = screw_mask(bgr)
    shadow = dark_mask(bgr) & dilate(cream, 5)
    invalid_top = cream | shadow | screw
    # 右上飞檐的两条奶白飘带(含描边)本身穿过接缝，应沿自身斜率延续而非被剔除
    invalid_top[:, 850:956] = False
    invalid_left = screw
    # 右上旧切边残留的混色/振铃列(x916..920)一并纳入重建，避免新羽带与旧残列形成竖向接缝
    mask_top[0:10, 916:922] = True
    print("mask_left", int(mask_left.sum()), "mask_top", int(mask_top.sum()))

    im1 = fill_left(bgr, mask_left, invalid_left)
    im2 = fill_top(im1, mask_top, invalid_top)
    im2 = remove_tl_corner_stroke(im2)
    im2 = complete_tl_wing_corner(im2)
    cv2.imencode(".png", im2)[1].tofile(f"{OUT}/355193004_clean.png")
    print("saved clean")


if __name__ == "__main__":
    main()
