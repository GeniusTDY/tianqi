#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.11.985 将 17/26/27/28 四个特性统一为原版风格自绘发动动画。

沿用 v3.11.983 的原版复刻方案：前 21 帧复用旧特性原版入场帧元数据，
后 28 帧使用原版「特性发动」标题位图 + 原版字体 46px 短语 + 三段式青蓝镜头光斑。
"""
import json
import os
import sys
from pathlib import Path

ROOT = Path('/workspace/work')
V891 = ROOT / 'v891'
SLIM = ROOT / 'slim' / 'assets' / 'www'
sys.path.insert(0, str(V891))
import patch983_trait_animations_v4 as v4

SPECS = [
    ('四吸丸子', '吸取属性', 3921000101),
    ('众神之印', '不死回复', 3921000111),
    ('炎阳之印', '伤害翻倍', 3921000110),
    ('究极之印', '变身回合+3', 3921000112),
]


def apply_data():
    src = V891 / 'data_984.json'
    dst = V891 / 'data_985.json'
    P = json.load(open(src, encoding='utf-8'))['project']
    P975 = json.load(open(V891 / 'data_975.json', encoding='utf-8'))['project']
    intro_frames = {a[0]: a for a in P975[3][1538][7]}['灵锋之噬'][7][:21]
    assert len(intro_frames) == 21
    anims = P[3][1538][7]
    by_name = {a[0]: a for a in anims}
    for trait, phrase, num in SPECS:
        frames = v4.build_custom_frames(phrase, intro_frames)
        atlas, meta, path = v4.pack_atlas(frames[21:], num)
        anim = by_name[trait]
        anim[7] = intro_frames + meta
        anim[1] = 25
        anim[2] = False
        anim[3] = 1
        anim[4] = 0
        anim[5] = False
        print(trait, phrase, 'frames', len(anim[7]), 'atlas', atlas.size,
              'file', os.path.getsize(path))
    raw = json.dumps({'project': P}, ensure_ascii=False, separators=(',', ':'))
    dst.write_text(raw, encoding='utf-8')
    (SLIM / 'data.json').write_bytes(dst.read_bytes())
    print('written', dst, len(raw))


if __name__ == '__main__':
    if len(sys.argv) > 1 and sys.argv[1] == 'preview':
        P975 = json.load(open(V891 / 'data_975.json', encoding='utf-8'))['project']
        intro = {a[0]: a for a in P975[3][1538][7]}['灵锋之噬'][7][:21]
        sel = [21, 23, 25, 27, 30, 34, 38, 40, 42, 44, 46, 47]
        from PIL import Image
        rows = []
        for trait, phrase, _ in SPECS:
            frames = v4.build_custom_frames(phrase, intro)
            row = []
            for i in sel:
                bg = Image.new('RGBA', (v4.W, v4.H), (24, 28, 50, 255))
                bg.alpha_composite(frames[i])
                bg.thumbnail((200, 183))
                row.append(bg)
            rows.append((trait, row))
        tw, th = rows[0][1][0].size
        sheet = Image.new('RGBA', (len(sel) * tw, len(rows) * th), (10, 12, 20, 255))
        for r, (_, row) in enumerate(rows):
            for c, im in enumerate(row):
                sheet.alpha_composite(im, (c * tw, r * th))
        os.makedirs('/tmp/vid', exist_ok=True)
        out = '/tmp/vid/anim_v5_selfdrawn_preview.png'
        sheet.convert('RGB').save(out)
        print('preview saved', out)
    else:
        apply_data()
