#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v39 定点精修（基于 v38 流程，增加“底部假高光/亮白条”压制）：
- 彩色态（hover/normal）：对两个角窗内底部外环的浅色/灰绿高光条（L>185 且低 a 的金料）
  做“压亮 + 回暖”处理（按亮度的干净高光 a/b 预期，略加暖偏置），去掉发白/发灰绿的杂色条；
  强梯度（三角描边/黑刻线/蓝环）保护，不做大范围模糊、不加颗粒、不镜像。
- 禁用态：对两个角窗内 seam 下方的过亮条/白斑做亮度压缩（保留原图未被文字遮挡处的高光一半强度），
  强制中性灰；同样保护结构。
- 掩码外 RGB 与 Alpha 与 v35-F 逐像素一致；文字层复用 v30，不重绘。
"""
import os
import numpy as np, cv2
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
WORK = os.path.dirname(HERE)
V35 = os.path.join(WORK, "starplate_v35")
V30 = os.path.join(WORK, "starplate_v30")
OUT = HERE

CFG = {
    "3168340070": dict(tag="normal",   seam=74, cx=63.56, cy=60.71, Rg=43.45, disabled=False, txt="blue",   boxes=((20, 76, 58, 100), (80, 76, 114, 100))),
    "1666869563": dict(tag="hover",    seam=84, cx=69.50, cy=67.68, Rg=48.19, disabled=False, txt="blue",   boxes=((22, 86, 64, 110), (94, 86, 126, 110))),
    "2672359188": dict(tag="disabled", seam=74, cx=63.56, cy=60.71, Rg=43.45, disabled=True,  txt="silver", boxes=((20, 76, 58, 100), (80, 76, 114, 100))),
}
ORDER = ("1666869563", "3168340070", "2672359188")

P = dict(
    ang_L=(116.0, 156.0), ang_R=(24.0, 54.0), ang_pad=16.0, ang_feather=7.0,
    dr=0.4, dth=0.5,
    y_feather=(0.5, 2.8),
    r_outer=(0.855, 1.02), med_k=11, gauss_sig=8.0, strength=0.92,
    chroma_smooth=0.45, grad_p=(30.0, 55.0), prot_scale=1.0,
    chroma_gold=0.95, chroma_red=0.95,
    extra_ang=(96.0, 118.0), extra_r=(0.62, 0.855), extra_feather=5.0, extra_y_feather=(1.0, 3.5),
    dis_inner=True, r_inner=(0.55, 0.855), in_med_k=11, in_gauss_sig=7.5,
    in_strength=0.70, in_grad_p=(24.0, 46.0), in_y_feather=(1.0, 3.5),
    lum_hi=204.0, lum_hi_k=0.35,
    # 新增：假高光条压制
    streak_L_hi=0.62,       # 彩色态高光亮度压缩：L'=180+(L-180)*k
    streak_a_warm=1.5,      # 回暖偏置
    streak_w=0.85,
    dis_streak_hi=182.0, dis_streak_k=0.45, dis_streak_w=0.85,
    dis_vis_w=0.55,         # 禁用态原图可见高光保留权重
)

GOLD_A = [(85, 15.0), (100, 13.5), (110, 13.0), (130, 12.0), (150, 9.5), (170, 8.0),
          (190, 6.0), (205, 4.0), (215, 2.5), (225, 0.0), (240, -3.0), (255, -6.5)]
GOLD_B = [(85, 32.0), (100, 33.5), (120, 34.0), (140, 35.0), (150, 36.0), (165, 39.5),
          (175, 41.0), (190, 42.5), (205, 42.0), (220, 41.0), (240, 40.0)]
RED_A = [(58, 18.0), (68, 25.0), (76, 32.0), (86, 39.0), (100, 44.5), (135, 45.0)]
RED_B = [(60, 27.0), (90, 30.5), (100, 31.5), (135, 31.5)]
# 干净高光 a 预期（上半圈原样区统计）
HL_A = [(180, 8.0), (195, 5.5), (210, 2.5), (225, -0.5), (240, -5.0), (255, -8.0)]
HL_B = [(180, 40.0), (210, 40.5), (240, 39.5)]


def pw(tbl, L):
    xs = np.array([t[0] for t in tbl], np.float32); ys = np.array([t[1] for t in tbl], np.float32)
    return np.interp(L, xs, ys)


def sstep(a, b, x):
    t = np.clip((x - a) / (b - a + 1e-9), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def rect_mask(h, w, box, feather=4.0):
    x0, y0, x1, y1 = box
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    return (sstep(x0 - feather, x0, xx) * (1 - sstep(x1, x1 + feather, xx)) *
            sstep(y0 - feather, y0, yy) * (1 - sstep(y1, y1 + feather, yy))).astype(np.float32)


def sample_bilinear(img, xs, ys):
    h, w = img.shape[:2]
    x0 = np.floor(xs).astype(int); y0 = np.floor(ys).astype(int)
    fx = (xs - x0)[..., None]; fy = (ys - y0)[..., None]
    x0c = np.clip(x0, 0, w - 2); y0c = np.clip(y0, 0, h - 2)
    ok = (xs >= 0) & (xs <= w - 1.001) & (ys >= 0) & (ys <= h - 1.001)
    a = img[y0c, x0c]; b = img[y0c, x0c + 1]
    c = img[y0c + 1, x0c]; d = img[y0c + 1, x0c + 1]
    v = (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy
    return v, ok


def geom_maps(c, h, w, prm):
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    rmap = np.hypot(xx - c["cx"], yy - c["cy"])
    thmap = (np.degrees(np.arctan2(yy - c["cy"], xx - c["cx"])) + 360.0) % 360.0
    waL = sstep(prm["ang_L"][0] - prm["ang_feather"], prm["ang_L"][0], thmap) * (1 - sstep(prm["ang_L"][1], prm["ang_L"][1] + prm["ang_feather"], thmap))
    waR = sstep(prm["ang_R"][0] - prm["ang_feather"], prm["ang_R"][0], thmap) * (1 - sstep(prm["ang_R"][1], prm["ang_R"][1] + prm["ang_feather"], thmap))
    return yy, xx, rmap, thmap, np.maximum(waL, waR)


def w_band(c, rmap, yy, rlo, rhi, yfe, opaque):
    Rg = c["Rg"]
    wr = sstep(rlo * Rg - 0.6, rlo * Rg + 0.8, rmap) * (1 - sstep(rhi * Rg - 0.9, rhi * Rg, rmap))
    wy = sstep(c["seam"] + yfe[0], c["seam"] + yfe[1], yy)
    return (wr * wy * opaque.astype(np.float32)).astype(np.float32)


def chroma_repair(arr, lab, w_roi, prm, gain=1.0):
    if gain <= 0:
        return
    Lch = lab[..., 0]
    R = arr[..., 0].astype(np.float32); G = arr[..., 1].astype(np.float32); B = arr[..., 2].astype(np.float32)
    sa = np.clip(G / np.maximum(R, 1), 0, 2)
    blue = (B - R > 14) & (B >= G)
    a0 = lab[..., 1] - 128.0; b0 = lab[..., 2] - 128.0
    gold = (w_roi > 1e-4) & (~blue) & (sa >= 0.55) & (b0 > 14) & (Lch > 70) & (a0 > -30)
    red = (w_roi > 1e-4) & (~blue) & (sa < 0.56) & (Lch > 55) & (a0 > 30)
    ag = pw(GOLD_A, Lch); bg = pw(GOLD_B, Lch)
    wg = w_roi * prm["chroma_gold"] * gain * sstep(1.0, 6.0, ag - a0) * gold
    lab[..., 1] += (ag - a0) * wg
    wgb = w_roi * prm["chroma_gold"] * gain * sstep(1.5, 6.0, bg - b0) * gold
    lab[..., 2] += (bg - b0) * wgb * 0.85
    ar = pw(RED_A, Lch); br = pw(RED_B, Lch)
    wr = w_roi * prm["chroma_red"] * gain * sstep(1.0, 5.0, ar - a0) * red
    lab[..., 1] += (ar - a0) * wr
    wbr = w_roi * prm["chroma_red"] * gain * sstep(1.5, 6.0, br - b0) * red
    lab[..., 2] += (br - b0) * wbr * 0.6


def angular_regularize(arr, lab, c, prm, w_side, prot, med_k, gauss_sig, strength, chroma_smooth):
    h, w = lab.shape[:2]
    sel = w_side > 1e-4
    ys0, xs0 = np.where(sel)
    if len(ys0) == 0:
        return lab.copy(), np.zeros((h, w), np.float32)
    yy, xx, rmap, thmap, _ = geom_maps(c, h, w, prm)
    r_sel = rmap[sel]; r0min, r0max = float(r_sel.min()), float(r_sel.max())
    Rs = np.arange(max(0.5, r0min - 0.5), r0max + 0.5 + 1e-6, prm["dr"])
    lab2 = lab.copy(); w_total = np.zeros((h, w), np.float32)
    for (tha, thb) in (prm["ang_L"], prm["ang_R"]):
        ths = np.arange(tha - prm["ang_pad"], thb + prm["ang_pad"] + 1e-6, prm["dth"])
        TH, RR = np.meshgrid(np.radians(ths), Rs)
        XS = c["cx"] + RR * np.cos(TH); YS = c["cy"] + RR * np.sin(TH)
        vals, ok = sample_bilinear(lab, XS, YS)
        alv, _ = sample_bilinear(arr[..., 3:4].astype(np.float32), XS, YS)
        ok = ok & (alv[..., 0] > 250)
        vals = vals * ok[..., None]
        T = np.zeros_like(vals)
        n = len(ths); half = med_k // 2
        idx = np.arange(n); sig = gauss_sig / prm["dth"]
        Kbase = np.exp(-0.5 * ((idx[:, None] - idx[None, :]) / sig) ** 2)
        for i in range(len(Rs)):
            row = vals[i]; okr = ok[i]
            if okr.sum() < 6:
                T[i] = row; continue
            med = row.copy()
            for j in range(n):
                j0 = max(0, j - half); j1 = min(n, j + half + 1)
                m = okr[j0:j1]
                if m.sum() >= 3:
                    med[j] = np.median(row[j0:j1][m], axis=0)
            Kl = Kbase * okr[None, :]
            T[i] = (Kl @ med) / (Kl.sum(1, keepdims=True) + 1e-9)
        wl = w_side * sstep(tha - prm["ang_feather"], tha, thmap) * (1 - sstep(thb, thb + prm["ang_feather"], thmap))
        ys, xs = np.where(wl > 1e-4)
        if len(ys) == 0:
            continue
        ri = (rmap[ys, xs] - Rs[0]) / prm["dr"]
        r0 = np.clip(np.floor(ri).astype(int), 0, len(Rs) - 2); fr = (ri - r0)[:, None]
        ti = (thmap[ys, xs] - ths[0]) / prm["dth"]
        t0 = np.clip(np.floor(ti).astype(int), 0, len(ths) - 2); ft = (ti - t0)[:, None]
        tgt = (T[r0, t0] * (1 - fr) + T[r0 + 1, t0] * fr) * (1 - ft) + \
              (T[r0, t0 + 1] * (1 - fr) + T[r0 + 1, t0 + 1] * fr) * ft
        wgt = np.clip(wl[ys, xs] * (1.0 - prm["prot_scale"] * prot[ys, xs]) * strength, 0, 1)
        cur = lab[ys, xs]
        chw = np.array([1.0, chroma_smooth, chroma_smooth], np.float32)[None, :]
        lab2[ys, xs] = cur + (tgt - cur) * (wgt[:, None] * chw)
        w_total[ys, xs] = np.maximum(w_total[ys, xs], wgt)
    return lab2, w_total


def source_cover(src_path, h, w):
    """原图被烘焙文字遮挡(蓝字/白描边/超出原画布)的掩码，1=遮挡(重建区)，0=原图可见。"""
    src = np.array(Image.open(src_path).convert("RGBA")).astype(int)
    sh, sw = src.shape[:2]
    S = np.zeros((h, w, 4), int); S[:min(sh, h), :min(sw, w)] = src[:min(sh, h), :min(sw, w)]
    R, G, B, A = S[..., 0], S[..., 1], S[..., 2], S[..., 3]
    blue = (B > 140) & (B - R > 70)
    white = (R > 232) & (G > 232) & (B > 232)
    cov = (blue | white) | (A == 0)
    return cov.astype(np.float32)


def refine_state(name, prm=None, src_cover=None):
    prm = dict(P) if prm is None else dict(P, **prm)
    c = CFG[name]
    arr = np.array(Image.open(os.path.join(V35, f"{name}_v35F_disc.png")).convert("RGBA"))
    h, w = arr.shape[:2]
    lab = cv2.cvtColor(arr[..., :3], cv2.COLOR_RGB2LAB).astype(np.float32)
    opaque = (arr[..., 3] > 250)
    yy, xx, rmap, thmap, w_ang = geom_maps(c, h, w, prm)
    w_outer = w_ang * w_band(c, rmap, yy, *prm["r_outer"], prm["y_feather"], opaque)
    w_inner = w_ang * w_band(c, rmap, yy, *prm["r_inner"], prm["in_y_feather"], opaque)
    ea = prm["extra_ang"]; ef = prm["extra_feather"]
    w_ea = sstep(ea[0] - ef, ea[0], thmap) * (1 - sstep(ea[1], ea[1] + ef, thmap))
    w_extra = w_ea * w_band(c, rmap, yy, *prm["extra_r"], prm["extra_y_feather"], opaque)
    w_repair = np.maximum(w_outer, w_extra)

    Lsm = cv2.GaussianBlur(lab[..., 0], (0, 0), 0.6)
    gx = cv2.Sobel(Lsm, cv2.CV_32F, 1, 0, ksize=3) / 4.0
    gy = cv2.Sobel(Lsm, cv2.CV_32F, 0, 1, ksize=3) / 4.0
    gmag = np.hypot(gx, gy)
    Rf = arr[..., 0].astype(np.float32); Gf = arr[..., 1].astype(np.float32); Bf = arr[..., 2].astype(np.float32)
    bluef = ((Bf - Rf > 14) & (Bf >= Gf)).astype(np.float32)
    blue_blur = cv2.GaussianBlur(bluef, (0, 0), 0.7)
    prot = np.maximum(np.maximum(sstep(prm["grad_p"][0], prm["grad_p"][1], gmag), (Lsm < 48).astype(np.float32)), blue_blur)
    prot_in = np.maximum(np.maximum(sstep(prm["in_grad_p"][0], prm["in_grad_p"][1], gmag), (Lsm < 48).astype(np.float32)), blue_blur)

    lab1 = lab.copy()
    if not c["disabled"]:
        chroma_repair(arr, lab1, w_repair, prm, gain=1.0)
    lab2, wt = angular_regularize(arr, lab1, c, prm, w_outer, prot, prm["med_k"], prm["gauss_sig"],
                                  prm["strength"], prm["chroma_smooth"])
    if c["disabled"] and prm["dis_inner"]:
        lab2, wt_in = angular_regularize(arr, lab2, c, prm, w_inner, prot_in, prm["in_med_k"],
                                         prm["in_gauss_sig"], prm["in_strength"], 0.0)
        wt = np.maximum(wt, wt_in)
    if not c["disabled"]:
        chroma_repair(arr, lab2, w_repair, prm, gain=1.0)
    if c["disabled"]:
        m = wt > 0.02
        Lv = lab2[..., 0]; hi = prm["lum_hi"]
        lab2[..., 0] = np.where(m & (Lv > hi), hi + (Lv - hi) * prm["lum_hi_k"], Lv)
        lab2[..., 1][m] = 128.0; lab2[..., 2][m] = 125.0

    # ---------- 新增：底部假高光/亮白条压制（两个角窗、seam 下方） ----------
    bmask = np.maximum(rect_mask(h, w, c["boxes"][0], 3.5), rect_mask(h, w, c["boxes"][1], 3.5))
    wy = sstep(c["seam"] + 0.3, c["seam"] + 2.2, yy)
    wst = (bmask * wy * opaque.astype(np.float32)).astype(np.float32)
    L2 = lab2[..., 0]; a2 = lab2[..., 1] - 128.0; b2 = lab2[..., 2] - 128.0
    if not c["disabled"]:
        sa = np.clip(Gf / np.maximum(Rf, 1), 0, 2)
        gold = (~((Bf - Rf > 14) & (Bf >= Gf))) & (sa >= 0.55) & (b2 > 20) & (a2 > -30)
        pale = gold.astype(np.float32) * sstep(178.0, 188.0, L2) * (1.0 - sstep(0.0, 5.0, a2))
        wS = wst * pale * prm["streak_w"] * (1.0 - 0.9 * prot)
        L_t = 180.0 + (L2 - 180.0) * prm["streak_L_hi"]
        a_t = pw(HL_A, L2) + prm["streak_a_warm"]
        b_t = pw(HL_B, L2)
        lab2[..., 0] = L2 + (L_t - L2) * wS
        lab2[..., 1] = 128.0 + a2 + (a_t - a2) * wS
        lab2[..., 2] = 128.0 + b2 + (b_t - b2) * wS * 0.6
    else:
        visited = np.ones_like(wst) if src_cover is None else (prm["dis_vis_w"] + (1 - prm["dis_vis_w"]) * src_cover)
        bright = sstep(178.0, 188.0, L2)
        wS = wst * bright * prm["dis_streak_w"] * visited * (1.0 - 0.9 * prot_in)
        L_t = prm["dis_streak_hi"] + (L2 - prm["dis_streak_hi"]) * prm["dis_streak_k"]
        lab2[..., 0] = L2 + (L_t - L2) * wS
        ms = wS > 1e-4
        lab2[..., 1][ms] = 128.0; lab2[..., 2][ms] = 125.0

    conv = cv2.cvtColor(np.clip(lab2, 0, 255).astype(np.uint8), cv2.COLOR_LAB2RGB)
    out = arr.copy()
    # 仅允许两个角窗/环带掩码内（且 seam 下方）像素变化
    allow = (wst > 1e-4) | (wt > 1e-4) | (w_repair > 1e-4) | (w_inner > 1e-4)
    m = (np.abs(lab2 - lab).max(-1) > 0.01) & allow
    out[..., :3][m] = conv[m]
    return arr, out, m


def save_bundle(name, disc_rgba, txt_suffix):
    txt = np.array(Image.open(os.path.join(V30, f"{name}_text_{txt_suffix}.png")).convert("RGBA"))
    assert txt.shape == disc_rgba.shape
    comp = np.array(Image.alpha_composite(Image.fromarray(disc_rgba, "RGBA"), Image.fromarray(txt, "RGBA")))
    for stem, arr in ((f"{name}_v39_disc", disc_rgba), (f"{name}_v39_{txt_suffix}", comp)):
        p_png = os.path.join(OUT, stem + ".png")
        Image.fromarray(arr, "RGBA").save(p_png, optimize=True)
        p_webp = os.path.join(OUT, stem + ".webp")
        Image.fromarray(arr, "RGBA").save(p_webp, format="WEBP", lossless=True, quality=100, method=6, exact=True)
        back_png = np.array(Image.open(p_png).convert("RGBA"))
        back_webp = np.array(Image.open(p_webp).convert("RGBA"))
        assert np.array_equal(back_png, arr), f"PNG 回读不一致: {stem}"
        dmax = int(np.abs(back_webp.astype(int) - arr.astype(int)).max())
        assert dmax <= 2, f"WebP 回读差过大 {dmax}: {stem}"
        print(f"  saved {stem}.png/.webp  {arr.shape[1]}x{arr.shape[0]}  webp回读maxΔ={dmax}")
    comp_back = np.array(Image.alpha_composite(Image.open(os.path.join(OUT, f"{name}_v39_disc.png")).convert("RGBA"),
                                              Image.fromarray(txt, "RGBA")))
    assert np.array_equal(comp_back, comp)
    return comp


def main():
    D = "/workspace/work/slim/assets/www/assets/images/"
    for name in ORDER:
        c = CFG[name]
        arr = np.array(Image.open(os.path.join(V35, f"{name}_v35F_disc.png")).convert("RGBA"))
        cov = source_cover(os.path.join(D, name + ".webp"), arr.shape[0], arr.shape[1]) if c["disabled"] else None
        base, out, mod = refine_state(name, src_cover=cov)
        assert np.array_equal(out[..., 3], base[..., 3])
        assert np.array_equal(out[~mod][:, :3], base[~mod][:, :3])
        ys, xs = np.where(mod)
        print(f"[{c['tag']}] 改动像素={int(mod.sum())} x∈[{xs.min()},{xs.max()}] y∈[{ys.min()},{ys.max()}]")
        save_bundle(name, out, c["txt"])
    print("ALL OK")


if __name__ == "__main__":
    main()
