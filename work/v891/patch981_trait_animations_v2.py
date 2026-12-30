#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.11.981 重制 10 个新增特性的发动动画（更贴近原有特性动画样式）。

旧版问题（v3.11.976）：
- 字体用了方块感很强的 da8be5f7（原版是圆润粗黑 c958cdf4）；
- 文字过大（约 300px 宽，原版约 195px 宽）；
- 只有 16 帧 + 2 倍帧时长，动作生硬，缺少原版的爆发/光刃/星光/扫光等演出。

本版重制：
- 49 帧、25fps、帧时长 1，与游戏原有特性发动动画（灵锋之噬 / 背水一战等）完全同节奏；
- 字体 c958cdf4.ttf，标题 40px、短语按 40px 自适应收窄到 <=172px 核心宽度；
- 样式：白→粉渐变填充 + 亮紫内描边 + 深紫厚描边 + 洋红柔光；
- 演出：前 20 帧能量汇聚/魔法阵/横向光刃入场，第 20 帧文字爆闪登场，
  随后定格微呼吸 + 斜向扫光 + 金色/粉色四角星光粒子，最后 10 帧上浮淡出；
- 帧按内容裁剪（与原版一致，使用 offx/offy + hotspot 定位回 415x380 逻辑画布），
  紧致图集减小体积和显存占用。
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
FONT = str(SLIM / 'assets' / 'fonts' / 'c958cdf4.ttf') if (SLIM / 'assets' / 'fonts' / 'c958cdf4.ttf').exists() else '/workspace/work/slim/assets/www/assets/fonts/c958cdf4.ttf'

W, H = 415, 380
CX, CY = W / 2, H / 2
S = 2
TITLE = '特性发动'
FRAME_COUNT = 49

