#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.11.997 七个原版印动画（103-109）统一加重；102 乾坤令与已加重的 101/110/111/112 保持不变。

对 19-25（奇灵/炎王/帝龙/狼王/修罗/阿波罗/宫主之印）的 38 帧原版画面逐帧加重：
1. 颜色饱和度 ×1.13、明暗对比微增，保持原版配色与画面构图；
2. alpha ×1.24（保留淡入淡出节奏，末帧31-37清空）；
3. 叠加统一深色外轮廓（MaxFilter5 + 轻模糊）与右下投影。
原版 103-109 图集备份在 work/v891/orig_seal/；不改 102，不改 101/110/111/112。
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
SRC_DATA = V891 / 'data_996.json'
DST_DATA = V891 / 'data_997.json'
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


def heavy_frame(im):
    """原版帧整体加重：提饱和/对比 + 增厚 alpha + 深色外轮廓与右下投影。"""
    arr = np.asarray(im).astype(np.float32)
    rgb = arr[:, :, :3]
    a = arr[:, :, 3]
    hsv = cv2.cvtColor(np.uint8(rgb), cv2.COLOR_RGB2HSV).astype(np.float32)
    hsv[:, :, 1] = np.clip(hsv[:, :, 1] * 1.13, 0, 255)
    hsv[:, :, 2] = np.clip((hsv[:, :, 2] - 128) * 1.06 + 132, 0, 255)
    rgb2 = cv2.cvtColor(np.uint8(hsv), cv2.COLOR_HSV2RGB).astype(np.float32)
    a2 = np.clip(a * 1.24, 0, 255)
    base = Image.fromarray(np.dstack([np.uint8(rgb2), np.uint8(a2)]), 'RGBA')
    pad = 8
    out = Image.new('RGBA', (W + pad * 2, H + pad * 2), (0, 0, 0, 0))
    am = Image.fromarray(np.uint8(a2), 'L')
    sil = Image.new('L', out.size, 0)
    sil.paste(am, (pad, pad))
    ol = sil.filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(0.45))
    ol_l = Image.new('RGBA', out.size, (20, 6, 18, 0))
    ol_l.putalpha(ol.point(lambda v: int(v * 0.68)))
    out.alpha_composite(ol_l, (0, 0))
    sh = sil.filter(ImageFilter.GaussianBlur(1.2))
    sh_l = Image.new('RGBA', out.size, (16, 4, 14, 0))
    sh_l.putalpha(sh.point(lambda v: int(v * 0.48)))
    out.alpha_composite(sh_l, (1, 2))
    out.alpha_composite(base, (pad, pad))
    return out.crop((pad, pad, pad + W, pad + H))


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
    anims = P[3][1538][7]
    for idx, name, num in TARGETS:
        anim = anims[idx]
        assert anim[0] == name, (idx, anim[0], name)
        # 优先从备份的原始 103-109 读取，保证可重复生成
        src_dir = ORIG_DIR if all((ORIG_DIR / f'39210001{n:02d}.webp').exists() for n in range(3, 10)) else IMG_DIR
        # 备份读取需要原始 meta（data_996 中的 103-109 元数据即原始图集元数据）
        orig_frames = [recon_frame(anim, fi, src_dir) for fi in range(38)]
        frames = []
        for fi, im in enumerate(orig_frames):
            # 31-37 帧原版为空/极微残影，保持清空
            if fi >= 31:
                frames.append(Image.new('RGBA', (W, H), (0, 0, 0, 0)))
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
