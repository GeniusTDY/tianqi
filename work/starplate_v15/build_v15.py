#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""在 v10 成品上做最小回修：局部去杂色 + 水平接缝柔化（候选实验）。"""
import sys, os
import numpy as np
import cv2
from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, '/tmp/star_edit')
import build_v10 as B

OUT = '/tmp/star_edit/cand15'
PERSIST = '/workspace/work/starplate_v15'
os.makedirs(OUT, exist_ok=True)
os.makedirs(PERSIST, exist_ok=True)

CFG = {
    '3168340070': dict(k=5, cx=63.56, cy=60.71, Rg=43.45, y0=70, y1=90, seam=74),
    '2672359188': dict(k=5, cx=63.56, cy=60.71, Rg=43.45, y0=70, y1=90, seam=74),
    '1666869563': dict(k=6, cx=69.50, cy=67.68, Rg=48.19, y0=80, y1=102, seam=84),
}


def shifted_text_mask(orig, k):
    keep, keep2 = B.build_masks(orig)
    H, W = keep2.shape
    m = np.zeros((H + k, W), np.uint8)
    m[k:k + H] = keep2.astype(np.uint8)
    dil = cv2.dilate(m, np.ones((3, 3), np.uint8), iterations=1).astype(bool)
    return m.astype(bool), dil


def seam_weight(yy, cfg, mode='e_polish'):
    # 水平接缝核心在 seam..seam+5，向上下短羽化
    center = cfg['seam'] + 2.4
    half_width = 5.1 if mode == 'g_smooth' else 4.2
    w = np.clip(1.0 - np.abs(yy - center) / half_width, 0.0, 1.0)
    w = w * w * (3 - 2 * w)
    return w


def retouch(name, mode):
    cfg = CFG[name]
    src = np.array(Image.open(f'/tmp/star_edit/final10/{name}.png').convert('RGBA'))
    orig = B.load(f'/tmp/star_edit/backup/{name}.webp')
    H, W = orig.shape[:2]
    k = cfg['k']
    text_m, text_dil = shifted_text_mask(orig, k)

    yy, xx = np.mgrid[0:src.shape[0], 0:W]
    rr = np.hypot(xx - cfg['cx'], yy - cfg['cy'])
    band = (yy >= cfg['y0']) & (yy <= cfg['y1'])
    diff0 = np.any(src[:H] != orig, axis=2)
    repair = np.zeros(src.shape[:2], dtype=bool)
    repair[:H] = diff0
    repair_near = cv2.dilate(repair.astype(np.uint8), np.ones((3, 3), np.uint8),
                            iterations=1).astype(bool)
    valid_geo = (src[..., 3] > 0) & (rr >= 16.0) & (rr <= cfg['Rg'] + 5.0)
    patch = repair & band & valid_geo & (~text_dil)
    seam_region = repair_near & band & valid_geo & (~text_dil)

    rgb = src[..., :3].copy()
    den = rgb.copy()
    if mode == 'a_bilat':
        bil = cv2.bilateralFilter(rgb, 7, 20, 2.6)
        den = cv2.addWeighted(rgb, 0.42, bil, 0.58, 0)
    elif mode == 'b_nlm':
        nlm = cv2.fastNlMeansDenoisingColored(rgb, None, 3.2, 3.2, 7, 21)
        den = cv2.addWeighted(rgb, 0.45, nlm, 0.55, 0)
    elif mode == 'c_speck':
        med = cv2.medianBlur(rgb, 3)
        diff = np.linalg.norm(rgb.astype(np.float32) - med.astype(np.float32), axis=2)
        outlier = (diff > 34) & patch
        den[outlier] = med[outlier]
        bil = cv2.bilateralFilter(den, 5, 15, 2.0)
        m2 = patch & (diff > 16)
        den[m2] = cv2.addWeighted(den, 0.72, bil, 0.28, 0)[m2]
    elif mode in ('d_combo', 'e_polish', 'f_soft', 'g_smooth'):
        med = cv2.medianBlur(rgb, 3)
        diff = np.linalg.norm(rgb.astype(np.float32) - med.astype(np.float32), axis=2)
        if mode == 'd_combo':
            outlier_thr, mix = 30, 0.50
        elif mode == 'e_polish':
            outlier_thr, mix = 27, 0.62
        elif mode == 'f_soft':
            outlier_thr, mix = 23, 0.76
        else:
            outlier_thr, mix = 20, 0.86
        outlier = (diff > outlier_thr) & patch
        den[outlier] = med[outlier]
        sigma_color = {'e_polish': 18, 'f_soft': 24, 'g_smooth': 28}.get(mode, 18)
        bil = cv2.bilateralFilter(den, 7, sigma_color, 2.4)
        den = cv2.addWeighted(den, 1.0 - mix, bil, mix, 0)

    out = src.copy()
    out[patch, :3] = den[patch]

    # 接缝处只柔化低频颜色断层，保留金环/三角的高频边缘；严格限制在接缝掩膜内。
    sw = seam_weight(yy, cfg, mode) * seam_region
    seam_mask = sw > 1e-6
    if mode in ('e_polish', 'f_soft', 'g_smooth'):
        seam_strength = {'e_polish': 0.58, 'f_soft': 0.76, 'g_smooth': 0.88}[mode]
        origf = out[..., :3].astype(np.float32)
        low = cv2.GaussianBlur(origf, (0, 0), 1.15)
        high = origf - low
        low_blur = cv2.GaussianBlur(low, (3, 9), sigmaX=0.7, sigmaY=1.8)
        w3 = (sw * seam_strength)[..., None]
        new_rgb = np.clip(low * (1 - w3) + low_blur * w3 + high, 0, 255).astype(np.uint8)
        out[seam_mask, :3] = new_rgb[seam_mask]
    else:
        blur = cv2.GaussianBlur(out[..., :3], (3, 5), 0.75)
        w3 = (sw * 0.42)[..., None]
        new_rgb = np.clip(out[..., :3].astype(np.float32) * (1 - w3)
                          + blur.astype(np.float32) * w3, 0, 255).astype(np.uint8)
        out[seam_mask, :3] = new_rgb[seam_mask]

    # alpha 仅在接缝核心做极小柔化，避免硬锯齿；不碰文字和接缝外像素。
    alpha_mask = seam_mask & (sw > 0.08)
    if alpha_mask.any():
        aw = (sw * 0.22)[alpha_mask]
        ablur = cv2.GaussianBlur(out[..., 3], (3, 3), 0.6)
        alpha_sel = out[alpha_mask, 3].astype(np.float32)
        new_alpha = np.clip(alpha_sel * (1 - aw) + ablur[alpha_mask].astype(np.float32) * aw,
                            0, 255).astype(np.uint8)
        out[alpha_mask, 3] = new_alpha
    return src, out, patch


