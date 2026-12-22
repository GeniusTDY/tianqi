#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""沉下心先画星盘轮廓：射线采样 + 稳健椭圆拟合，得到 6 条环带边界；输出纯轮廓线图 + 叠加校验图。"""
import numpy as np, cv2, json
from PIL import Image, ImageDraw, ImageFont

V = "/workspace/work/starplate_v38"
FONT = "/usr/share/fonts/opentype/noto-cjk-otf/NotoSansCJKsc-Bold.otf"
CFG = {
    "1666869563": dict(tag="hover",    seam=84, cx=69.50, cy=67.68),
    "3168340070": dict(tag="normal",   seam=74, cx=63.56, cy=60.71),
    "2672359188": dict(tag="disabled", seam=74, cx=63.56, cy=60.71),
}


def classify(rgb):
    r, g, b = rgb
    L = 0.299 * r + 0.587 * g + 0.114 * b
    if L < 44:
        return "K"
    if b - r > 14 and b >= g:
        return "B"
    sa = g / max(r, 1.0)
    if sa < 0.56 and (r - g) > 35:
        return "R"
    if (r - b) > 18 and sa >= 0.5:
        return "G"
    return "."


def rays(arr, cx, cy, degs, rmax=64.0, step=0.25):
    h, w = arr.shape[:2]
    out = {}
    for deg in degs:
        th = np.radians(deg); dx, dy = np.cos(th), np.sin(th)
        seq = []
        for r in np.arange(2.0, rmax, step):
            xi, yi = int(round(cx + r * dx)), int(round(cy + r * dy))
            if not (0 <= xi < w and 0 <= yi < h):
                break
            a = int(arr[yi, xi, 3])
            seq.append((r, "T" if a < 128 else classify(arr[yi, xi, :3].astype(float))))
        out[deg] = seq
    return out


def collect(arr, cx, cy):
    h, w = arr.shape[:2]
    pts = {k: [] for k in ("sil", "rim_in", "red_out", "red_in", "blue_out", "blue_in")}
    R = rays(arr, cx, cy, range(0, 360, 1), rmax=64.0)
    for deg, seq in R.items():
        # 材质分段（取每材质最长连续段）
        segs = []
        cur = None; st = None
        for r, cl in seq:
            if cl != cur:
                if cur is not None:
                    segs.append((cur, st, r))
                cur, st = cl, r
        if cur is not None:
            segs.append((cur, st, seq[-1][0]))
        seg_map = {}
        for mat, r0, r1 in segs:
            if mat not in seg_map or (r1 - r0) > (seg_map[mat][1] - seg_map[mat][0]):
                seg_map[mat] = (r0, r1)
        th = np.radians(deg)
        def pt(r):
            return (cx + r * np.cos(th), cy + r * np.sin(th))
        knob = 205 <= deg <= 255
        # 外轮廓
        last = [r for r, cl in seq if cl != "T"]
        if last and not knob and last[-1] > 40:
            pts["sil"].append(pt(last[-1]))
        # 黑沿内缘（最大半径的黑段右端）
        k_segs = [s for s in segs if s[0] == "K"]
        if k_segs and not knob:
            rk = max(k_segs, key=lambda s: s[1])
            if rk[1] > 37:
                pts["rim_in"].append(pt(rk[1]))
        if "R" in seg_map:
            r0, r1 = seg_map["R"]
            if 8 < (r1 - r0) < 30:
                pts["red_out"].append(pt(r1))
                pts["red_in"].append(pt(r0))
        if "B" in seg_map:
            r0, r1 = seg_map["B"]
            if (r1 - r0) > 1.5:
                pts["blue_in"].append(pt(r0))
                pts["blue_out"].append(pt(r1))
    return pts


def fit_robust(pts, thr=1.4, iters=8, init=None):
    pts = np.array(pts, np.float32)
    keep = np.ones(len(pts), bool)
    e = init
    for _ in range(iters):
        P = pts[keep].reshape(-1, 1, 2)
        if len(P) >= 12:
            (ex, ey), (d1, d2), ang = cv2.fitEllipse(P)
        else:
            (ex, ey), (d1, d2), ang = e["cx"], e["cy"], e["d1"], e["d2"], e["ang"]
        t = np.radians(ang)
        dx = pts[:, 0] - ex; dy = pts[:, 1] - ey
        u = dx * np.cos(t) + dy * np.sin(t); v = -dx * np.sin(t) + dy * np.cos(t)
        rho = np.sqrt((u / (d1 / 2)) ** 2 + (v / (d2 / 2)) ** 2)
        err = np.abs(rho - 1.0) * min(d1, d2) / 2
        newkeep = err < thr
        if newkeep.sum() == keep.sum():
            keep = newkeep; break
        keep = newkeep
    P = pts[keep].reshape(-1, 1, 2)
    (ex, ey), (d1, d2), ang = cv2.fitEllipse(P)
    t = np.radians(ang)
    dx = pts[:, 0] - ex; dy = pts[:, 1] - ey
    u = dx * np.cos(t) + dy * np.sin(t); v = -dx * np.sin(t) + dy * np.cos(t)
    rho = np.sqrt((u / (d1 / 2)) ** 2 + (v / (d2 / 2)) ** 2)
    err = np.abs(rho - 1.0) * min(d1, d2) / 2
    return dict(cx=float(ex), cy=float(ey), d1=float(d1), d2=float(d2), ang=float(ang),
                inliers=int(keep.sum()), total=len(pts),
                res_med=float(np.median(err[keep])), res_p95=float(np.percentile(err[keep], 95)))


