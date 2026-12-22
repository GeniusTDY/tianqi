#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""在 v10 成品上做最小回修：保边去噪 + 同色系局部融合（不碰金色）+ 轻量接缝。"""
import sys, os
import numpy as np
import cv2
from PIL import Image

sys.path.insert(0, '/tmp/star_edit')
import build_v10 as B

OUT = '/tmp/star_edit/final24'
PERSIST = '/workspace/work/starplate_v24'
os.makedirs(OUT, exist_ok=True)
os.makedirs(PERSIST, exist_ok=True)

CFG = {
    '3168340070': dict(k=5, cx=63.56, cy=60.71, Rg=43.45, seam=74),
    '2672359188': dict(k=5, cx=63.56, cy=60.71, Rg=43.45, seam=74),
    '1666869563': dict(k=6, cx=69.50, cy=67.68, Rg=48.19, seam=84),
}


def shifted_text_mask(orig, k):
    keep, keep2 = B.build_masks(orig)
    H, W = keep2.shape
    m = np.zeros((H + k, W), np.uint8)
    m[k:k + H] = keep2.astype(np.uint8)
    dil = cv2.dilate(m, np.ones((3, 3), np.uint8), iterations=1).astype(bool)
    return m.astype(bool), dil


def seam_weight(yy, cfg, half_width=2.8):
    center = cfg['seam'] + 2.4
    w = np.clip(1.0 - np.abs(yy - center) / half_width, 0.0, 1.0)
    return w * w * (3 - 2 * w)


def lab_bilateral(rgb, sl=9.0, scl=10.0, sab=16.0, ss=1.6):
    """Lab 亮度/色度分别做小范围保边去噪：统一同色块内的明暗斑驳，保留硬边缘。"""
    lab = cv2.cvtColor(rgb, cv2.COLOR_RGB2LAB).astype(np.float32)
    lab[..., 0] = cv2.bilateralFilter(lab[..., 0], d=5, sigmaColor=scl, sigmaSpace=ss)
    for ch in (1, 2):
        lab[..., ch] = cv2.bilateralFilter(lab[..., ch], d=5, sigmaColor=sab, sigmaSpace=ss)
    return cv2.cvtColor(np.clip(lab, 0, 255).astype(np.uint8), cv2.COLOR_LAB2RGB)


def median_outlier(rgb, thresh=9.0, mix=0.85):
    """3x3 中值只替换孤立异常点，不改变成片的结构与边线。"""
    med = cv2.medianBlur(rgb, 3).astype(np.float32)
    f = rgb.astype(np.float32)
    d = np.sqrt(((f - med) ** 2).sum(2))
    a = (np.clip((d - thresh) / thresh, 0, 1) * mix)[..., None]
    out = f * (1 - a) + med * a
    return np.clip(out, 0, 255).astype(np.uint8)


def selective_polar(rgb, valid, cx, cy, arc=1.5, n=5, thresh=18.0, mix=0.75):
    """沿同心圆切向取中值，只对偏离中值的碎色做混合，保留清晰边缘。"""
    H, W = rgb.shape[:2]
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    dx, dy = xx - cx, yy - cy
    r = np.maximum(np.hypot(dx, dy), 1e-3)
    ang = np.arctan2(dy, dx)
    stack = []
    for off in np.linspace(-arc, arc, n):
        a2 = ang + off / r
        sx = np.clip(cx + r * np.cos(a2), 0, W - 1).astype(np.float32)
        sy = np.clip(cy + r * np.sin(a2), 0, H - 1).astype(np.float32)
        samp = cv2.remap(rgb, sx, sy, cv2.INTER_LINEAR,
                         borderMode=cv2.BORDER_REPLICATE).astype(np.float32)
        m = cv2.remap(valid.astype(np.float32), sx, sy, cv2.INTER_NEAREST) > 0.5
        samp[~m] = np.nan
        stack.append(samp)
    med = np.nanmedian(np.stack(stack, 0), 0)
    bad = np.isnan(med).any(axis=2)
    med[bad] = rgb[bad].astype(np.float32)
    d = np.sqrt(((rgb.astype(np.float32) - med) ** 2).sum(2))
    a = np.clip((d - thresh) / thresh, 0, 1)[..., None] * mix
    out = rgb.astype(np.float32) * (1 - a) + med * a
    return np.clip(out, 0, 255).astype(np.uint8)



