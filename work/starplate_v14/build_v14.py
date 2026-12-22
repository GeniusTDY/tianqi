#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v14 — 最小干预的自身像素极坐标重建（修正 v12 的映射几何）。

结构事实（供体对齐图 + 本帧金组件实测）：
  * 底部两个三角与顶部是 180° 旋转配对：
      右下 θ~38-66 <- 左上 θ~218-246 (+180)
      左下 θ~134-170 <- 右上 θ~314-350 (+180)
    上下镜像会错位 10-30°（v12 的 Z 字/钝块根因）。
  * 红环刻纹为径向线，旋转任意角度都连续；内盘星芒 8 重对称，180° 无缝。
  * 外环是同心金亮环->深棕侧壁->黑阴影->柔边，用上下镜像即可；
    仅左上挂环（源角 216-258, r>=41.5）污染的目标角段用本帧径向剖面，
    并在角度/半径边界做短交叉淡化，消除 v10 的宽浅黄带与台阶。
  * 所有补块像素来自本帧 -> 颜色/锐度/颗粒天然统一。
只重建 bad = 文字(keep2) | 灰外描边(shadow) 占据的像素；文字层原样下移 k。
"""
import numpy as np, cv2, math, os, sys
from PIL import Image
from scipy.ndimage import map_coordinates
sys.path.insert(0, '/tmp/star_edit')
import build_v10 as B
from build_v11 import build_shadow

BK = '/tmp/star_edit/backup/'
OUT = '/tmp/star_edit/final14/'
PERSIST = '/workspace/work/starplate_v14/'
os.makedirs(OUT, exist_ok=True); os.makedirs(PERSIST, exist_ok=True)

GEO = {
    '3168340070': (63.56, 60.71, 43.45),
    '2672359188': (63.56, 60.71, 43.45),
    '1666869563': (69.50, 67.68, 48.19),
}
SHIFT = {'3168340070': 5, '2672359188': 5, '1666869563': 6}

TH_STEP = 0.5
R_STEP = 0.25
R0 = 8.0
R_INNER = 24.6        # 内心环带（蓝环/内金环/棕边）径向下限
R_TRI = 42.3          # 三角/红环旋转移植外边界
R_BLEND0, R_BLEND1 = 41.6, 43.2


def polar_sample(P, r, th):
    nR, nTh = P.shape[:2]
    r = np.asarray(r, np.float64); th = np.asarray(th, np.float64)
    scalar = r.ndim == 0
    if scalar:
        r = r[None]; th = th[None]
    ri = np.clip((r - R0) / R_STEP, 0, nR - 1.001)
    tj = (th / TH_STEP) % nTh
    j0 = np.floor(tj).astype(int); j1 = (j0 + 1) % nTh
    fr = tj - j0
    i0 = np.floor(ri).astype(int); i1 = np.minimum(i0 + 1, nR - 1)
    rr = ri - i0
    out = np.zeros(np.shape(r) + (4,), np.float32)
    for c in range(4):
        out[..., c] = (P[i0, j0, c] * (1 - rr) * (1 - fr) + P[i0, j1, c] * (1 - rr) * fr
                       + P[i1, j0, c] * rr * (1 - fr) + P[i1, j1, c] * rr * fr)
    return out[0] if scalar else out


def row_interp(P, HP, i, th):
    nR, nTh = P.shape[:2]
    j = (th / TH_STEP) % nTh
    j0 = int(math.floor(j)); fr = j - j0
    i = int(np.clip(i, 0, nR - 1))
    known = ~HP[i]
    if known.sum() < 2:
        return P[i, j0].astype(np.float32)
    kcols = np.where(known)[0]
    vals = P[i, kcols].astype(np.float32)
    out = np.empty(4, np.float32)
    for c in range(4):
        out[c] = np.interp(j0 + fr, kcols.astype(np.float64), vals[:, c])
    return out


def build_profile(arr, cx, cy, Rg, r_lo=10.0):
    """干净角度的逐半径中位 RGBA；排除底部文字扇区与左上挂环。"""
    H, W = arr.shape[:2]
    radii = np.arange(r_lo, Rg + 11.0 + 0.001, 0.25)
    rows = []
    for r in radii:
        vals = []
        for deg in range(360):
            if 12 <= deg <= 168:
                continue
            if 214 <= deg <= 262 and r > Rg - 2.5:
                continue
            a = math.radians(deg)
            x = int(round(cx + r * math.cos(a))); y = int(round(cy + r * math.sin(a)))
            if 0 <= x < W and 0 <= y < H:
                vals.append(arr[y, x])
        rows.append(np.median(np.array(vals), axis=0) if vals else np.array([0, 0, 0, 0]))
    return radii, np.array(rows, np.float32)


def prof_at(rgrid, prof, r):
    return np.array([float(np.interp(r, rgrid, prof[:, c])) for c in range(4)], np.float32)


def fit_inner_center(arr, cx0, cy0, y_text_min):
    """从可见蓝环像素拟合内盘（蓝环/内金环）的圆心与半径；失败回退经验偏移。"""
    H, W = arr.shape[:2]
    R, G, B, A = [arr[..., i].astype(int) for i in range(4)]
    yy, xx = np.mgrid[0:H, 0:W]
    blue = ((A > 200) & (B > R + 12) & (B >= G - 6) & (B < 215)
            & (xx > cx0 - 26) & (xx < cx0 + 28)
            & (yy > cy0 - 28) & (yy < min(y_text_min - 1, cy0 + 20)))
    ys, xs = np.where(blue)
    if len(xs) < 40:
        return cx0 + 1.4, cy0 - 2.2, 20.9
    X = xs.astype(float); Y = ys.astype(float)
    cx = cy = rad = 0.0
    for _ in range(4):
        M = np.c_[2 * X, 2 * Y, np.ones(len(X))]
        sol, *_ = np.linalg.lstsq(M, X ** 2 + Y ** 2, rcond=None)
        cx, cy = sol[0], sol[1]
        rad = math.sqrt(max(sol[2] + cx ** 2 + cy ** 2, 1))
        m = np.abs(np.hypot(X - cx, Y - cy) - rad) < 2.0
        if m.sum() < 30:
            break
        X, Y = X[m], Y[m]
    return float(cx), float(cy), float(rad)


def build_one(name):
    arr = B.load(BK + name + '.webp')
    H, W = arr.shape[:2]
    k = SHIFT[name]
    cx, cy, Rg = GEO[name]
    print('v14', name, arr.shape, 'k', k)

    keep, keep2 = B.build_masks(arr)
    shadow = build_shadow(arr, keep2)
    textmask = keep2 | shadow
    bad = textmask
    print('  keep %d keep2 %d shadow %d' % (keep.sum(), keep2.sum(), shadow.sum()))

    # ---------- 极坐标展开 ----------
    rgrid = np.arange(R0, Rg + 11.0 + 0.001, R_STEP)
    nR = len(rgrid)
    nTh = int(round(360 / TH_STEP))
    thgrid = np.arange(0, 360, TH_STEP)
    THg, RAg = np.meshgrid(thgrid, rgrid)
    mx = (cx + RAg * np.cos(np.radians(THg))).astype(np.float32)
    my = (cy + RAg * np.sin(np.radians(THg))).astype(np.float32)
    P = cv2.remap(arr, mx, my, cv2.INTER_LINEAR, borderValue=(0, 0, 0, 0))
    HP = cv2.remap(bad.astype(np.uint8) * 255, mx, my, cv2.INTER_NEAREST) > 0
    rgrid_p, prof = build_profile(arr, cx, cy, Rg)

    # ---------- 填洞 ----------
    PF = P.copy()
    ii, jj = np.where(HP)
    n_fallback = 0
    for i, j in zip(ii, jj):
        r = rgrid[i]; th = thgrid[j]
        val = None
        # 旋转源（内盘/红环/三角）
        thr = (th + 180.0) % 360.0
        rot_protect = (r < 28.0) and ((226 <= thr <= 254) or (26 <= thr <= 64))
        # 镜像源（外环）
        thm = (360.0 - th) % 360.0
        loop_w = 0.0
        if r >= R_TRI - 1.0:
            # 挂环污染权重：源角 216..258 且 r>=41.5，两端 4° 淡化
            if r >= Rg - 2.0:
                d = min(abs(thm - 216), abs(thm - 258)) if (216 <= thm <= 258) else 99
                if 216 <= thm <= 258:
                    edge = min(thm - 216, 258 - thm)
                    loop_w = float(np.clip(edge / 4.0, 0, 1))
                elif 212 <= thm < 216 or 258 < thm <= 262:
                    edge = (thm - 212) if thm < 216 else (262 - thm)
                    loop_w = 0.35 * float(np.clip(edge / 4.0, 0, 1))
        def rot_source():
            """红环/三角的 180° 旋转源；指针段回退到上下镜像，再回退行插值。"""
            if not rot_protect:
                v = polar_sample(P, r, thr)
                if v[3] > 180:
                    return v
            vm = polar_sample(P, r, thm)
            sj = int(round((thm / TH_STEP) % nTh))
            si = int(np.clip((r - R0) / R_STEP, 0, nR - 1))
            if vm[3] > 180 and not HP[si, sj]:
                return vm
            return row_interp(P, HP, i, th)

        if r < R_INNER - 0.8:
            # 内心同心环带：干净角度径向剖面（避免错层吃到指针/蓝环）
            val = prof_at(rgrid_p, prof, r)
        elif r < R_INNER + 0.8:
            vp = prof_at(rgrid_p, prof, r)
            vr = rot_source()
            w = float(np.clip((r - (R_INNER - 0.8)) / 1.6, 0, 1))
            val = vp * (1 - w) + vr * w
        elif r < R_BLEND0:
            val = rot_source()
        elif r <= R_BLEND1:
            # 半径交叉淡化：旋转 -> 镜像/剖面
            vr = rot_source()
            if loop_w > 0:
                vm = prof_at(rgrid_p, prof, r)
            else:
                vm = polar_sample(P, r, thm)
                if vm[3] <= 180:
                    vm = prof_at(rgrid_p, prof, r)
            w = float(np.clip((r - R_BLEND0) / (R_BLEND1 - R_BLEND0), 0, 1))
            val = vr * (1 - w) + vm * w
        else:
            if loop_w > 0:
                vp = prof_at(rgrid_p, prof, r)
                if loop_w >= 0.999:
                    val = vp
                else:
                    vm = polar_sample(P, r, thm)
                    if vm[3] <= 180:
                        vm = vp
                    val = vm * (1 - loop_w) + vp * loop_w
            else:
                v = polar_sample(P, r, thm)
                if v[3] > 180:
                    val = v
                else:
                    val = prof_at(rgrid_p, prof, r)
        PF[i, j] = np.clip(val, 0, 255).astype(np.uint8)
    print('  polar hole cells %d fallback %d' % (len(ii), n_fallback))

    # ---------- 逆采样 ----------
    yy, xx = np.mgrid[0:H, 0:W]
    rt = np.hypot(xx - cx, yy - cy)
    th = (np.degrees(np.arctan2(yy - cy, xx - cx)) + 360) % 360
    coords = np.array([((rt - R0) / R_STEP).ravel(), (th / TH_STEP).ravel()])
    fill = np.zeros((H, W, 4), np.uint8)
    for c in range(4):
        ch = map_coordinates(PF[..., c].astype(np.float32), coords, order=1,
                             mode='nearest').reshape(H, W)
        fill[..., c] = np.clip(ch, 0, 255).astype(np.uint8)
    fill[~bad] = 0

    # ---------- 内盘环带（与外环略不同心）：用内圆心径向剖面定点重建 ----------
    y_text_min = int(np.where(keep2.any(axis=1))[0].min())
    cix, ciy, rblue = fit_inner_center(arr, cx, cy, y_text_min)
    rig, iprof = build_profile(arr, cix, ciy, Rg * 0.62, r_lo=14.0)
    ri_all = np.hypot(xx - cix, yy - ciy)
    ti_all = (np.degrees(np.arctan2(yy - ciy, xx - cix)) + 360) % 360
    inner_zone = (bad & (ri_all >= rblue - 2.6) & (ri_all <= rblue + 7.2)
                  & (ti_all >= 24) & (ti_all <= 156) & (rt < Rg - 12.0))
    iz_y, iz_x = np.where(inner_zone)
    n_mirror = n_prof = 0
    for y, x in zip(iz_y, iz_x):
        rri = ri_all[y, x]
        # 首选：绕内圆心上下镜像的顶部真实环带像素（同材质同锐度）
        sx = int(round(2 * cix - x)); sy = int(round(2 * ciy - y))
        used = None
        if 0 <= sx < W and 0 <= sy < H and arr[sy, sx, 3] > 200:
            ths = (360.0 - ti_all[y, x]) % 360.0
            needle_src = (rri < rblue + 7.5) and (222 <= ths <= 258)
            if not needle_src:
                used = arr[sy, sx]
                n_mirror += 1
        if used is None:
            used = np.clip(prof_at(rig, iprof, rri), 0, 255).astype(np.uint8)
            n_prof += 1
        fill[y, x] = used
    print('  inner center (%.2f,%.2f) blueR %.2f override %d (mirror %d profile %d)'
          % (cix, ciy, rblue, len(iz_y), n_mirror, n_prof))

    # ---------- 合成：擦除 bad -> 贴补块 -> 外沿距离羽化 ----------
    comp = arr.copy()
    comp[bad] = (0, 0, 0, 0)
    base = Image.fromarray(comp, 'RGBA')
    base.alpha_composite(Image.fromarray(fill, 'RGBA'))
    comp = np.array(base)

    dist = cv2.distanceTransform(bad.astype(np.uint8), cv2.DIST_L2, 3)
    w = np.clip(dist / 1.3, 0, 1)
    textlike = keep | shadow
    w[textlike] = 1.0
    origf = arr.astype(np.float32); compf = comp.astype(np.float32)
    merged = origf * (1 - w[..., None]) + compf * w[..., None]
    comp = np.clip(merged, 0, 255).astype(np.uint8)

    # ---------- 文字层原样下移 ----------
    text = np.zeros_like(arr)
    text[textmask] = arr[textmask]
    newH = H + k
    canvas = np.zeros((newH, W, 4), np.uint8)
    canvas[:H] = comp
    tys, txs = np.where(text[..., 3] > 0)
    for y, x in zip(tys, txs):
        ty = y + k
        if ty >= newH:
            continue
        fg = text[y, x]; ba = canvas[ty, x]
        fa = int(fg[3]) / 255.0; ba_a = int(ba[3]) / 255.0
        a = fa + ba_a * (1 - fa)
        if a > 1e-6:
            canvas[ty, x] = (
                int(round((int(fg[0]) * fa + int(ba[0]) * ba_a * (1 - fa)) / a)),
                int(round((int(fg[1]) * fa + int(ba[1]) * ba_a * (1 - fa)) / a)),
                int(round((int(fg[2]) * fa + int(ba[2]) * ba_a * (1 - fa)) / a)),
                int(round(a * 255)))

    for d in (OUT, PERSIST):
        suf = '_v14' if d == PERSIST else ''
        Image.fromarray(canvas, 'RGBA').save(f'{d}/{name}{suf}.png')
        Image.fromarray(canvas, 'RGBA').save(
            f'{d}/{name}{suf}.webp', format='WEBP', lossless=True, quality=100, method=6)

    if name == '3168340070':
        bg = Image.new('RGBA', (W, H), (24, 30, 44, 255))
        Image.alpha_composite(bg, Image.fromarray(comp, 'RGBA')).convert('RGB').save(
            f'{OUT}/diag14_{name}_compass.png')
        Image.fromarray(PF).save(f'{OUT}/polarfilled14_{name}.png')
        # 底部 8x 裁切（无文字盘）
        crop = Image.alpha_composite(
            Image.new('RGBA', (W, 52), (24, 30, 44, 255)),
            Image.fromarray(comp[68:120], 'RGBA')).convert('RGB')
        crop = crop.resize((W * 8, 52 * 8), Image.NEAREST)
        crop.save(f'{OUT}/diag14_{name}_bottom8x.png')
    print('  saved', name, W, 'x', newH, 'textpx', len(tys))
    return canvas


if __name__ == '__main__':
    which = sys.argv[1] if len(sys.argv) > 1 else 'all'
    if which in ('normal', 'all'):
        build_one('3168340070')
    if which in ('hover', 'all'):
        build_one('1666869563')
    if which in ('disabled', 'all'):
        build_one('2672359188')
    print('done')
