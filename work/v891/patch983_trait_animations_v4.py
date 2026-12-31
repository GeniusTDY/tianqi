#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.11.982 以旧特性动画真实帧为基准，重制 10 个新增特性的发动动画。

参考来源：v3.11.864 release 的 texing-images-v3.11.864.zip（旧特性动画原始图集、
对照表/contact_sheet.png）。旧特性发动动画的标准结构（49 帧/25fps）：
- 帧 0-20：通用的星芒/紫色能量爆发入场，并在 16-20 帧淡入“特性发动”标题（所有特性共用，
  直接复用 data_975 中 灵锋之噬 的原帧元数据，贴图是基础包本就有的旧特性图集）；
- 帧 21-26：短语在青色横向镜头光斑中登场（21-22 大椭圆光晕、23-26 拉长成细横光刃），
  标题与短语缓慢上浮；
- 帧 27-36：标题+短语保持，缓慢上移；
- 帧 37-41：标题加速上飞并淡出，短语继续上移；
- 帧 42-46：短语加速上飞并淡出；47-48 空帧。
“特性发动”标题直接使用从原版帧提取的位图（work/v891/trait_title_orig.png），
短语按原版字体 c958cdf4、40px、近白→浅紫渐变填充 + 亮紫描边 + 深紫投影/柔光绘制，
位置、字号、上浮轨迹均对齐原版帧测量值。每个特性仅需一张小图集（约 28 帧紧致裁剪）。
"""
import json
import math
import os
import random
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path('/workspace/work')
V891 = ROOT / 'v891'
SLIM = ROOT / 'slim' / 'assets' / 'www'
IMG_DIR = SLIM / 'assets' / 'images'
FONT = str(SLIM / 'assets' / 'fonts' / 'c958cdf4.ttf')
TITLE_IMG = V891 / 'trait_title_orig.png'

W, H = 415, 380
CX, CY = 194.0, 190.0   # 原版文字构图中心（略偏左）
S = 2
FRAME_COUNT = 49
FIRST_CUSTOM = 21

SPECS = [
    ('四吸丸子', '吸取属性', 3921000101),
    ('乾坤令', '全属性+1级', 3921000102),
    ('奇灵之印', '保护属性', 3921000103),
    ('炎王之印', '技能威力提升', 3921000104),
    ('帝龙之印', '免疫异常', 3921000105),
    ('狼王之印', '固定伤害+300', 3921000106),
    ('修罗之印', '回复体力', 3921000107),
    ('阿波罗之印', '固定伤害+75', 3921000108),
    ('宫主之印', '属性锁定', 3921000109),
    ('炎阳之印', '伤害翻倍', 3921000110),
]

# 标题中心 y（按原版帧 alpha>10 行带测量；对应 415x380 画布）
TITLE_CX = 194.0
PHRASE_CX = 193.0
TITLE_Y = {
    21: 177, 22: 174, 23: 172, 24: 167.5, 25: 166, 26: 162, 27: 160,
    28: 157, 29: 153, 30: 151, 31: 149, 32: 147.5, 33: 144.5, 34: 142.5,
    35: 141, 36: 139, 37: 125, 38: 109.5, 39: 91, 40: 70.5, 41: 52,
}
# 标题逐帧 alpha（原版帧 20-30 淡入、39-41 淡出）
TITLE_ALPHA_IN = {21: 204, 22: 209, 23: 217, 24: 222, 25: 227, 26: 232,
                  27: 237, 28: 245, 29: 250}
TITLE_ALPHA_OUT = {39: 194, 40: 130, 41: 68}

# 短语中心 y（按原版帧 alpha>10 行带测量）
PHRASE_Y = {
    21: 300, 22: 298, 23: 269.5, 24: 251.5, 25: 234, 26: 230, 27: 228,
    28: 225, 29: 221, 30: 219, 31: 216, 32: 213, 33: 209, 34: 206,
    35: 203, 36: 201.5, 37: 200.5, 38: 197.5, 39: 197, 40: 194,
    41: 192.5, 42: 177.5, 43: 163.5, 44: 143.5, 45: 124.5, 46: 106,
}
# 短语逐帧 alpha：21-35 淡入（27 帧起 209/255），43-46 淡出
PHRASE_ALPHA_IN = {21: 0.55, 22: 0.64, 23: 0.71, 24: 0.76, 25: 0.79,
                   26: 0.81, 27: 0.82, 28: 0.85, 29: 0.87, 30: 0.89,
                   31: 0.91, 32: 0.93, 33: 0.96, 34: 0.98}
PHRASE_ALPHA_OUT = {43: 1.0, 44: 0.761, 45: 0.510, 46: 0.267}

# 青色镜头光斑参数（21-26 帧），中心 y 随原版三段式上移
FLARE = {
    21: dict(cx=200, cy=300, rx=102, ry=37, alpha=0.88, core_rx=0.70, core_fade=0.56),
    22: dict(cx=200, cy=298, rx=106, ry=34, alpha=0.96, core_rx=0.70, core_fade=0.56),
    23: dict(cx=206, cy=269, rx=220, ry=12, alpha=1.00, core_rx=0.65, core_fade=0.52),
    24: dict(cx=206, cy=267, rx=226, ry=8.5, alpha=0.90, core_rx=0.65, core_fade=0.52),
    25: dict(cx=206, cy=238, rx=222, ry=3.0, alpha=0.72, core_rx=0.70, core_fade=0.56),
    26: dict(cx=206, cy=237, rx=216, ry=2.3, alpha=0.52, core_rx=0.70, core_fade=0.56),
}


def text_bbox(draw, text, font, stroke_width=0):
    return draw.textbbox((0, 0), text, font=font, stroke_width=stroke_width)


def draw_text_center(draw, text, font, center, fill, stroke_width=0, stroke_fill=None):
    l, t, r, b = text_bbox(draw, text, font, stroke_width)
    x = center[0] - (l + r) / 2
    y = center[1] - (t + b) / 2
    draw.text((x, y), text, font=font, fill=fill, stroke_width=stroke_width, stroke_fill=stroke_fill)


def make_phrase_layer(phrase):
    """按原版样式渲染短语层（1x，已按 alpha>50 中心裁剪）。
    原版实测：字号 44px、亮紫描边 4px (#C771F1)、填充 #E1AAF9~#FEE CFF 白高光、
    右下方紧致深紫投影、外侧极浅紫柔光。返回 (layer, center_x, center_y)。
    """
    cw, ch = W * S, 140 * S
    cx, cy = W / 2 * S, ch / 2
    base = 46
    ft = ImageFont.truetype(FONT, base * S)
    tmp = ImageDraw.Draw(Image.new('RGBA', (10, 10)))
    tw = text_bbox(tmp, phrase, ft)[2]
    # 原版短句按 46px 绘制；新特性长句同样保持字号，仅在超出画布安全宽度时才收窄
    max_w = 340 * S
    size = base if tw <= max_w else max(24, int(base * max_w / tw))
    ft = ImageFont.truetype(FONT, size * S)

    glyph = Image.new('L', (cw, ch), 0)
    draw_text_center(ImageDraw.Draw(glyph), phrase, ft, (cx, cy), 255,
                     stroke_width=1 * S, stroke_fill=255)
    stroke_mask = Image.new('L', (cw, ch), 0)
    draw_text_center(ImageDraw.Draw(stroke_mask), phrase, ft, (cx, cy), 255,
                     stroke_width=4 * S, stroke_fill=255)
    # 笔画内部白芯（原版是浅紫底 + 笔画中心近白高光，而不是整行横向渐变）
    inner_mask = glyph.filter(ImageFilter.MinFilter(2 * S + 3)).filter(
        ImageFilter.GaussianBlur(0.7 * S))

    layer = Image.new('RGBA', (cw, ch), (0, 0, 0, 0))

    # 1) 极浅紫外发光（原版光晕很克制）
    gm = stroke_mask.filter(ImageFilter.GaussianBlur(2.4 * S))
    gl = Image.new('RGBA', (cw, ch), (190, 118, 236, 255))
    gl.putalpha(gm.point(lambda v: min(255, int(v * 0.24))))
    layer.alpha_composite(gl)

    # 2) 紧致深紫投影（右下偏移约 2~3px）
    sm = stroke_mask.filter(ImageFilter.GaussianBlur(0.5 * S))
    sh = Image.new('RGBA', (cw, ch), (52, 30, 80, 255))
    sh.putalpha(sm.point(lambda v: min(255, int(v * 0.85))))
    layer.alpha_composite(sh, (int(2.2 * S), int(3.0 * S)))

    # 3) 亮紫描边（原版取样 #C771F1）
    outline = Image.new('RGBA', (cw, ch), (0, 0, 0, 0))
    od = ImageDraw.Draw(outline)
    draw_text_center(od, phrase, ft, (cx, cy), (199, 113, 241, 255),
                     stroke_width=4 * S, stroke_fill=(199, 113, 241, 255))
    layer.alpha_composite(outline)

    # 4) 浅紫填充 + 笔画内部近白高光（原版主体 #E1AAF9，高光 #FEECFF）
    grad = Image.new('RGBA', (cw, ch), (0, 0, 0, 0))
    gl, gt, gr, gb = glyph.getbbox()
    ys, ye = gt - 2 * S, gb + 2 * S
    gp = grad.load()
    for y in range(ch):
        t = 0.0 if y <= ys else 1.0 if y >= ye else (y - ys) / max(1, (ye - ys))
        c = (int(229 - 9 * t), int(180 - 26 * t), int(251 - 3 * t))
        grad.putpixel((0, y), c + (255,))
    # 逐行铺满
    for y in range(ch):
        row = Image.new('RGBA', (cw, 1), grad.getpixel((0, y)))
        grad.paste(row, (0, y))
    fill = Image.new('RGBA', (cw, ch), (0, 0, 0, 0))
    fill.paste(grad, (0, 0), glyph)
    layer.alpha_composite(fill)
    hi = Image.new('RGBA', (cw, ch), (254, 240, 255, 255))
    hi.putalpha(inner_mask.point(lambda v: min(255, int(v * 0.95))))
    layer.alpha_composite(hi)

    # 5) 轻微柔化，贴近原版位图质感
    layer = layer.filter(ImageFilter.GaussianBlur(0.28 * S))
    small = layer.resize((W, 140), Image.LANCZOS)

    # 裁剪按 alpha>4 保留光晕；构图中心按描边几何中心（不受阴影偏移影响）
    arr = np.array(small)
    ys2, xs2 = np.where(arr[:, :, 3] > 4)
    cx0, cx1 = max(0, xs2.min() - 1), min(W, xs2.max() + 2)
    cy0, cy1 = max(0, ys2.min() - 1), min(140, ys2.max() + 2)
    cropped = small.crop((cx0, cy0, cx1, cy1))
    sx0, sy0, sx1, sy1 = stroke_mask.getbbox()
    center_x = (sx0 + sx1) / 2 / S - cx0
    center_y = (sy0 + sy1) / 2 / S - cy0
    return cropped, center_x, center_y


def load_title():
    im = Image.open(TITLE_IMG).convert('RGBA')
    arr = np.array(im)
    ys, xs = np.where(arr[:, :, 3] > 50)
    center_x = (xs.min() + xs.max()) / 2
    center_y = (ys.min() + ys.max()) / 2
    return im, center_x, center_y


def _sstep(edge0, edge1, x):
    """smoothstep(edge0,edge1,x)：x<=edge0 为 1，x>=edge1 为 0。"""
    t = np.clip((edge1 - x) / (edge1 - edge0), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def make_flare(cx, cy, rx, ry, alpha, core_edge=0.62, core_fade=0.40, halo_gain=1.0):
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    dx = (xx - cx) / rx
    dy = (yy - cy) / ry
    r = np.sqrt(dx * dx + dy * dy)
    outer = _sstep(0.80, 1.03, r)
    midm = _sstep(0.56, 0.95, r)
    core = _sstep(core_fade, core_edge, r)
    a_halo = np.clip(outer * alpha * 0.85 * 255 * halo_gain, 0, 255).astype('uint8')
    a_mid = np.clip(midm * alpha * 0.95 * 255 * halo_gain, 0, 255).astype('uint8')
    a_core = np.clip(core * alpha * 255, 0, 255).astype('uint8')
    img = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    halo_img = Image.new('RGBA', (W, H), (74, 198, 255, 255))
    halo_img.putalpha(Image.fromarray(a_halo))
    img.alpha_composite(halo_img)
    mid_img = Image.new('RGBA', (W, H), (150, 234, 255, 255))
    mid_img.putalpha(Image.fromarray(a_mid))
    img.alpha_composite(mid_img)
    core_img = Image.new('RGBA', (W, H), (255, 255, 255, 255))
    core_img.putalpha(Image.fromarray(a_core))
    img.alpha_composite(core_img)
    return img


def make_flare_from_spec(spec, scale=1.0, alpha_scale=1.0):
    return make_flare(spec['cx'], spec['cy'], spec['rx'] * scale, spec['ry'] * scale,
                      spec['alpha'] * alpha_scale, spec['core_rx'], spec['core_fade'])


def build_custom_frames(phrase, intro_frames):
    title, tcx, tcy = load_title()
    phrase_layer, pcx, pcy = make_phrase_layer(phrase)
    frames = list(intro_frames[:FIRST_CUSTOM])

    for f in range(FIRST_CUSTOM, FRAME_COUNT):
        img = Image.new('RGBA', (W, H), (0, 0, 0, 0))
        # 青色镜头光斑（在文字下层）
        if f in FLARE:
            img.alpha_composite(make_flare_from_spec(FLARE[f]))
        # 标题
        if f in TITLE_Y:
            ty = TITLE_Y[f]
            if f in TITLE_ALPHA_IN:
                op = TITLE_ALPHA_IN[f] / 255.0
            elif f in TITLE_ALPHA_OUT:
                op = TITLE_ALPHA_OUT[f] / 255.0
            else:
                op = 1.0
            t = title
            if op < 0.999:
                t = title.copy()
                a = t.split()[3].point(lambda v: int(v * op))
                t.putalpha(a)
            x = int(round(TITLE_CX - tcx))
            y = int(round(ty - tcy))
            img.alpha_composite(t, (x, y))
        # 短语
        if f in PHRASE_Y:
            py = PHRASE_Y[f]
            if f in PHRASE_ALPHA_IN:
                op = PHRASE_ALPHA_IN[f]
            elif f in PHRASE_ALPHA_OUT:
                op = PHRASE_ALPHA_OUT[f]
            else:
                op = 1.0
            p = phrase_layer
            if op < 0.999:
                p = phrase_layer.copy()
                a = p.split()[3].point(lambda v: int(v * op))
                p.putalpha(a)
            x = int(round(PHRASE_CX - pcx))
            # PHRASE_Y 取自原版 alpha>10 行带中心（含下方投影），核心需上移 2px
            y = int(round(py - 2.0 - pcy))
            img.alpha_composite(p, (x, y))
            # 21-22 帧：光斑同时在文字前形成一层薄青白光洗
            if f in (21, 22):
                img.alpha_composite(make_flare_from_spec(FLARE[f], 0.92, 0.30))
        frames.append(img)

    assert len(frames) == FRAME_COUNT
    return frames


def pack_atlas(frames, image_num):
    """把 21-48 帧（全部帧最后统一打包成本次新图集，前 21 帧沿用原图集元数据）。"""
    items = []
    for im in frames:
        alpha = im.split()[3].point(lambda v: 0 if v < 6 else v)
        bbox = alpha.getbbox()
        if not bbox:
            bbox = (int(CX) - 1, int(CY) - 1, int(CX) + 1, int(CY) + 1)
        x0, y0, x1, y1 = bbox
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
        hx = (W / 2 - x0) / w
        hy = (H / 2 - y0) / h
        pxw = W / (2 * w)
        pyh = H / (2 * h)
        poly = [-pxw, -pyh, pxw, -pyh, pxw, pyh, -pxw, pyh]
        meta.append([f'assets/images/{image_num}.webp', filesize, px, py, w, h, 1, hx, hy, [], poly, 0, 0,
                     [-pxw, -pyh, W, w, h]])
    return atlas, meta, out_path


def apply_data():
    src = V891 / 'data_979.json'
    ref = V891 / 'data_975.json'
    dst = V891 / 'data_983.json'
    P = json.load(open(src, encoding='utf-8'))['project']
    P975 = json.load(open(ref, encoding='utf-8'))['project']
    intro_anims = {a[0]: a for a in P975[3][1538][7]}
    intro_frames = intro_anims['灵锋之噬'][7][:FIRST_CUSTOM]
    assert len(intro_frames) == FIRST_CUSTOM

    anims = P[3][1538][7]
    by_name = {a[0]: a for a in anims}
    for trait, phrase, num in SPECS:
        frames = build_custom_frames(phrase, intro_frames)
        custom = frames[FIRST_CUSTOM:]
        atlas, meta, path = pack_atlas(custom, num)
        anim = by_name[trait]
        anim[7] = intro_frames + meta
        anim[1] = 25
        anim[2] = False
        anim[3] = 1
        anim[4] = 0
        anim[5] = False
        print(trait, phrase, 'atlas', atlas.size, 'file', os.path.getsize(path), 'frames', len(anim[7]))
    raw = json.dumps({'project': P}, ensure_ascii=False, separators=(',', ':'))
    dst.write_text(raw, encoding='utf-8')
    (SLIM / 'data.json').write_bytes(dst.read_bytes())
    print('written', dst, len(raw))


if __name__ == '__main__':
    import sys
    if len(sys.argv) > 1 and sys.argv[1] == 'preview':
        phrase = sys.argv[2] if len(sys.argv) > 2 else '免疫异常'
        P975 = json.load(open(V891 / 'data_975.json', encoding='utf-8'))['project']
        intro = {a[0]: a for a in P975[3][1538][7]}['灵锋之噬'][7][:FIRST_CUSTOM]
        frames = build_custom_frames(phrase, intro)
        sel = [21, 22, 23, 24, 25, 26, 27, 30, 35, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47]
        cols = 5
        thumbs = []
        for i in sel:
            assert not isinstance(frames[i], list), f'frame {i} 被 intro 元数据占用'
            bg = Image.new('RGBA', (W, H), (24, 28, 50, 255))
            bg.alpha_composite(frames[i])
            bg.thumbnail((260, 238))
            thumbs.append(bg)
        tw, th = thumbs[0].size
        sheet = Image.new('RGBA', (cols * tw, ((len(thumbs) + cols - 1) // cols) * th), (10, 12, 20, 255))
        for k, im in enumerate(thumbs):
            sheet.alpha_composite(im, ((k % cols) * tw, (k // cols) * th))
        os.makedirs('/tmp/vid', exist_ok=True)
        sheet.convert('RGB').save('/tmp/vid/anim_v3_test.png')
        print('preview saved', phrase)
    else:
        apply_data()
