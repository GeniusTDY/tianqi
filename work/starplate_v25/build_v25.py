#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""在 v10 成品上做最小回修：保边去噪 + 红环异色红块仅改色度（不模糊）+ 轻量接缝。"""
import sys, os
import numpy as np
import cv2
from PIL import Image

sys.path.insert(0, '/tmp/star_edit')
import build_v10 as B

OUT = '/tmp/star_edit/final25'
PERSIST = '/workspace/work/starplate_v25'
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



def red_chroma_reference(orig, clean, orr, cfg):
    """从本帧未污染像素统计每个半径上红环的干净色度基准 (a,b)。"""
    olab = cv2.cvtColor(orig[..., :3], cv2.COLOR_RGB2LAB).astype(np.float32)
    red = clean & (olab[..., 1] > 145) & ((olab[..., 1] - olab[..., 2]) > -10) & (olab[..., 0] < 200)
    prof = np.zeros((80, 2), np.float32)
    for rb in range(1, 79):
        m = red & (orr >= rb) & (orr < rb + 1)
        if m.sum() >= 3:
            prof[rb] = np.median(olab[m][:, 1:3], 0)
    have = np.where(np.abs(prof).sum(1) > 0)[0]
    if len(have) == 0:
        return None
    for rb in range(1, 79):
        if np.abs(prof[rb]).sum() == 0:
            prof[rb] = prof[have[np.argmin(np.abs(have - rb))]]
    kk = np.array([1, 2, 3, 2, 1], np.float32)
    kk /= kk.sum()
    for c in range(2):
        prof[:, c] = np.convolve(np.pad(prof[:, c], (2, 2), mode='edge'), kk, mode='valid')
    return prof


def fix_red_chroma(rgb, vis, rr, cfg, prof):
    """只调整底部红环里偏粉/偏暗红块的色度 a/b，向本帧红环基准靠拢；
    亮度 L 原样保留（不模糊、不丢纹理），金色像素不在红色掩码内，完全不动。"""
    if prof is None:
        return rgb, np.zeros(vis.shape, bool)
    scale = cfg['Rg'] / 43.45
    r0, r1 = 23.0 * scale, 41.5 * scale
    lab = cv2.cvtColor(rgb, cv2.COLOR_RGB2LAB).astype(np.float32)
    L, a, b = lab[..., 0], lab[..., 1], lab[..., 2]
    red = vis & (rr >= r0) & (rr <= r1) & (a > 140) & ((a - b) > -15) & (L < 205)
    rb = np.clip(rr, 1, 78).astype(np.int32)
    ref = prof[rb]
    dab = np.sqrt((a - ref[..., 0]) ** 2 + (b - ref[..., 1]) ** 2)
    w = np.clip((dab - 8.0) / 14.0, 0.0, 1.0) * 0.85
    target = red & (w > 0.01)
    out = lab.copy()
    out[..., 1] = np.where(target, a * (1 - w) + ref[..., 0] * w, a)
    out[..., 2] = np.where(target, b * (1 - w) + ref[..., 1] * w, b)
    conv = cv2.cvtColor(np.clip(out, 0, 255).astype(np.uint8), cv2.COLOR_LAB2RGB)
    res = rgb.copy()
    res[target] = conv[target]
    return res, target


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

    # 4) 红环不融合色块：只改色度 a/b 向本帧红环基准靠拢，不模糊、不动金色。
    keep, keep2 = B.build_masks(orig)
    oy, ox = np.mgrid[0:H0, 0:W0]
    orr = np.hypot(ox - cfg['cx'], oy - cfg['cy'])
    clean_orig = (orig[..., 3] > 40) & (~keep2)
    if name != '2672359188':
        prof = red_chroma_reference(orig, clean_orig, orr, cfg)
        rgb_fixed, fix_mask = fix_red_chroma(out[..., :3].copy(), visible, rr, cfg, prof)
        out[fix_mask, :3] = rgb_fixed[fix_mask]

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
        Image.fromarray(out, 'RGBA').save(f'{PERSIST}/{name}_v25.png')
        Image.fromarray(out, 'RGBA').save(f'{PERSIST}/{name}_v25.webp', lossless=True,
                                          quality=100, method=6)
        diff = np.any(src != out, axis=2)
        print(name, out.shape, 'visible', int(patch.sum()), 'changed', int(diff.sum()))


if __name__ == '__main__':
    main()