def same_hue_fusion(rgb, vis, rr, th, cfg, valid, gray, mod_region):
    """只在底部红环/三角周边的同色系内部做邻域融合：红色与红色、灰色与灰色，
    不跨金边取样，也不修改金色像素。"""
    scale = cfg['Rg'] / 43.45
    r0, r1 = 23.0 * scale, 41.5 * scale
    region = valid & (rr >= r0) & (rr <= r1) & (th > 10) & (th < 175)
    lab = cv2.cvtColor(rgb, cv2.COLOR_RGB2LAB).astype(np.float32)
    L, a, b = lab[..., 0], lab[..., 1], lab[..., 2]
    if gray:
        sample = region & (np.abs(a - 128) < 18) & (np.abs(b - 128) < 20) & (L > 45) & (L < 215)
        sigma_s, sigma_r, bl = 1.1, 14.0, 0.35
    else:
        sample = region & (a > 140) & ((a - b) > -15) & (L < 205)
        sigma_s, sigma_r, bl = 1.2, 16.0, 0.38
    target = mod_region & sample
    if not target.any():
        return rgb, np.zeros(sample.shape, bool)
    H, W = sample.shape
    rad = 1
    pL = np.pad(L, rad, mode='edge')
    pa = np.pad(a, rad, mode='edge')
    pb = np.pad(b, rad, mode='edge')
    pr = np.pad(sample.astype(np.float32), rad, mode='constant')
    accL = np.zeros_like(L)
    accA = np.zeros_like(L)
    accB = np.zeros_like(L)
    ws = np.zeros_like(L)
    for dy in range(-rad, rad + 1):
        for dx in range(-rad, rad + 1):
            if dx == 0 and dy == 0:
                continue
            sL = pL[rad + dy:rad + dy + H, rad + dx:rad + dx + W]
            sA = pa[rad + dy:rad + dy + H, rad + dx:rad + dx + W]
            sB = pb[rad + dy:rad + dy + H, rad + dx:rad + dx + W]
            sr = pr[rad + dy:rad + dy + H, rad + dx:rad + dx + W]
            d = (L - sL) ** 2 + (a - sA) ** 2 + (b - sB) ** 2
            w = np.exp(-(dx * dx + dy * dy) / (2 * sigma_s * sigma_s)) * \
                np.exp(-d / (2 * sigma_r * sigma_r)) * sr
            accL += sL * w
            accA += sA * w
            accB += sB * w
            ws += w
    has = target & (ws > 0.05)
    out = lab.copy()
    for arr, base, acc in ((out[..., 0], L, accL), (out[..., 1], a, accA), (out[..., 2], b, accB)):
        arr[has] = base[has] * (1 - bl) + (acc[has] / ws[has]) * bl
    conv = cv2.cvtColor(np.clip(out, 0, 255).astype(np.uint8), cv2.COLOR_LAB2RGB)
    res = rgb.copy()
    res[has] = conv[has]
    return res, has


