#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""在 v10 成品上做最小回修：更强均值漂移 + 沿环向中值压杂色 + 接缝柔化。"""
import sys, os
import numpy as np
import cv2
from PIL import Image

sys.path.insert(0, '/tmp/star_edit')
import build_v10 as B

OUT = '/tmp/star_edit/final17'
PERSIST = '/workspace/work/starplate_v17'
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


def seam_weight(yy, cfg, half_width=4.6):
    center = cfg['seam'] + 2.4
    w = np.clip(1.0 - np.abs(yy - center) / half_width, 0.0, 1.0)
    return w * w * (3 - 2 * w)


def polar_median(rgb, valid, cx, cy, arc=3.0, n=9):
    """沿同心圆切向取中值：压掉环带里的碎色，同时保留径向分层边。"""
    H, W = rgb.shape[:2]
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    dx, dy = xx - cx, yy - cy
    r = np.maximum(np.hypot(dx, dy), 1e-3)
    ang = np.arctan2(dy, dx)
    stack, wstack = [], []
    for off in np.linspace(-arc, arc, n):
        a2 = ang + off / r
        sx = np.clip(cx + r * np.cos(a2), 0, W - 1).astype(np.float32)
        sy = np.clip(cy + r * np.sin(a2), 0, H - 1).astype(np.float32)
        samp = cv2.remap(rgb, sx, sy, cv2.INTER_LINEAR,
                         borderMode=cv2.BORDER_REPLICATE).astype(np.float32)
        m = cv2.remap(valid.astype(np.float32), sx, sy, cv2.INTER_NEAREST) > 0.5
        samp[~m] = np.nan
        stack.append(samp)
    stack = np.stack(stack, axis=0)
    med = np.nanmedian(stack, axis=0)
    bad = np.isnan(med).any(axis=2)
    med[bad] = rgb[bad].astype(np.float32)
    return np.clip(med, 0, 255).astype(np.uint8)


def build_one(name, sp=3.2, sr=34, seam_strength=0.82, arc=3.0, n=9):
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
    # 所有可见的 v10 补块都纳入去杂色（含内圈 r<16 的小块）
    visible = repair & (src[..., 3] > 0) & (~text_dil) & (rr <= cfg['Rg'] + 5.0)
    repair_near = cv2.dilate(repair.astype(np.uint8), np.ones((3, 3), np.uint8),
                             iterations=1).astype(bool)
    seam_region = repair_near & (src[..., 3] > 0) & (~text_dil) & (rr <= cfg['Rg'] + 5.0)

    rgb = src[..., :3].copy()
    # 1) 均值漂移压平块状杂色
    ms = cv2.pyrMeanShiftFiltering(rgb, sp=sp, sr=sr, maxLevel=1)
    # 2) 沿同心圆切向中值，去掉残余单像素碎色
    sample_valid = (src[..., 3] > 0) & (~text_dil) & (rr <= cfg['Rg'] + 5.0)
    pol = polar_median(ms, sample_valid, cfg['cx'], cfg['cy'], arc=arc, n=n)

    out = src.copy()
    out[visible, :3] = pol[visible]

    # 接缝处只柔化低频颜色断层，保留金环/三角的高频边缘。
    sw = seam_weight(yy, cfg) * seam_region
    seam_mask = sw > 1e-6
    origf = out[..., :3].astype(np.float32)
    low = cv2.GaussianBlur(origf, (0, 0), 1.15)
    high = origf - low
    low_blur = cv2.GaussianBlur(low, (3, 9), sigmaX=0.7, sigmaY=1.8)
    w3 = (sw * seam_strength)[..., None]
    new_rgb = np.clip(low * (1 - w3) + low_blur * w3 + high, 0, 255).astype(np.uint8)
    out[seam_mask, :3] = new_rgb[seam_mask]

    # alpha 只在接缝核心做极小柔化，不碰文字和接缝外像素。
    alpha_mask = seam_mask & (sw > 0.08)
    if alpha_mask.any():
        aw = (sw * 0.22)[alpha_mask]
        ablur = cv2.GaussianBlur(out[..., 3], (3, 3), 0.6)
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
        Image.fromarray(out, 'RGBA').save(f'{PERSIST}/{name}_v17.png')
        Image.fromarray(out, 'RGBA').save(f'{PERSIST}/{name}_v17.webp', lossless=True,
                                          quality=100, method=6)
        diff = np.any(src != out, axis=2)
        print(name, out.shape, 'visible', int(patch.sum()), 'changed', int(diff.sum()))


if __name__ == '__main__':
    main()
