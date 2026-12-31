#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.11.984 用奥拉怀旧 APK 的原版帧替换 8 个特性发动动画。

来源：奥拉怀旧 APK（3.47.6）`assets/common/client.js` 的 motionSeq22 与
`assets/common/m/r23*.png` 原版帧（1175×976 / 830×760 等 RGBA）。
- 原版帧按宽度缩放到 415 宽，等比居中放入 415×380 画布（与原版旧特性一致）；
- 原版专属特性动画为 38 帧、乾坤令为 50 帧，节奏约 45fps；
- 四吸丸子、炎阳之印在 APK 中没有原版动画，保留 v3.11.983 的自绘样式。
"""
import json
import os
from pathlib import Path

from PIL import Image

ROOT = Path('/workspace/work')
V891 = ROOT / 'v891'
SLIM = ROOT / 'slim' / 'assets' / 'www'
IMG_DIR = SLIM / 'assets' / 'images'
SRC_DIR = Path('/tmp/hl_trait_frames')
SEQ_FILE = V891 / 'apk_trait_sequences.json'

W, H = 415, 380
CX, CY = W / 2, H / 2
SPEED = 45

SPECS = [
    ('乾坤令', 3921000102),
    ('奇灵之印', 3921000103),
    ('炎王之印', 3921000104),
    ('帝龙之印', 3921000105),
    ('狼王之印', 3921000106),
    ('修罗之印', 3921000107),
    ('阿波罗之印', 3921000108),
    ('宫主之印', 3921000109),
]


def load_frames(files):
    frames = []
    for fn in files:
        im = Image.open(SRC_DIR / fn).convert('RGBA')
        sw, sh = im.size
        nh = round(sh * W / sw)
        im = im.resize((W, nh), Image.LANCZOS)
        canvas = Image.new('RGBA', (W, H), (0, 0, 0, 0))
        canvas.alpha_composite(im, (0, (H - nh) // 2))
        frames.append((fn, canvas))
    return frames


def pack_atlas(frames, image_num):
    items = []
    for idx, (fn, im) in enumerate(frames):
        alpha = im.split()[3].point(lambda v: 0 if v < 6 else v)
        bbox = alpha.getbbox()
        if idx == 0:
            # 首帧保留完整 415×380 画布，确保动画对象按原舞台尺寸初始化
            bbox = (0, 0, W, H)
        elif not bbox:
            bbox = (int(CX) - 1, int(CY) - 1, int(CX) + 1, int(CY) + 1)
        x0, y0, x1, y1 = bbox
        if idx != 0:
            x0 = max(0, x0 - 1)
            y0 = max(0, y0 - 1)
            x1 = min(W, x1 + 1)
            y1 = min(H, y1 + 1)
        crop = im.crop((x0, y0, x1, y1))
        items.append((crop, x0, y0, x1 - x0, y1 - y0))

    maxw = 1024
    pad = 1
    order = sorted(range(len(items)), key=lambda i: -items[i][4])
    placements = [None] * len(items)
    x, y, rowh = pad, pad, 0
    for i in order:
        crop, x0, y0, w, h = items[i]
        if x + w + pad > maxw:
            x = pad
            y += rowh + pad
            rowh = 0
        placements[i] = (x, y)
        x += w + pad
        rowh = max(rowh, h)
    atlas_h = y + rowh + pad
    atlas = Image.new('RGBA', (maxw, atlas_h), (0, 0, 0, 0))
    for (crop, x0, y0, w, h), (px, py) in zip(items, placements):
        atlas.paste(crop, (px, py))
    out_path = IMG_DIR / f'{image_num}.webp'
    atlas.save(out_path, 'WEBP', quality=92, method=4)
    filesize = os.path.getsize(out_path)

    meta = []
    for (crop, x0, y0, w, h), (px, py) in zip(items, placements):
        hx = (CX - x0) / w
        hy = (CY - y0) / h
        pxw = W / (2 * w)
        pyh = H / (2 * h)
        poly = [-pxw, -pyh, pxw, -pyh, pxw, pyh, -pxw, pyh]
        meta.append([f'assets/images/{image_num}.webp', filesize, px, py, w, h, 1, hx, hy, [], poly, 0, 0,
                     [-pxw, -pyh, W, w, h]])
    return atlas, meta, out_path


def apply_data():
    src = V891 / 'data_983.json'
    dst = V891 / 'data_984.json'
    P = json.load(open(src, encoding='utf-8'))['project']
    seqs = json.load(open(SEQ_FILE, encoding='utf-8'))
    anims = P[3][1538][7]
    by_name = {a[0]: a for a in anims}
    for trait, num in SPECS:
        files = seqs[trait]
        frames = load_frames(files)
        atlas, meta, path = pack_atlas(frames, num)
        anim = by_name[trait]
        anim[7] = meta
        anim[1] = SPEED
        anim[2] = False
        anim[3] = 1
        anim[4] = 0
        anim[5] = False
        print(trait, 'frames', len(meta), 'atlas', atlas.size, 'file', os.path.getsize(path))
    raw = json.dumps({'project': P}, ensure_ascii=False, separators=(',', ':'))
    dst.write_text(raw, encoding='utf-8')
    (SLIM / 'data.json').write_bytes(dst.read_bytes())
    print('written', dst, len(raw))


if __name__ == '__main__':
    import sys
    if len(sys.argv) > 1 and sys.argv[1] == 'preview':
        seqs = json.load(open(SEQ_FILE, encoding='utf-8'))
        sel = [0, 1, 5, 10, 15, 20, 25, 30, 31, 32, 33, 34, 35, 36, 37]
        traits = sys.argv[2:] or [s[0] for s in SPECS]
        thumbs = []
        for trait in traits:
            frames = load_frames(seqs[trait])
            row = []
            for i in sel:
                if i >= len(frames):
                    continue
                bg = Image.new('RGBA', (W, H), (24, 28, 50, 255))
                bg.alpha_composite(frames[i][1])
                bg.thumbnail((200, 183))
                row.append(bg)
            thumbs.append((trait, row))
        tw, th = thumbs[0][1][0].size
        cols = len(thumbs[0][1])
        sheet = Image.new('RGBA', (cols * tw, len(thumbs) * th), (10, 12, 20, 255))
        for r, (trait, row) in enumerate(thumbs):
            for c, im in enumerate(row):
                sheet.alpha_composite(im, (c * tw, r * th))
        os.makedirs('/tmp/vid', exist_ok=True)
        out = '/tmp/vid/anim_v4_preview.png'
        sheet.convert('RGB').save(out)
        print('preview saved', out, traits)
    else:
        apply_data()