def build_one(name):
    cfg = CFG[name]
    src = np.array(Image.open(f'/tmp/star_edit/final10/{name}.png').convert('RGBA'))
    orig = B.load(f'/tmp/star_edit/backup/{name}.webp')
    H, W = src.shape[:2]
    H0, W0 = orig.shape[:2]
    k = cfg['k']
    text_m, text_dil = shifted_text_mask(orig, k)

    yy, xx = np.mgrid[0:H, 0:W]
    rr = np.hypot(xx - cfg['cx'], yy - cfg['cy'])
    repair = np.zeros((H, W), bool)
    repair[:H0] = np.any(src[:H0] != orig, axis=2)
    visible = repair & (src[..., 3] > 0) & (~text_dil) & (rr <= cfg['Rg'] + 5.0)
    repair_near = cv2.dilate(repair.astype(np.uint8), np.ones((3, 3), np.uint8),
                             iterations=1).astype(bool)
    seam_region = repair_near & (src[..., 3] > 0) & (~text_dil) & (rr <= cfg['Rg'] + 5.0)

    rgb = src[..., :3].copy()
    # 1) Lab 亮度/色度分别小范围保边去噪，压掉斑驳但保留硬边
    lb = lab_bilateral(rgb, sl=9.0, scl=10.0, sab=16.0, ss=1.6)
    # 2) 3x3 中值只修孤立异常点
    mo = median_outlier(lb, thresh=9.0, mix=0.85)
    # 3) 沿环向中值，只修偏离切向中值的碎色
    valid = (src[..., 3] > 0) & (~text_dil) & (rr <= cfg['Rg'] + 5.0)
    clean = selective_polar(mo, valid, cfg['cx'], cfg['cy'],
                            arc=2.5, n=7, thresh=12.0, mix=0.8)

    out = src.copy()
    out[visible, :3] = clean[visible]

    # 4) 底部红环/三角周边同色系内部局部融合，金色完全不动。
    gray = (name == '2672359188')
    th_ang = (np.degrees(np.arctan2(yy - cfg['cy'], xx - cfg['cx'])) + 360) % 360
    valid_all = np.zeros((H, W), bool)
    valid_all[:H0] = orig[..., 3] > 40
    valid_all &= ~text_dil
    valid_all |= visible
    rgb_fused, fuse_mask = same_hue_fusion(out[..., :3].copy(), visible, rr, th_ang, cfg,
                                           valid_all, gray, visible)
    out[fuse_mask, :3] = rgb_fused[fuse_mask]

    # 轻量接缝柔化：窄带、低强度，避免糊掉高频
    sw = seam_weight(yy, cfg) * seam_region
    seam_mask = sw > 1e-6
    origf = out[..., :3].astype(np.float32)
    low = cv2.GaussianBlur(origf, (0, 0), 1.0)
    high = origf - low
    low_blur = cv2.GaussianBlur(low, (3, 5), sigmaX=0.5, sigmaY=1.0)
    w3 = (sw * 0.5)[..., None]
    new_rgb = np.clip(low * (1 - w3) + low_blur * w3 + high, 0, 255).astype(np.uint8)
    out[seam_mask, :3] = new_rgb[seam_mask]

    alpha_mask = seam_mask & (sw > 0.08)
    if alpha_mask.any():
        aw = (sw * 0.10)[alpha_mask]
        ablur = cv2.GaussianBlur(out[..., 3], (3, 3), 0.5)
        alpha_sel = out[alpha_mask, 3].astype(np.float32)
        new_alpha = np.clip(alpha_sel * (1 - aw) + ablur[alpha_mask].astype(np.float32) * aw,
                            0, 255).astype(np.uint8)
        out[alpha_mask, 3] = new_alpha
    return src, out, visible


def main():
    names = sys.argv[1:] or list(CFG.keys())
    for name in names:
        src, out, patch = build_one(name)
        Image.fromarray(out, 'RGBA').save(f'{OUT}/{name}.png')
        Image.fromarray(out, 'RGBA').save(f'{OUT}/{name}.webp', lossless=True,
                                          quality=100, method=6)
        Image.fromarray(out, 'RGBA').save(f'{PERSIST}/{name}_v24.png')
        Image.fromarray(out, 'RGBA').save(f'{PERSIST}/{name}_v24.webp', lossless=True,
                                          quality=100, method=6)
        diff = np.any(src != out, axis=2)
        print(name, out.shape, 'visible', int(patch.sum()), 'changed', int(diff.sum()))


if __name__ == '__main__':
    main()