def ellipse_pts(e, n=720):
    t = np.radians(e["ang"]); a = e["d1"] / 2; b = e["d2"] / 2
    cs, sn = np.cos(t), np.sin(t)
    th = np.linspace(0, 2 * np.pi, n, endpoint=False)
    u = a * np.cos(th); v = b * np.sin(th)
    return e["cx"] + u * cs - v * sn, e["cy"] + u * sn + v * cs


def fit_state(name):
    c = CFG[name]
    arr = np.array(Image.open(f"{V}/{name}_v38_disc.png").convert("RGBA"))
    pts = collect(arr, c["cx"], c["cy"])
    fits = {}
    seq = ["sil", "rim_in", "red_out", "red_in", "blue_out", "blue_in"]
    # 先拟合外层，再用其中心/角做内层初值 & 收紧阈值
    for k in seq:
        if len(pts[k]) < 24:
            continue
        init = fits.get(seq[seq.index(k) - 1]) if k in ("rim_in", "red_in", "blue_in") else None
        fits[k] = fit_robust(pts[k], thr=1.3 if k in ("red_out", "red_in", "blue_out", "blue_in") else 1.4, init=init)
        f = fits[k]
        print(f"[{c['tag']}] {k:8s} n={f['inliers']:3d}/{f['total']:3d} 中心=({f['cx']:6.2f},{f['cy']:6.2f}) 半轴=({f['d1']/2:5.2f},{f['d2']/2:5.2f}) ang={f['ang']:5.1f}° 残差中位={f['res_med']:.2f} p95={f['res_p95']:.2f}")
    return arr, c, fits


STYLE = {
    "sil":     ("#00E5FF", "盘外轮廓"),
    "rim_in":  ("#7CFF4F", "黑沿/外金外缘"),
    "red_out": ("#FF3B30", "红环外缘"),
    "red_in":  ("#FF8A00", "红环内缘"),
    "blue_out":("#9B5CFF", "蓝环外缘"),
    "blue_in": ("#1E6BFF", "蓝环内缘"),
}


def hex2rgb(h):
    h = h.lstrip("#"); return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def draw_overlay(arr, c, fits, Z=6):
    h, w = arr.shape[:2]
    bg = np.full((h, w, 3), (236, 239, 244), np.float32)
    al = arr[..., 3:4].astype(np.float32) / 255.0
    base = Image.fromarray((arr[..., :3] * al + bg * (1 - al)).astype(np.uint8)).resize((w * Z, h * Z), Image.LANCZOS)
    dd = ImageDraw.Draw(base)
    for k in ("sil", "rim_in", "red_out", "red_in", "blue_out", "blue_in"):
        if k not in fits:
            continue
        col = hex2rgb(STYLE[k][0])
        xs, ys = ellipse_pts(fits[k], 720)
        poly = [(float(x * Z), float(y * Z)) for x, y in zip(xs, ys)]
        dd.line(poly + [poly[0]], fill=col, width=2)
    # 图例（左下白底）
    f18 = ImageFont.truetype(FONT, 18)
    keys = [k for k in ("sil", "rim_in", "red_out", "red_in", "blue_out", "blue_in") if k in fits]
    bx0, by0, bx1, by1 = 8, base.height - 10 - 22 * len(keys), 300, base.height - 4
    dd.rounded_rectangle([bx0, by0, bx1, by1], 6, fill=(248, 249, 251), outline=(180, 186, 196))
    y = by0 + 6
    for k in keys:
        dd.rounded_rectangle([bx0 + 8, y + 5, bx0 + 32, y + 17], 3, fill=hex2rgb(STYLE[k][0]))
        dd.text((bx0 + 38, y), f"{STYLE[k][1]}  ({c['tag']})", font=f18, fill=(20, 24, 34))
        y += 22
    return base


