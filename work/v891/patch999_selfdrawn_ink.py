#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.11.999 阿波罗之印（3921000108，索引24）紫色字体清晰度增强；其余 6 个原版印保持 v3.11.998。

“紫色字体看不太清”的结构化解决（不更换字色，保持紫色色相）：
1. 色相保持：仅对紫色色相（H 约 118~170）做明度雕刻——gamma 提亮中暗部、左上受光渐变，
   高光封顶避免荧光；饱和度略收 6%，避免提亮后偏粉刺眼；
2. 轮廓分层：淡紫白细轮廓 + 柔和淡紫背晕，让紫色笔画从暗色墨环/橙红墨渍中分离；
3. 深紫描边 + 右下投影保留重量感；alpha ×1.24 沿用 v998；
4. 墨环/墨渍/火焰纹章/电弧等背景仍逐像素保留原版，不做加重；
5. 其余 6 个印（103-107/109）与 101/102/110/111/112 逐字节与元数据保持 v3.11.998 不变。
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
DST_DATA = V891 / 'data_999.json'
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


def purple_heavy_frame(im):
    """阿波罗之印紫色字体清晰度增强：保持紫色色相，做明度雕刻 + 亮轮廓/背晕 + 分层描边。"""
    arr = np.asarray(im).astype(np.float32)
    rgb = arr[:, :, :3]
    a = arr[:, :, 3]
    mask = glyph_mask(np.asarray(im))
    if not mask.any():
        return im.copy()
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))
    md = cv2.dilate(mask, k)
    m = np.clip(cv2.GaussianBlur(md.astype(np.float32) / 255.0, (0, 0), 0.7), 0.0, 1.0)

    hsv = cv2.cvtColor(np.uint8(rgb), cv2.COLOR_RGB2HSV).astype(np.float32)
    hh, ss, vv = hsv[:, :, 0], hsv[:, :, 1], hsv[:, :, 2]
    # 紫色色相权重：只对紫色区域做明度雕刻，其余颜色保持原色相
    hp = np.clip((hh - 112.0) / 10.0, 0.0, 1.0) * np.clip((178.0 - hh) / 10.0, 0.0, 1.0)
    # 与 v998 相同的整体加重
    s2 = np.clip(ss * 1.13, 0, 255)
    v2 = np.clip((vv - 128) * 1.06 + 132, 0, 255)
    # 紫色区明度雕刻：gamma 提亮中暗部（保持明暗层次），并加左上受光渐变
    vp = np.clip(np.power(np.clip(vv, 0, 255) / 255.0, 0.68) * 1.06 * 255.0, 0, 252)
    yy, xx = np.mgrid[0:H, 0:W]
    light = np.clip(1.0 - (yy - 110) / 150.0, 0, 1) * 0.10 + np.clip(1.0 - (xx - 60) / 260.0, 0, 1) * 0.05
    vp = np.clip(vp * (1.0 + light) + light * 10.0, 0, 253)
    sp = np.clip(ss * 0.94, 0, 255)
    s2 = s2 * (1 - hp) + sp * hp
    v2 = v2 * (1 - hp) + vp * hp
    rgb2 = cv2.cvtColor(np.uint8(np.clip(np.dstack([hh, s2, v2]), 0, 255)), cv2.COLOR_HSV2RGB).astype(np.float32)

    # 背景（去掉原字形）保留原版墨环/墨渍
    base_a = a * (1.0 - m)
    base = Image.fromarray(np.dstack([np.uint8(rgb), np.uint8(np.clip(base_a, 0, 255))]), 'RGBA')
    ga = np.clip(a * m * 1.24, 0, 255)
    glyph = Image.fromarray(np.dstack([np.uint8(rgb2), np.uint8(ga)]), 'RGBA')

    pad = 12
    size = (W + pad * 2, H + pad * 2)
    extra = Image.new('RGBA', size, (0, 0, 0, 0))
    sil = Image.new('L', size, 0)
    sil.paste(Image.fromarray(np.uint8(ga), 'L'), (pad, pad))
    # 1) 淡紫白柔光背晕：提升紫字与暗背景的分离度
    glow = sil.filter(ImageFilter.GaussianBlur(4.2))
    gl = Image.new('RGBA', size, (222, 178, 255, 0))
    gl.putalpha(glow.point(lambda v: int(v * 0.30)))
    extra.alpha_composite(gl, (0, 0))
    # 2) 淡紫白细轮廓：勾勒字形边缘
    rimd = sil.filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.GaussianBlur(0.55))
    rl = Image.new('RGBA', size, (244, 214, 255, 0))
    rl.putalpha(rimd.point(lambda v: int(v * 0.42)))
    extra.alpha_composite(rl, (0, 0))
    # 3) 深紫描边 + 右下投影：保留重量感
    ol = sil.filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(0.45))
    ol_l = Image.new('RGBA', size, (38, 10, 54, 0))
    ol_l.putalpha(ol.point(lambda v: int(v * 0.55)))
    extra.alpha_composite(ol_l, (0, 0))
    sh = sil.filter(ImageFilter.GaussianBlur(1.2))
    sh_l = Image.new('RGBA', size, (20, 6, 30, 0))
    sh_l.putalpha(sh.point(lambda v: int(v * 0.40)))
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
