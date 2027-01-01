#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.11.1001 阿波罗之印（3921000108，索引24）采用“字带留黑净化 + 清除橙红杂色 + 紫色双调”。

按用户选定方向（保留字形纹理与紫色色相）：
1. 字带留黑/净化背景：在字迹所在字带（x50-370、y112-284，软羽化）把有彩度的橙红/粉色墨渍与粒子
   清除压暗为暗墨色，黑墨环保留；让紫色字迹落在干净深色底上，无发光/亮晕；
2. 清理字内橙红杂色：紧邻紫色字形的暖色边/杂色转成深紫（保留原alpha与明暗结构）；
3. 紫色双调：原紫色纹理与色相保留（向 146 轻微归一），按原亮度做左上受光/右下压深轻度分层，
   核心略提亮，加 0.55 轻锐化，深紫细硬轮廓 + 右下投影；不再使用 v999 的亮晕/亮轮廓；
4. 其余 6 个原版印（103-107/109）与 101/102/110/111/112 逐字节与元数据保持 v3.11.998 不变。
"""
import json
import os
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageFilter

W, H = 415, 380
ROOT = Path('/workspace/work')
V891 = ROOT / 'v891'
SLIM = ROOT / 'slim' / 'assets' / 'www'
IMG_DIR = SLIM / 'assets' / 'images'
SRC_DATA = V891 / 'data_998.json'
ORIG_DATA = V891 / 'data_996.json'
DST_DATA = V891 / 'data_1003.json'
ORIG_DIR = V891 / 'orig_seal'

# 只处理七个原版印（索引 19-25），102 乾坤令（索引18）与自绘四项不动
TARGETS = [
    (19, '奇灵之印', 3921000103),
    (20, '炎王之印', 3921000104),
    (21, '帝龙之印', 3921000105),
    (22, '狼王之印', 3921000106),
    (23, '修罗之印', 3921000107),
    (24, '阿波罗之印', 3921000108),
    (25, '宫主之印', 3921000109),
]


def recon_frame(anim, fi, atlas_dir):
    m = anim[7][fi]
    atlas = Image.open(atlas_dir / m[0].split('/')[-1]).convert('RGBA')
    cv = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    cv.alpha_composite(atlas.crop((m[2], m[3], m[2] + m[4], m[3] + m[5])),
                       (round(W / 2 - m[7] * m[4]), round(H / 2 - m[8] * m[5])))
    return cv


def glyph_mask(arr):
    """提取毛笔字掩码：高饱和/较亮且落在中央字带的大连通域，排除暗色墨环。"""
    rgb = arr[:, :, :3]
    a = arr[:, :, 3]
    hsv = cv2.cvtColor(rgb, cv2.COLOR_RGB2HSV)
    s = hsv[:, :, 1].astype(np.int16)
    v = hsv[:, :, 2].astype(np.int16)
    msk = ((s > 60) & (v > 85) & (a > 25)).astype(np.uint8) * 255
    yy, xx = np.mgrid[0:H, 0:W]
    msk[(yy < 110) | (yy > 285) | (xx < 52) | (xx > 368)] = 0
    msk = cv2.morphologyEx(msk, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
    n, lab, stats, _ = cv2.connectedComponentsWithStats(msk, 8)
    out = np.zeros_like(msk)
    for i in range(1, n):
        if stats[i, cv2.CC_STAT_AREA] >= 45:
            out[lab == i] = 255
    return out


def heavy_frame(im):
    """只加重毛笔字区域；墨环/墨渍/火焰等背景逐像素保留原版。"""
    arr = np.asarray(im).astype(np.float32)
    a = arr[:, :, 3]
    mask = glyph_mask(np.asarray(im))
    if not mask.any():
        return im.copy()
    # 掩码外扩 1px 并羽化，只影响字形边缘
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))
    md = cv2.dilate(mask, k)
    m = cv2.GaussianBlur(md.astype(np.float32) / 255.0, (0, 0), 0.7)
    m = np.clip(m, 0.0, 1.0)

    # 字形提饱和/对比
    rgb = arr[:, :, :3]
    hsv = cv2.cvtColor(np.uint8(rgb), cv2.COLOR_RGB2HSV).astype(np.float32)
    hsv[:, :, 1] = np.clip(hsv[:, :, 1] * 1.13, 0, 255)
    hsv[:, :, 2] = np.clip((hsv[:, :, 2] - 128) * 1.06 + 132, 0, 255)
    rgb2 = cv2.cvtColor(np.uint8(hsv), cv2.COLOR_HSV2RGB).astype(np.float32)

    # 去掉原字形，保留背景；后续在背景上叠描边/投影/加重字形
    base_a = a * (1.0 - m)
    base = Image.fromarray(np.dstack([np.uint8(rgb), np.uint8(np.clip(base_a, 0, 255))]), 'RGBA')
    ga = np.clip(a * m * 1.24, 0, 255)
    glyph = Image.fromarray(np.dstack([np.uint8(rgb2), np.uint8(ga)]), 'RGBA')

    pad = 8
    extra = Image.new('RGBA', (W + pad * 2, H + pad * 2), (0, 0, 0, 0))
    sil = Image.new('L', extra.size, 0)
    sil.paste(Image.fromarray(np.uint8(ga), 'L'), (pad, pad))
    # 描边与投影只由字形轮廓生成，不触及墨环
    ol = sil.filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(0.45))
    ol_l = Image.new('RGBA', extra.size, (20, 6, 18, 0))
    ol_l.putalpha(ol.point(lambda v: int(v * 0.68)))
    extra.alpha_composite(ol_l, (0, 0))
    sh = sil.filter(ImageFilter.GaussianBlur(1.2))
    sh_l = Image.new('RGBA', extra.size, (16, 4, 14, 0))
    sh_l.putalpha(sh.point(lambda v: int(v * 0.48)))
    extra.alpha_composite(sh_l, (1, 2))
    extra.alpha_composite(glyph, (pad, pad))
    extra = extra.crop((pad, pad, pad + W, pad + H))

    out = base
    out.alpha_composite(extra)
    return out


def purple_mask(arr):
    """阿波罗之印紫色字形掩码：只保留紫色笔画连通域，不含橙红墨渍。"""
    rgb = arr[:, :, :3]
    a = arr[:, :, 3]
    hsv = cv2.cvtColor(rgb, cv2.COLOR_RGB2HSV)
    h, s, v = hsv[:, :, 0].astype(np.int16), hsv[:, :, 1].astype(np.int16), hsv[:, :, 2].astype(np.int16)
    m = ((h >= 123) & (h <= 172) & (s > 55) & (v > 70) & (a > 55)).astype(np.uint8) * 255
    yy, xx = np.mgrid[0:H, 0:W]
    m[(yy < 108) | (yy > 288) | (xx < 50) | (xx > 370)] = 0
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
    n, lab, st, _ = cv2.connectedComponentsWithStats(m, 8)
    out = np.zeros_like(m)
    for i in range(1, n):
        if st[i, cv2.CC_STAT_AREA] >= 70:
            out[lab == i] = 255
    return out


def purple_heavy_frame(im):
    """阿波罗之印 v1002 温和版：保留墨渍/橙红边/纹理，只做局部轻度净化+轻量紫色双调。"""
    arr = np.asarray(im).astype(np.float32)
    rgb = arr[:, :, :3]
    a = arr[:, :, 3]
    pm = purple_mask(np.asarray(im))
    if not pm.any():
        return im.copy()
    hsv = cv2.cvtColor(np.uint8(rgb), cv2.COLOR_RGB2HSV)
    hh, ss, vv = hsv[:, :, 0].astype(np.float32), hsv[:, :, 1].astype(np.float32), hsv[:, :, 2].astype(np.float32)
    md = cv2.dilate(pm, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))
    m = np.clip(cv2.GaussianBlur(md.astype(np.float32) / 255.0, (0, 0), 0.65), 0, 1)
    yy, xx = np.mgrid[0:H, 0:W]

    # 1) 仅在字形外扩附近对彩色墨渍做轻度降扰（38% 融合、alpha 减 32%），不清空字带、不动火焰纹章
    halo = np.clip(cv2.GaussianBlur(cv2.dilate(pm, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (11, 11))).astype(np.float32) / 255.0, (0, 0), 3.0), 0, 1) * (1.0 - m)
    colored = np.clip((ss - 22) / 45.0, 0, 1) * np.clip((vv - 42) / 55.0, 0, 1)
    w = halo * colored * 0.38
    dark = np.array([18, 6, 20], np.float32)
    bg = rgb * (1 - w[:, :, None]) + dark * w[:, :, None]
    bg_a = a * (1.0 - m) * (1.0 - 0.32 * halo * colored)

    # 2) 字内暖色边仅 25% 融合，保留原版橙红边与纹理
    warm_near = cv2.dilate(pm, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7))) > 0
    warm = warm_near & ((hh < 75) | (hh > 165)) & (ss > 30) & (vv > 50) & (a > 50)
    h2 = hh.copy(); s2 = ss.copy(); v2 = vv.copy()
    wh = warm.astype(np.float32) * 0.25
    h2 = hh * (1 - wh) + 146.0 * wh
    s2 = ss * (1 - wh) + np.clip(ss * 0.95, 140, 205) * wh
    v2 = vv * (1 - wh) + np.clip(vv * 0.80, 80, 150) * wh

    # 3) 紫色轻度双调：保纹理，轻微提亮 + 左上受光/右下压深
    purple = pm > 0
    light = np.clip(1.0 - (yy - 115) / 150.0, 0, 1) * 0.5 + np.clip(1.0 - (xx - 70) / 280.0, 0, 1) * 0.5
    vp = np.clip(vv * (1.0 + (light - 0.5) * 0.18) + 15, 0, 244)
    v2 = np.where(purple, vp, v2)
    s2 = np.where(purple, np.clip(ss * 1.04, 0, 255), s2)
    h2 = np.where(purple, 146.0 + (hh - 146.0) * 0.85, h2)
    rgb2 = cv2.cvtColor(np.uint8(np.clip(np.dstack([h2, s2, v2]), 0, 255)), cv2.COLOR_HSV2RGB).astype(np.float32)
    bl = cv2.GaussianBlur(rgb2, (0, 0), 0.85)
    rgb2 = np.clip(rgb2 + (rgb2 - bl) * 0.68 * m[:, :, None], 0, 255)
    ga = np.clip(a * m * 1.26, 0, 255)

    base = Image.fromarray(np.dstack([np.uint8(np.clip(bg, 0, 255)), np.uint8(np.clip(bg_a, 0, 255))]), 'RGBA')
    glyph = Image.fromarray(np.dstack([np.uint8(rgb2), np.uint8(ga)]), 'RGBA')
    pad = 8
    extra = Image.new('RGBA', (W + pad * 2, H + pad * 2), (0, 0, 0, 0))
    sil = Image.new('L', extra.size, 0)
    sil.paste(Image.fromarray(np.uint8(ga), 'L'), (pad, pad))
    ol = sil.filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.GaussianBlur(0.35))
    ol_l = Image.new('RGBA', extra.size, (26, 7, 36, 0))
    ol_l.putalpha(ol.point(lambda v: int(v * 0.56)))
    extra.alpha_composite(ol_l, (0, 0))
    sh = sil.filter(ImageFilter.GaussianBlur(1.1))
    sh_l = Image.new('RGBA', extra.size, (12, 4, 20, 0))
    sh_l.putalpha(sh.point(lambda v: int(v * 0.42)))
    extra.alpha_composite(sh_l, (1, 2))
    extra.alpha_composite(glyph, (pad, pad))
    out = base
    out.alpha_composite(extra.crop((pad, pad, pad + W, pad + H)))
    return out


def pack_atlas(frames, image_num):
    items = []
    for idx, im in enumerate(frames):
        if idx == 30:
            alpha = im.split()[3]
        else:
            alpha = im.split()[3].point(lambda v: 0 if v < 6 else v)
        bbox = (0, 0, W, H) if idx == 0 else alpha.getbbox()
        if idx != 0 and not bbox:
            bbox = (W // 2 - 1, H // 2 - 1, W // 2 + 1, H // 2 + 1)
        x0, y0, x1, y1 = bbox
        if idx != 0:
            x0 = max(0, x0 - 1)
            y0 = max(0, y0 - 1)
            x1 = min(W, x1 + 1)
            y1 = min(H, y1 + 1)
        crop = im.crop((x0, y0, x1, y1))
        items.append((crop, x0, y0, x1 - x0, y1 - y0))
    max_w, pad = 1024, 1
    order = sorted(range(len(items)), key=lambda i: -items[i][4])
    placements = [None] * len(items)
    x, y, row_h = pad, pad, 0
    for i in order:
        crop, x0, y0, w, h = items[i]
        if x + w + pad > max_w:
            x, y, row_h = pad, y + row_h + pad, 0
        placements[i] = (x, y)
        x += w + pad
        row_h = max(row_h, h)
    atlas_h = y + row_h + pad
    atlas = Image.new('RGBA', (max_w, atlas_h), (0, 0, 0, 0))
    for (crop, x0, y0, w, h), (px, py) in zip(items, placements):
        atlas.paste(crop, (px, py))
    out_path = IMG_DIR / f'{image_num}.webp'
    if image_num == 3921000108:
        atlas.save(out_path, 'WEBP', lossless=True, quality=100, method=4)
    else:
        atlas.save(out_path, 'WEBP', quality=94, method=6)
    filesize = os.path.getsize(out_path)
    meta = []
    for (crop, x0, y0, w, h), (px, py) in zip(items, placements):
        hx = (W / 2 - x0) / w
        hy = (H / 2 - y0) / h
        pxw, pyh = W / (2 * w), H / (2 * h)
        poly = [-pxw, -pyh, pxw, -pyh, pxw, pyh, -pxw, pyh]
        meta.append([f'assets/images/{image_num}.webp', filesize, px, py, w, h, 1,
                     hx, hy, [], poly, 0, 0, [-pxw, -pyh, W, w, h]])
    return atlas, meta, out_path


def apply_data():
    P = json.load(open(SRC_DATA, encoding='utf-8'))['project']
    P_orig = json.load(open(ORIG_DATA, encoding='utf-8'))['project']
    anims = P[3][1538][7]
    orig_anims = P_orig[3][1538][7]
    for idx, name, num in TARGETS:
        anim = anims[idx]
        oanim = orig_anims[idx]
        assert anim[0] == name and oanim[0] == name, (idx, anim[0], name)
        # 原版图集 103-109 使用 data_996 的原始帧元数据解码（data_997 已改为加重图集元数据）
        src_dir = ORIG_DIR if all((ORIG_DIR / f'39210001{n:02d}.webp').exists() for n in range(3, 10)) else IMG_DIR
        orig_frames = [recon_frame(oanim, fi, src_dir) for fi in range(38)]
        frames = []
        for fi, im in enumerate(orig_frames):
            # 31-37 帧原版为空/极微残影，保持清空
            if fi >= 31:
                frames.append(Image.new('RGBA', (W, H), (0, 0, 0, 0)))
            elif idx == 24:
                frames.append(purple_heavy_frame(im))
            else:
                frames.append(heavy_frame(im))
        atlas, meta, path = pack_atlas(frames, num)
        anim[7] = meta
        print(name, 'frames', len(meta), 'atlas', atlas.size, 'file', os.path.getsize(path))
    raw = json.dumps({'project': P}, ensure_ascii=False, separators=(',', ':'))
    DST_DATA.write_text(raw, encoding='utf-8')
    (SLIM / 'data.json').write_text(raw, encoding='utf-8')
    print('written', DST_DATA, len(raw))


if __name__ == '__main__':
    apply_data()