def draw_clean_outline(c, fits, Z=8, canvas_wh=None, draw_bg=True):
    """纯轮廓线稿：白/米底 + 各层轮廓线（4x 超采样抗锯齿）。"""
    w, h = canvas_wh
    S = 4 * Z
    im = Image.new("RGB", (w * S, h * S), (250, 248, 242) if draw_bg else (255, 255, 255))
    dd = ImageDraw.Draw(im)
    # 由外到内画，外层深、内层略浅；并画中心十字
    for k in ("sil", "rim_in", "red_out", "red_in", "blue_out", "blue_in"):
        if k not in fits:
            continue
        col = hex2rgb(STYLE[k][0])
        xs, ys = ellipse_pts(fits[k], 900)
        poly = [(float(x * S), float(y * S)) for x, y in zip(xs, ys)]
        dd.line(poly + [poly[0]], fill=col, width=int(2.2 * S / 4) + 2)
    # 中心点（取蓝环/红环共同中心）
    if "blue_out" in fits:
        bx, by = fits["blue_out"]["cx"], fits["blue_out"]["cy"]
        r = 3 * S
        dd.ellipse([bx * S - r, by * S - r, bx * S + r, by * S + r], fill=(20, 20, 20))
        dd.line([(bx * S - 20 * S / 4, by * S), (bx * S + 20 * S / 4, by * S)], fill=(20, 20, 20), width=3)
        dd.line([(bx * S, by * S - 20 * S / 4), (bx * S, by * S + 20 * S / 4)], fill=(20, 20, 20), width=3)
    im = im.resize((w * Z, h * Z), Image.LANCZOS)
    # 图例（底部横排两行，白底）
    f20 = ImageFont.truetype(FONT, 20)
    keys = [k for k in ("sil", "rim_in", "red_out", "red_in", "blue_out", "blue_in") if k in fits]
    dd2 = ImageDraw.Draw(im)
    cols = 2; rowh = 28
    box_h = rowh * ((len(keys) + 1) // cols) + 16
    y0 = im.height - box_h - 6
    dd2.rounded_rectangle([6, y0, im.width - 6, im.height - 6], 6, fill=(252, 250, 245), outline=(190, 186, 176))
    for i, k in enumerate(keys):
        f = fits[k]
        cx = 18 + (i % cols) * (im.width // 2 - 8)
        cy = y0 + 8 + (i // cols) * rowh
        dd2.rounded_rectangle([cx, cy + 5, cx + 28, cy + 19], 3, fill=hex2rgb(STYLE[k][0]))
        dd2.text((cx + 36, cy), f"{STYLE[k][1]}  心({f['cx']:.1f},{f['cy']:.1f}) 半轴({f['d1']/2:.1f},{f['d2']/2:.1f}) ∠{f['ang']:.0f}°", font=f20, fill=(24, 28, 38))
    return im


if __name__ == "__main__":
    allfits = {}
    for name in ("1666869563", "3168340070"):
        arr, c, fits = fit_state(name)
        allfits[nane := name] = fits
        # 叠加图
        ov = draw_overlay(arr, c, fits, Z=6)
        p = f"/workspace/starplate_v39_outline_overlay_{c['tag']}.png"; ov.save(p); print("saved", p, ov.size)
        # 纯线稿
        h, w = arr.shape[:2]
        cl = draw_clean_outline(c, fits, Z=8, canvas_wh=(w, h))
        p2 = f"/workspace/starplate_v39_outline_{c['tag']}.png"; cl.save(p2); print("saved", p2, cl.size)
    # disabled 复用 normal 的内环几何（同尺寸/同源造型），只用自身 fitting 校验外轮廓
    arrd, cd, fitsd = fit_state("2672359188")
    fits_dis = dict(allfits["3168340070"]); fits_dis["sil"] = fitsd["sil"]; fits_dis["rim_in"] = fitsd["rim_in"]
    ovd = draw_overlay(arrd, cd, fits_dis, Z=6)
    p = "/workspace/starplate_v39_outline_overlay_disabled.png"; ovd.save(p); print("saved", p, ovd.size)
    h, w = arrd.shape[:2]
    cld = draw_clean_outline(cd, fits_dis, Z=8, canvas_wh=(w, h))
    p2 = "/workspace/starplate_v39_outline_disabled.png"; cld.save(p2); print("saved", p2, cld.size)
    json.dump({"hover": allfits["1666869563"], "normal": allfits["3168340070"], "disabled": fits_dis},
              open("/workspace/work/starplate_v39/outline_geometry.json", "w"), ensure_ascii=False, indent=1)
    print("saved outline_geometry.json")