SPECS = [
    # trait, phrase, image num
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


def text_bbox(draw, text, font, stroke_width=0):
    return draw.textbbox((0, 0), text, font=font, stroke_width=stroke_width)


def draw_text_center(draw, text, font, center, fill, stroke_width=0, stroke_fill=None):
    l, t, r, b = text_bbox(draw, text, font, stroke_width)
    x = center[0] - (l + r) / 2
    y = center[1] - (t + b) / 2
    draw.text((x, y), text, font=font, fill=fill, stroke_width=stroke_width, stroke_fill=stroke_fill)


def make_text_layers(phrase):
    cw, ch = W * S, H * S
    cx = cw / 2
    ft_title = ImageFont.truetype(FONT, 40 * S)
    ft_phrase0 = ImageFont.truetype(FONT, 40 * S)
    tmp = ImageDraw.Draw(Image.new('RGBA', (10, 10)))
    tw = text_bbox(tmp, phrase, ft_phrase0)[2]
    max_w = 172 * S
    size = 40 if tw <= max_w else max(26, int(40 * max_w / tw))
    ft_phrase = ImageFont.truetype(FONT, size * S)

    gap = 10 * S
    tb = text_bbox(tmp, TITLE, ft_title)
    pb = text_bbox(tmp, phrase, ft_phrase)
    th = tb[3] - tb[1]
    ph = pb[3] - pb[1]
    total_h = th + gap + ph
    top = (H * S - total_h) / 2 + 6 * S
    c_title = (cx, top + th / 2)
    c_phrase = (cx, top + th + gap + ph / 2)

    glyph_mask_2x = Image.new('L', (cw, ch), 0)
    gd = ImageDraw.Draw(glyph_mask_2x)
    draw_text_center(gd, TITLE, ft_title, c_title, 255)
    draw_text_center(gd, phrase, ft_phrase, c_phrase, 255)

    stroke_mask_2x = Image.new('L', (cw, ch), 0)
    sd = ImageDraw.Draw(stroke_mask_2x)
    draw_text_center(sd, TITLE, ft_title, c_title, 255, stroke_width=6 * S, stroke_fill=255)
    draw_text_center(sd, phrase, ft_phrase, c_phrase, 255, stroke_width=6 * S, stroke_fill=255)

    glow = Image.new('RGBA', (cw, ch), (0, 0, 0, 0))
    gmask = stroke_mask_2x.filter(ImageFilter.GaussianBlur(16 * S))
    glow_layer = Image.new('RGBA', (cw, ch), (255, 64, 226, 255))
    glow_layer.putalpha(gmask.point(lambda v: min(255, int(v * 0.78))))
    gmask2 = stroke_mask_2x.filter(ImageFilter.GaussianBlur(6 * S))
    glow2 = Image.new('RGBA', (cw, ch), (255, 140, 244, 255))
    glow2.putalpha(gmask2.point(lambda v: min(255, int(v * 0.85))))
    glow.alpha_composite(glow_layer)
    glow.alpha_composite(glow2)

    outer = Image.new('RGBA', (cw, ch), (0, 0, 0, 0))
    od = ImageDraw.Draw(outer)
    draw_text_center(od, TITLE, ft_title, c_title, (74, 13, 106, 255), stroke_width=6 * S,
                     stroke_fill=(74, 13, 106, 255))
    draw_text_center(od, phrase, ft_phrase, c_phrase, (74, 13, 106, 255), stroke_width=6 * S,
                     stroke_fill=(74, 13, 106, 255))

    inner_stroke = Image.new('RGBA', (cw, ch), (0, 0, 0, 0))
    isd = ImageDraw.Draw(inner_stroke)
    draw_text_center(isd, TITLE, ft_title, c_title, (206, 58, 196, 255), stroke_width=3 * S,
                     stroke_fill=(206, 58, 196, 255))
    draw_text_center(isd, phrase, ft_phrase, c_phrase, (206, 58, 196, 255), stroke_width=3 * S,
                     stroke_fill=(206, 58, 196, 255))

    grad = Image.new('RGBA', (cw, ch), (0, 0, 0, 0))
    gp = grad.load()
    ys, ye = int(top - 6 * S), int(top + total_h + 6 * S)
    for y in range(ch):
        t = 0.0 if y <= ys else 1.0 if y >= ye else (y - ys) / max(1, (ye - ys))
        if t < 0.42:
            k = t / 0.42
            c = (255, int(255 - 25 * k), int(255 - 15 * k))
        else:
            k = (t - 0.42) / 0.58
            c = (255, int(230 - 115 * k), int(240 - 25 * k))
        gp_row = (c[0], c[1], c[2], 255)
        for x in range(cw):
            gp[x, y] = gp_row

    text = Image.new('RGBA', (cw, ch), (0, 0, 0, 0))
    text.alpha_composite(glow)
    text.alpha_composite(outer)
    text.alpha_composite(inner_stroke)
    fill_layer = Image.new('RGBA', (cw, ch), (0, 0, 0, 0))
    fill_layer.paste(grad, (0, 0), glyph_mask_2x)
    text.alpha_composite(fill_layer)

    # 顶部高光
    hi = Image.new('RGBA', (cw, ch), (0, 0, 0, 0))
    hp = hi.load()
    hm = glyph_mask_2x.load()
    for y in range(ch):
        t = max(0.0, 1.0 - (y - top) / (th * 1.15))
        if t <= 0:
            continue
        a = int(150 * t * t)
        for x in range(cw):
            if hm[x, y] > 0:
                hp[x, y] = (255, 255, 255, a)
    text.alpha_composite(hi)

    glyph_mask_1x = glyph_mask_2x.resize((W, H), Image.LANCZOS)
    title_w = text_bbox(tmp, TITLE, ft_title)[2]
    core_w = max(tw, title_w) / S
    rect = (int(CX - core_w / 2 - 8), int(top / S - 8),
            int(CX + core_w / 2 + 8), int((top + total_h) / S + 8))
    return text, glyph_mask_1x, rect


def star_polygon(cx, cy, r_out, r_in, rot=0.0, points=4):
    pts = []
    for i in range(points * 2):
        a = rot + math.pi * i / points
        r = r_out if i % 2 == 0 else r_in
        pts.append((cx + math.cos(a) * r, cy + math.sin(a) * r))
    return pts


def flash_burst(alpha, color=(255, 190, 248), sigma=150.0, power=1.8, rad_cut=196.0):
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    r = np.sqrt((xx - CX) ** 2 + ((yy - CY) * 1.08) ** 2)
    fall = np.exp(-np.power(r / (sigma * 0.72), power))
    # 圆形截断，避免发光铺满整张画布导致裁剪框过大
    cut = np.clip((rad_cut - r) / 26.0, 0.0, 1.0)
    a = np.clip(fall * cut * alpha, 0, 255).astype('uint8')
    a[a < 4] = 0
    img = Image.new('RGBA', (W, H), color + (0,))
    img.putalpha(Image.fromarray(a))
    return img


def radial_burst(size, cx, cy, alpha, color=(255, 150, 240), rot=0.0, n=16, r0=8, r1=190):
    img = Image.new('RGBA', size, (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    for i in range(n):
        ang = rot + 2 * math.pi * i / n
        wdt = 0.032 + 0.018 * ((i * 7) % 3)
        pts = [
            (cx + math.cos(ang - wdt) * r0, cy + math.sin(ang - wdt) * r0),
            (cx + math.cos(ang) * r1, cy + math.sin(ang) * r1),
            (cx + math.cos(ang + wdt) * r0, cy + math.sin(ang + wdt) * r0),
        ]
        d.polygon(pts, fill=color + (int(alpha),))
    return img.filter(ImageFilter.GaussianBlur(1.6))


def ring_effect(size, cx, cy, r, width, alpha, color=(255, 170, 245)):
    img = Image.new('RGBA', size, (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.ellipse((cx - r, cy - r, cx + r, cy + r), outline=color + (alpha,), width=max(1, int(width)))
    return img.filter(ImageFilter.GaussianBlur(1.8))


def dashed_ring(size, cx, cy, r, width, alpha, color=(255, 190, 250), rot=0.0, n=8, duty=0.55):
    img = Image.new('RGBA', size, (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    for i in range(n):
        a0 = math.degrees(rot + 2 * math.pi * i / n)
        a1 = a0 + 360.0 / n * duty
        d.arc((cx - r, cy - r, cx + r, cy + r), a0, a1, fill=color + (alpha,), width=max(1, int(width)))
    return img.filter(ImageFilter.GaussianBlur(1.6))


def slash_effect(size, y, thickness, alpha, color=(255, 210, 250), phase=0.0):
    img = Image.new('RGBA', size, (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    shift = (phase - 0.5) * 180
    pts = [(-40 + shift, y - thickness / 2), (size[0] + 40 + shift, y - thickness * 0.15),
           (size[0] + 40 + shift, y + thickness * 0.15), (-40 + shift, y + thickness / 2)]
    d.polygon(pts, fill=color + (alpha,))
    return img.filter(ImageFilter.GaussianBlur(4))


def sparkle_layer(size, sparks, frame_idx, phase_alpha=1.0):
    img = Image.new('RGBA', size, (0, 0, 0, 0))
    for sp in sparks:
        x, y, base_r, col, rot, spd, ph, drift = sp
        tw = 0.5 + 0.5 * math.sin(ph + frame_idx * spd)
        if tw <= 0.05:
            continue
        r = base_r * (0.55 + 0.65 * tw)
        a = int(min(255, 235 * tw * phase_alpha))
        yy = y - drift * max(0, frame_idx - 22)
        if col == 'gold':
            c = (255, 226, 130)
        elif col == 'white':
            c = (255, 250, 255)
        else:
            c = (255, 170, 245)
        gl = Image.new('RGBA', size, (0, 0, 0, 0))
        gd = ImageDraw.Draw(gl)
        gd.ellipse((x - r * 1.1, yy - r * 1.1, x + r * 1.1, yy + r * 1.1), fill=c + (int(a * 0.28),))
        img.alpha_composite(gl.filter(ImageFilter.GaussianBlur(max(1, r * 0.35))))
        d = ImageDraw.Draw(img)
        d.polygon(star_polygon(x, yy, r, r * 0.28, rot + frame_idx * 0.035), fill=c + (a,))
    return img.filter(ImageFilter.GaussianBlur(0.6))


def build_frames(phrase):
    text_2x, glyph_mask_1x, rect = make_text_layers(phrase)
    rng = random.Random(sum(ord(ch) for ch in phrase) * 131 + 7)

    sparks = []
    for i in range(18):
        ang = rng.uniform(0, 2 * math.pi)
        rad = rng.uniform(78, 120)
        x = CX + math.cos(ang) * rad * 0.95
        y = CY + math.sin(ang) * rad * 0.62
        col = rng.choice(['gold', 'white', 'pink', 'white', 'gold'])
        sparks.append([x + rng.uniform(-10, 10), y + rng.uniform(-8, 8),
                       rng.uniform(4.2, 8.5) if col != 'gold' else rng.uniform(5.0, 9.8),
                       col, rng.uniform(0, math.pi), rng.uniform(0.18, 0.42),
                       rng.uniform(0, 2 * math.pi), rng.uniform(0.1, 0.8)])

    # 汇聚菱形粒子参数
    diamonds = []
    for i in range(12):
        ang = 2 * math.pi * i / 12 + rng.uniform(-0.12, 0.12)
        r0 = rng.uniform(120, 190)
        diamonds.append((ang, r0, rng.uniform(4.0, 7.0), rng.uniform(0.0, 0.25)))

    frames = []

    # ---------- 0..19：入场能量演出（与旧特性动画一致的无文字前奏） ----------
    for f in range(20):
        img = Image.new('RGBA', (W, H), (0, 0, 0, 0))
        if f == 0:
            img.alpha_composite(flash_burst(225, (255, 185, 248), sigma=135, rad_cut=186))
        if f <= 6:
            k = f / 6.0
            r = 18 + 90 * k
            ring_a = int(235 * (1 - 0.55 * k))
            img.alpha_composite(ring_effect((W, H), CX, CY, r, 3 + 8 * k, ring_a, (255, 205, 250)))
            img.alpha_composite(ring_effect((W, H), CX, CY, r * 0.62, 2 + 4 * k, int(ring_a * 0.7), (255, 128, 240)))
            img.alpha_composite(dashed_ring((W, H), CX, CY, r * 0.82, 2 + 2 * k, int(ring_a * 0.55),
                                            (255, 235, 253), rot=0.3 + 0.5 * k, n=6))
            img.alpha_composite(radial_burst((W, H), CX, CY, int(155 * (1 - 0.5 * k)), (255, 175, 248),
                                             rot=0.2 + 0.5 * k, n=14, r0=6, r1=48 + 82 * k))
            # 向外飞散菱形
            for ang, r0, dr, ph in diamonds:
                rr = 14 + (r0 * 0.7 + 30) * k
                x, y = CX + math.cos(ang) * rr, CY + math.sin(ang) * rr * 0.82
                s = dr * (1 - 0.35 * k)
                a = int(190 * (1 - 0.6 * k))
                d = ImageDraw.Draw(img)
                d.polygon(star_polygon(x, y, s, s * 0.34, ang + 0.5, 4), fill=(255, 240, 255, a))
        elif f <= 13:
            k = (f - 7) / 6.0
            r_in = 105 - 68 * k
            pulse = 0.5 + 0.5 * math.sin(k * math.pi)
            img.alpha_composite(ring_effect((W, H), CX, CY, r_in, 4 + 4 * pulse, int(185 + 45 * pulse), (255, 220, 252)))
            img.alpha_composite(dashed_ring((W, H), CX, CY, r_in * 0.8, 3, int(150 + 60 * pulse),
                                            (255, 215, 252), rot=1.1 + 1.2 * k, n=8, duty=0.5))
            img.alpha_composite(ring_effect((W, H), CX, CY, r_in * 0.46, 2, 160, (255, 140, 242)))
            img.alpha_composite(radial_burst((W, H), CX, CY, int(120 * (1 - 0.25 * k)), (255, 150, 245),
                                             rot=1.2 + 0.7 * k, n=20, r0=14, r1=32 + 76 * k))
            # 中心能量球
            orb = Image.new('RGBA', (W, H), (0, 0, 0, 0))
            r = 14 + 12 * pulse
            ImageDraw.Draw(orb).ellipse((CX - r, CY - r, CX + r, CY + r), fill=(255, 235, 253, int(150 + 70 * pulse)))
            img.alpha_composite(orb.filter(ImageFilter.GaussianBlur(8)))
            # 向内汇聚
            for ang, r0, dr, ph in diamonds:
                rr = r0 * (1 - 0.55 * k)
                x, y = CX + math.cos(ang) * rr, CY + math.sin(ang) * rr * 0.82
                s = dr * (0.75 - 0.2 * k)
                a = int(170 + 40 * pulse)
                ImageDraw.Draw(img).polygon(star_polygon(x, y, s, s * 0.34, ang - 0.6 * k, 4),
                                            fill=(255, 245, 255, a))
        elif f <= 17:
            k = (f - 14) / 3.0
            img.alpha_composite(flash_burst(60 + 55 * k, (255, 205, 250), sigma=98 + 16 * k, rad_cut=152))
            img.alpha_composite(slash_effect((W, H), CY - 4, 44 + 26 * k, 155, (255, 230, 252), phase=0.15 + 0.68 * k))
            img.alpha_composite(slash_effect((W, H), CY + 2, 14, 200, (255, 255, 255), phase=0.15 + 0.68 * k))
            img.alpha_composite(ring_effect((W, H), CX, CY, 112 - 42 * k, 3, 150, (255, 190, 250)))
            img.alpha_composite(sparkle_layer((W, H), sparks, f, 0.9))
        else:
            k = (f - 18) / 1.0
            img.alpha_composite(flash_burst(120 + 60 * k, (255, 225, 252), sigma=105, rad_cut=156))
            img.alpha_composite(ring_effect((W, H), CX, CY, 28 + 26 * k, 8, 230, (255, 240, 255)))
            img.alpha_composite(radial_burst((W, H), CX, CY, 195, (255, 205, 250), rot=0.4, n=18,
                                             r0=4, r1=98 + 22 * k))
            img.alpha_composite(sparkle_layer((W, H), sparks, f, 0.9))
        frames.append(img)

    # ---------- 20..48：文字爆闪登场 / 定格 / 上浮退场 ----------
    def text_params(f):
        if f == 20:
            return 0.50, 0.25, 6.0
        if f == 21:
            return 0.86, 0.82, 3.0
        if f == 22:
            return 1.12, 1.0, -2.0
        if f == 23:
            return 0.96, 1.0, 0.0
        if f == 24:
            return 1.035, 1.0, 0.0
        if f == 25:
            return 1.0, 1.0, 0.0
        if f <= 38:
            k = (f - 25) / 13.0
            s = 1.0 + 0.022 * math.sin(k * math.pi * 2)
            dy = 1.6 * math.sin(k * math.pi * 2 + 0.6)
            return s, 1.0, dy
        k = (f - 38) / 10.0
        s = 1.0 + 0.05 * k
        alpha = max(0.03, 1.0 - k * 0.97)
        dy = -3.0 - 15.0 * k
        return s, alpha, dy

    for f in range(20, 49):
        img = Image.new('RGBA', (W, H), (0, 0, 0, 0))
        if f <= 26:
            k = (f - 20) / 6.0
            img.alpha_composite(radial_burst((W, H), CX, CY, int(155 * (1 - 0.65 * k)), (255, 160, 246),
                                             rot=0.1 + 0.4 * k, n=18, r0=10, r1=122 + 16 * k))
            img.alpha_composite(ring_effect((W, H), CX, CY, 36 + 78 * k, 5 + 3 * (1 - k),
                                            int(220 * (1 - 0.7 * k)), (255, 220, 252)))
        if 21 <= f <= 25:
            k = (f - 21) / 4.0
            img.alpha_composite(slash_effect((W, H), CY - 2, 26 + 18 * math.sin(k * math.pi),
                                             int(190 * (1 - 0.6 * k)), (255, 235, 253), phase=0.25 + 0.5 * k))
            img.alpha_composite(slash_effect((W, H), CY - 2, 8, int(230 * (1 - 0.5 * k)), (255, 255, 255),
                                             phase=0.25 + 0.5 * k))
        if f in (20, 21, 22):
            img.alpha_composite(flash_burst([150, 85, 30][f - 20], (255, 220, 252), sigma=110, rad_cut=158))
        if 26 <= f <= 40:
            k = (f - 26) / 14.0
            pulse = 0.5 + 0.5 * math.sin(k * math.pi * 2)
            gl = Image.new('RGBA', (W, H), (0, 0, 0, 0))
            gd = ImageDraw.Draw(gl)
            gd.ellipse((CX - 128, CY - 76, CX + 128, CY + 76), fill=(255, 120, 240, int(16 + 12 * pulse)))
            img.alpha_composite(gl.filter(ImageFilter.GaussianBlur(22)))
        sp_alpha = 1.0 if f <= 38 else max(0.0, 1.0 - (f - 38) / 10.0)
        img.alpha_composite(sparkle_layer((W, H), sparks, f, sp_alpha * 0.95))
        if 22 <= f <= 40:
            k = (f - 22) / 18.0
            for ang, rr in ((0.35, 96), (2.3, 104), (4.1, 92)):
                xx = CX + math.cos(ang) * rr * 0.95
                yy = CY + math.sin(ang) * rr * 0.58
                tw = 0.5 + 0.5 * math.sin(k * math.pi * 3 + ang)
                r = 7 + 7 * tw
                g2 = Image.new('RGBA', (W, H), (0, 0, 0, 0))
                ImageDraw.Draw(g2).polygon(star_polygon(xx, yy, r, r * 0.24, ang + 0.4),
                                           fill=(255, 246, 255, int(225 * tw)))
                img.alpha_composite(g2)

        s, alpha, dy = text_params(f)
        if alpha > 0.01:
            tw, th = max(1, int(round(W * s))), max(1, int(round(H * s)))
            tl = text_2x.resize((tw, th), Image.LANCZOS)
            if alpha < 0.999:
                a = tl.split()[3].point(lambda v: int(v * alpha))
                tl.putalpha(a)
            ox = int(round((W - tw) / 2))
            oy = int(round((H - th) / 2 + dy))
            img.alpha_composite(tl, (ox, oy))

        if 27 <= f <= 34:
            k = (f - 27) / 7.0
            x_start = rect[0] - 40 + k * (rect[2] - rect[0] + 80)
            band = Image.new('L', (W, H), 0)
            bd = ImageDraw.Draw(band)
            bd.polygon([(x_start - 16, rect[1] - 10), (x_start + 10, rect[1] - 10),
                        (x_start - 30, rect[3] + 10), (x_start - 56, rect[3] + 10)], fill=255)
            band = band.filter(ImageFilter.GaussianBlur(5))
            bm = np.array(band, dtype=np.uint16)
            gm = np.array(glyph_mask_1x, dtype=np.uint16)
            m = (bm * gm // 255).astype('uint8')
            hi = Image.new('RGBA', (W, H), (255, 255, 255, 255))
            hi.putalpha(Image.fromarray(m).point(lambda v: min(170, int(v * 0.9))))
            img.alpha_composite(hi)

        frames.append(img)

    assert len(frames) == FRAME_COUNT
    return frames


def pack_atlas(frames, image_num):
    items = []
    for im in frames:
        alpha = im.split()[3]
        # 清掉极淡像素，避免发光把裁剪框撑满整张画布
        cleaned = alpha.point(lambda v: 0 if v < 8 else v)
        bbox = cleaned.getbbox()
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
    atlas.save(out_path, 'WEBP', quality=90, method=4)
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
    src = V891 / 'data_979.json'
    dst = V891 / 'data_981.json'
    P = json.load(open(src, encoding='utf-8'))['project']
    anims = P[3][1538][7]
    by_name = {a[0]: a for a in anims}
    for trait, phrase, num in SPECS:
        frames = build_frames(phrase)
        atlas, meta, path = pack_atlas(frames, num)
        anim = by_name[trait]
        assert len(meta) == FRAME_COUNT, (trait, len(meta))
        anim[7] = meta
        anim[1] = 25
        anim[2] = False
        anim[3] = 1
        anim[4] = 0
        anim[5] = False
        print(trait, phrase, 'atlas', atlas.size, 'file', os.path.getsize(path), 'frames', len(meta))
    raw = json.dumps({'project': P}, ensure_ascii=False, separators=(',', ':'))
    dst.write_text(raw, encoding='utf-8')
    (SLIM / 'data.json').write_bytes(dst.read_bytes())
    print('written', dst, len(raw))


if __name__ == '__main__':
    import sys
    if len(sys.argv) > 1 and sys.argv[1] == 'preview':
        phrase = sys.argv[2] if len(sys.argv) > 2 else '免疫异常'
        frames = build_frames(phrase)
        sel = [0, 2, 5, 8, 12, 16, 19, 20, 21, 22, 24, 27, 30, 34, 38, 42, 45, 48]
        cols = 6
        thumbs = []
        for i in sel:
            bg = Image.new('RGBA', (W, H), (22, 26, 46, 255))
            bg.alpha_composite(frames[i])
            bg.thumbnail((230, 210))
            thumbs.append(bg)
        tw, th = thumbs[0].size
        sheet = Image.new('RGBA', (cols * tw, ((len(thumbs) + cols - 1) // cols) * th), (10, 12, 20, 255))
        for k, im in enumerate(thumbs):
            sheet.alpha_composite(im, ((k % cols) * tw, (k // cols) * th))
        sheet.convert('RGB').save('/tmp/vid/anim_v2_test.png')
        print('preview saved', phrase)
    else:
        apply_data()
