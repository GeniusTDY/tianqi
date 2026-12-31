#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.11.989 四个缺失特性动画的高还原水墨混合版。

v986-v988 主要用程序墨环和 MaShanZheng 字形模拟原版，整体偏“干净矢量插画”。
本版改为：
1. 从 data_988 中已有的 7 组原版印动画（奇灵/炎王/帝龙/狼王/修罗/阿波罗/宫主）
   逐帧重建 415x380 RGBA；
2. 对 7 组同一帧取中位数并做跨动画稳定性抑制，得到真实黑墨环、墨渍、电弧底图；
3. 按原版四字错落布局，用 ZhiMangXing 毛笔字体重新渲染目标短语；
4. 保持 38 帧、45fps、原有帧元数据格式和图集打包方式。
"""
import json
import os
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

W, H = 415, 380
S = 2
ROOT = Path('/workspace/work')
V891 = ROOT / 'v891'
SLIM = ROOT / 'slim' / 'assets' / 'www'
IMG_DIR = SLIM / 'assets' / 'images'
FONT = str(V891 / 'trait_ink_font_zhimang.ttf')
SRC_DATA = V891 / 'data_988.json'
DST_DATA = V891 / 'data_989.json'
SPEED = 45

DONORS = ['奇灵之印', '炎王之印', '帝龙之印', '狼王之印', '修罗之印', '阿波罗之印', '宫主之印']
DONOR_BY = {a[0]: a for a in json.load(open(SRC_DATA, encoding='utf-8'))['project'][3][1538][7]}
_STACK_CACHE = {}

PURPLE_SPLAT = [(216, 80, 62), (234, 104, 70), (192, 60, 70), (160, 50, 90),
                (230, 118, 88), (146, 56, 136), (222, 68, 84)]
GOLD_SPLAT = [(230, 76, 46), (246, 138, 48), (246, 188, 62), (206, 54, 46),
              (250, 112, 66)]

STYLES = {
    '四吸丸子': dict(
        phrase='四象归元', grade='purple',
        stops=[(166, 58, 126), (136, 58, 154), (112, 62, 178), (100, 82, 204)],
        rims=[(250, 100, 60), (244, 96, 128), (190, 104, 230), (156, 130, 255)],
        shadow=(26, 8, 28), hi=(220, 132, 242), glow=(176, 86, 200),
        splat=PURPLE_SPLAT, seed=17,
    ),
    '众神之印': dict(
        phrase='众神神佑', grade='purple',
        stops=[(150, 52, 122), (128, 52, 146), (116, 50, 162), (106, 56, 186)],
        rims=[(250, 94, 58), (240, 88, 94), (180, 92, 214), (146, 104, 248)],
        shadow=(24, 6, 26), hi=(206, 116, 236), glow=(168, 78, 190),
        splat=PURPLE_SPLAT, seed=26,
    ),
    '炎阳之印': dict(
        phrase='炎阳焚天', grade='fire',
        stops=[(240, 76, 46), (252, 122, 56), (254, 168, 64), (244, 90, 52)],
        rims=[(255, 170, 52), (255, 200, 82), (255, 228, 110), (255, 188, 86)],
        shadow=(48, 14, 8), hi=(255, 232, 128), glow=(236, 120, 36),
        splat=GOLD_SPLAT, seed=27,
    ),
    '究极之印': dict(
        phrase='究极真身', grade='gold',
        stops=[(252, 212, 64), (250, 174, 62), (222, 126, 178), (126, 96, 214)],
        rims=[(255, 236, 110), (255, 216, 92), (238, 150, 242), (166, 136, 255)],
        shadow=(34, 14, 28), hi=(255, 238, 146), glow=(190, 126, 172),
        splat=[(246, 200, 66), (250, 148, 56), (216, 108, 200), (148, 98, 226),
               (238, 84, 66), (255, 228, 120)],
        seed=28,
    ),
}

# 对齐原版：首字左下，第二字中上，第三字最大压在中右，末字向右外放开。
# 每项为 (中心x, 中心y, 字高, 最大字宽, 旋转角度, 水平剪切)。
LAYOUT = [
    (108, 201, 58, 54, -9, -0.08),
    (149, 174, 74, 62, -3, -0.03),
    (212, 198, 82, 78, 4, 0.035),
    (264, 190, 70, 64, 8, 0.07),
]
APPEAR = [2, 5, 7, 10]


def lerp(a, b, t):
    return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(len(a)))


def palette_at(stops, t):
    t = max(0.0, min(1.0, t))
    seg = t * (len(stops) - 1)
    i = min(len(stops) - 2, int(seg))
    return lerp(stops[i], stops[i + 1], seg - i)


def donor_array(name, fi):
    m = DONOR_BY[name][7][fi]
    im = Image.open(SLIM / m[0]).convert('RGBA')
    crop = im.crop((m[2], m[3], m[2] + m[4], m[3] + m[5]))
    canvas = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    canvas.alpha_composite(crop, (round(W / 2 - m[7] * m[4]), round(H / 2 - m[8] * m[5])))
    return np.asarray(canvas).astype(np.float32)


def donor_stack(fi):
    if fi not in _STACK_CACHE:
        _STACK_CACHE[fi] = np.stack([donor_array(n, fi) for n in DONORS])
    return _STACK_CACHE[fi]


def grade_background(arr, kind):
    """把中位数里残留的 donor 文字杂色统一到目标特性色系。"""
    if kind not in ('purple', 'fire', 'gold'):
        return Image.fromarray(arr, 'RGBA')
    out = arr.copy()
    hsv = cv2.cvtColor(np.uint8(np.clip(out[:, :, :3], 0, 255)), cv2.COLOR_RGB2HSV).astype(np.float32)
    h, s, v = hsv[:, :, 0], hsv[:, :, 1], hsv[:, :, 2]
    colored = (out[:, :, 3] > 18) & (s > 18) & (v > 35)
    if kind == 'purple':
        # 中位数会在不同 donor 的文字残影间产生黄绿/青色伪色，统一收进紫红。
        mask = colored & (h > 14) & (h < 132)
        h[mask] = 150.0 - (h[mask] - 14.0) / 118.0 * 18.0
        s[mask] = np.clip(np.maximum(s[mask] * 1.18, 72), 0, 255)
    elif kind == 'fire':
        # 保留红/橙/金，把绿、青、蓝、紫残影全部转为橙金。
        mask = colored & (h > 34) & (h < 172)
        h[mask] = 8.0 + (h[mask] - 34.0) / 138.0 * 16.0
        s[mask] = np.clip(np.maximum(s[mask] * 1.12, 78), 0, 255)
    else:
        mask = colored & (h > 34) & (h < 172)
        h[mask] = 14.0 + (h[mask] - 34.0) / 138.0 * 14.0
        s[mask] = np.clip(np.maximum(s[mask] * 1.12, 78), 0, 255)
    hsv[:, :, 0], hsv[:, :, 1] = h, s
    out[:, :, :3] = cv2.cvtColor(np.uint8(np.clip(hsv, 0, 255)), cv2.COLOR_HSV2RGB)
    return Image.fromarray(out, 'RGBA')


def common_background(fi, grade):
    arrs = donor_stack(fi)
    med = np.median(arrs, axis=0)
    std = arrs.std(axis=0)
    rgb_std = std[:, :, :3].max(axis=2)
    alpha_std = std[:, :, 3]
    # 跨动画稳定的共用墨环/电弧保留满强度；不同文字造成的中位数残影降权。
    stable = np.clip(1.0 - (rgb_std - 18.0) / 70.0, 0.0, 1.0) * \
             np.clip(1.0 - (alpha_std - 18.0) / 95.0, 0.0, 1.0)
    factor = 0.84 * (0.55 + 0.45 * stable)
    med[:, :, 3] = np.clip(med[:, :, 3] * factor, 0, 255)
    return grade_background(np.uint8(np.clip(med, 0, 255)), grade)


def clean_mask(ch, target_h, bold=0.018, compress=0.78):
    """毛笔字形蒙版：保留笔画内部完整，只在边缘做轻微飞白。"""
    px_h = int(target_h * S)
    font_size = int(px_h * 1.38)
    ft = ImageFont.truetype(FONT, font_size)
    tmp = Image.new('L', (font_size * 3, font_size * 3), 0)
    d = ImageDraw.Draw(tmp)
    d.text((font_size // 2, font_size // 2), ch, font=ft, fill=255,
           stroke_width=max(1, int(font_size * bold)), stroke_fill=255)
    im = tmp.crop(tmp.getbbox())
    new_w = max(1, int(im.width * px_h / im.height * compress))
    im = im.resize((new_w, px_h), Image.LANCZOS)

    arr = np.asarray(im, dtype=np.float32) / 255.0
    arr = np.clip((arr - 0.07) / 0.90, 0.0, 1.0)
    m = Image.fromarray(np.uint8(arr * 255), 'L').filter(ImageFilter.GaussianBlur(0.28 * S))
    arr = np.asarray(m, dtype=np.float32) / 255.0

    eroded = np.asarray(m.filter(ImageFilter.MinFilter(3)), dtype=np.float32) / 255.0
    edge = np.clip(arr - eroded, 0, 1)
    rng = np.random.default_rng((ord(ch) * 131 + target_h) & 0xFFFF)
    noise = rng.random(arr.shape).astype(np.float32)
    noise = np.asarray(Image.fromarray(np.uint8(noise * 255)).filter(
        ImageFilter.GaussianBlur(0.45 * S)), dtype=np.float32) / 255.0
    arr = eroded + edge * np.clip(0.72 + 0.42 * noise, 0.0, 1.08)
    arr *= np.clip((arr - 0.20) * 1.35 + 0.20, 0.0, 1.0)
    return Image.fromarray(np.uint8(np.clip(arr, 0, 1) * 255), 'L')


def dilate(mask, radius):
    size = int(round(radius * 2)) + 1
    if size % 2 == 0:
        size += 1
    return mask.filter(ImageFilter.MaxFilter(size))


def tint_glyph(mask, style, idx):
    w, h = mask.size
    fill = palette_at(style['stops'], idx / 3.0)
    rim = style['rims'][idx]
    hi = style['hi']
    out = Image.new('RGBA', (w, h), (0, 0, 0, 0))

    glow_m = dilate(mask, 1.3 * S).filter(ImageFilter.GaussianBlur(1.5 * S))
    glow_a = np.asarray(glow_m, dtype=np.float32) / 255.0 * 0.30
    glow = Image.new('RGBA', (w, h), style['glow'] + (0,))
    glow.putalpha(Image.fromarray(np.uint8(glow_a * 255)))
    out.alpha_composite(glow)

    shadow_m = dilate(mask, 0.35 * S).filter(ImageFilter.GaussianBlur(0.18 * S))
    shadow = Image.new('RGBA', (w, h), style['shadow'] + (0,))
    shadow.putalpha(shadow_m.point(lambda v: int(v * 0.72)))
    out.alpha_composite(shadow, (int(1.4 * S), int(2.0 * S)))

    rim_m = ImageChops.subtract(dilate(mask, 0.75 * S), mask).filter(ImageFilter.GaussianBlur(0.25 * S))
    rim_a = np.asarray(rim_m, dtype=np.float32) / 255.0
    rim_img = Image.new('RGBA', (w, h), rim + (0,))
    rim_img.putalpha(Image.fromarray(np.uint8(np.clip(rim_a * 0.92, 0, 1) * 255)))
    out.alpha_composite(rim_img)

    yy = np.linspace(0, 1, h)[:, None, None]
    xx = np.linspace(0, 1, w)[None, :, None]
    base = np.array(fill, dtype=np.float32)[None, None, :]
    rgb = base * (1.10 - 0.20 * yy + 0.05 * (1.0 - xx))

    light_edge = ImageChops.subtract(mask, ImageChops.offset(mask, int(0.9 * S), int(1.1 * S)))
    edge_a = np.asarray(light_edge.filter(ImageFilter.GaussianBlur(0.45 * S)), dtype=np.float32) / 255.0
    hi_rgb = np.array(hi, dtype=np.float32)
    rgb = rgb * (1.0 - 0.08 * edge_a[:, :, None]) + hi_rgb * (0.13 * edge_a[:, :, None])

    rng = np.random.default_rng(style['seed'] + idx * 77)
    tex = rng.random((max(1, h // 16), max(1, w // 12))).astype(np.float32)
    tex = np.asarray(Image.fromarray(np.uint8(tex * 255)).resize((w, h), Image.BICUBIC),
                     dtype=np.float32) / 255.0
    rgb *= (0.94 + 0.11 * tex)[:, :, None]

    alpha = np.asarray(mask, dtype=np.float32) / 255.0
    out.alpha_composite(Image.fromarray(
        np.dstack([np.uint8(np.clip(rgb, 0, 255)), np.uint8(alpha * 255)]), 'RGBA'))
    return out


def make_char_layer(ch, style, idx):
    cx, cy, glyph_h, max_w, rot, shear = LAYOUT[idx]
    mask = clean_mask(ch, glyph_h)
    if mask.width > max_w * S:
        new_h = max(1, int(mask.height * max_w * S / mask.width))
        mask = mask.resize((int(max_w * S), new_h), Image.LANCZOS)
    layer = tint_glyph(mask, style, idx)
    pad = 24 * S
    canvas = Image.new('RGBA', (layer.width + pad * 2, layer.height + pad * 2), (0, 0, 0, 0))
    canvas.alpha_composite(layer, (pad, pad))
    ccx, ccy = canvas.width / 2.0, canvas.height / 2.0
    canvas = canvas.rotate(rot, resample=Image.BICUBIC, center=(ccx, ccy))
    canvas = canvas.transform(
        canvas.size, Image.AFFINE, (1, shear, -shear * ccy, 0, 1, 0), resample=Image.BICUBIC)
    bbox = canvas.getchannel('A').getbbox()
    if bbox:
        canvas = canvas.crop(bbox)
    return canvas, (cx, cy)


def build_frames(name):
    style = STYLES[name]
    layers = [make_char_layer(ch, style, i) for i, ch in enumerate(style['phrase'])]
    frames = []
    for fi in range(38):
        frame = common_background(fi, style['grade']).resize((W * S, H * S), Image.LANCZOS)
        for i, (layer, (cx, cy)) in enumerate(layers):
            t = fi - APPEAR[i]
            if t < 0:
                continue
            if t < 1:
                scale, opacity = 0.55, 0.65
            elif t < 2:
                scale, opacity = 1.10, 1.0
            elif t < 3:
                scale, opacity = 0.96, 1.0
            else:
                scale, opacity = 1.0, 1.0
            if fi >= 26:
                opacity *= {26: 0.95, 27: 0.80, 28: 0.58, 29: 0.34, 30: 0.14}.get(fi, 0.0)
            if opacity <= 0.01:
                continue
            lw = max(1, int(layer.width * scale))
            lh = max(1, int(layer.height * scale))
            sprite = layer.resize((lw, lh), Image.LANCZOS)
            if opacity < 0.999:
                sprite = sprite.copy()
                sprite.putalpha(sprite.getchannel('A').point(lambda v: int(v * opacity)))
            frame.alpha_composite(sprite, (int(cx * S - lw / 2), int(cy * S - lh / 2)))
        frames.append(frame.resize((W, H), Image.LANCZOS))
    return frames


SPECS = [
    ('四吸丸子', 3921000101),
    ('众神之印', 3921000111),
    ('炎阳之印', 3921000110),
    ('究极之印', 3921000112),
]


def pack_atlas(frames, image_num):
    items = []
    for idx, im in enumerate(frames):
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
    atlas.save(out_path, 'WEBP', quality=92, method=4)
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
    by_name = {a[0]: a for a in P[3][1538][7]}
    for trait, num in SPECS:
        frames = build_frames(trait)
        assert len(frames) == 38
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
    DST_DATA.write_text(raw, encoding='utf-8')
    (SLIM / 'data.json').write_bytes(DST_DATA.read_bytes())
    print('written', DST_DATA, len(raw))


def preview(names):
    selected = [1, 3, 5, 7, 9, 11, 13, 16, 20, 24, 28, 30]
    rows = []
    for name in names:
        frames = build_frames(name)
        row = []
        for fi in selected:
            bg = Image.new('RGBA', (W, H), (18, 22, 34, 255))
            bg.alpha_composite(frames[fi])
            row.append(bg.resize((300, 275), Image.LANCZOS))
        rows.append((name, row, frames[16]))
    sheet = Image.new('RGB', (len(selected) * 300, len(rows) * 275), (245, 245, 245))
    for r, (_, row, _) in enumerate(rows):
        for c, im in enumerate(row):
            sheet.paste(im.convert('RGB'), (c * 300, r * 275))
    out = '/tmp/v989_preview.jpg'
    sheet.save(out, quality=92)
    print(out)
    for name, _, f16 in rows:
        p = f'/tmp/v989_{name}_f16.png'
        bg = Image.new('RGBA', (W, H), (18, 22, 34, 255))
        bg.alpha_composite(f16)
        bg.convert('RGB').save(p)
        print(p)


if __name__ == '__main__':
    if len(sys.argv) > 1 and sys.argv[1] == 'preview':
        preview(sys.argv[2:] or [s[0] for s in SPECS])
    else:
        apply_data()