def crop_dark(im, box, z=8):
    c = Image.fromarray(im).crop(box)
    bg = Image.new('RGBA', c.size, (24, 30, 44, 255))
    bg.alpha_composite(c)
    c = bg.convert('RGB').resize((c.width * z, c.height * z), Image.NEAREST)
    return c

if __name__ == '__main__':
    name = sys.argv[1] if len(sys.argv) > 1 else '3168340070'
    modes = ['d_combo', 'e_polish', 'f_soft']
    box = (12, 68, 123, 96) if name != '1666869563' else (16, 78, 132, 110)
    z = 8 if name != '1666869563' else 7
    src = None
    tiles = []
    for mode in modes:
        src, out, patch = retouch(name, mode)
        Image.fromarray(out, 'RGBA').save(f'{OUT}/{name}_{mode}.png')
        Image.fromarray(out, 'RGBA').save(f'{OUT}/{name}_{mode}.webp', lossless=True, quality=100, method=6)
        tiles.append((mode, crop_dark(out, box, z)))
    base = crop_dark(src, box, z)
    pad = 18
    labelh = 34
    W = max(t.width for _, t in tiles)
    H = base.height
    sheet = Image.new('RGB', (W * 2 + pad * 3, (H + labelh) * 3 + pad * 4), (18, 22, 32))
    d = ImageDraw.Draw(sheet)
    font = ImageFont.truetype('/usr/share/fonts/opentype/noto-cjk-otf/NotoSansCJKsc-Bold.otf', 22)
    positions = [('v10 原稿', base)] + tiles
    for i, (lab, tile) in enumerate(positions):
        row, col = divmod(i, 2)
        x = pad + col * (W + pad)
        y = pad + row * (H + labelh + pad)
        d.text((x, y), lab, font=font, fill=(255, 209, 122))
        sheet.paste(tile, (x, y + labelh))
    path = f'{PERSIST}/cand15_{name}.png'
    sheet.save(path)
    print(path)
