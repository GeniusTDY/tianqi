#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.11.987 将 17/26/27/28 四个特性的水墨书法短语改为仿原版触发名风格。

奥拉怀旧 APK 中 7 个专属特性（乾坤令/奇灵之印/炎王之印/帝龙之印/狼王之印/
修罗之印/阿波罗之印/宫主之印）的发动动画为 38 帧 45fps 的水墨书法：黑墨圆环、
4 个毛笔字逐字弹出（珊瑚橙/金红/蓝紫渐变、细亮边+硬投影）、墨点/星形墨渍飞溅、
中心白黄电弧。四吸丸子、众神之印、炎阳之印、究极之印没有原版帧，本脚本按同样
规格自绘：415×380 画布、38 帧、45fps、45 帧时间线（0/31-37 空、1 黑笔划、
2-8 墨环展开、8-15 墨环峰值、16-26 淡出、字在 2/5/7/10 帧出现、26-30 淡出）。
书法字体使用 OFL 授权的 MaShanZheng，已用 pyftsubset 子集化为 16 个字
（work/v891/trait_ink_font.ttf，12.7KB）。
"""
import json
import math
import os
import random
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

W, H = 415, 380
S = 2
ROOT = Path('/workspace/work')
V891 = ROOT / 'v891'
SLIM = ROOT / 'slim' / 'assets' / 'www'
IMG_DIR = SLIM / 'assets' / 'images'
FONT = str(V891 / 'trait_ink_font.ttf')
SPEED = 45
CX, CY = 191.0, 198.0

PURPLE_SPLAT = [(216, 80, 62), (234, 104, 70), (192, 60, 70), (160, 50, 90),
                (230, 118, 88), (146, 56, 136), (222, 68, 84)]
GOLD_SPLAT = [(230, 76, 46), (246, 138, 48), (246, 188, 62), (206, 54, 46),
              (250, 112, 66)]

STYLES = {
    '四吸丸子': dict(
        phrase='四吸归元',
        stops=[(162, 58, 126), (132, 58, 152), (110, 62, 176), (98, 82, 202)],
        rims=[(250, 100, 60), (244, 96, 128), (190, 104, 230), (156, 130, 255)],
        shadow=(26, 8, 28), hi=(210, 120, 236), glow=(176, 86, 200),
        splat=PURPLE_SPLAT, ring_glow=(126, 54, 128), seed=17,
    ),
    '众神之印': dict(
        phrase='众神神佑',
        stops=[(146, 52, 120), (126, 52, 144), (114, 50, 160), (104, 56, 184)],
        rims=[(250, 94, 58), (240, 88, 94), (180, 92, 214), (146, 104, 248)],
        shadow=(24, 6, 26), hi=(196, 108, 230), glow=(168, 78, 190),
        splat=PURPLE_SPLAT, ring_glow=(150, 62, 92), seed=26,
    ),
    '炎阳之印': dict(
        phrase='炎阳焚天',
        stops=[(240, 76, 46), (252, 122, 56), (254, 168, 64), (244, 90, 52)],
        rims=[(255, 170, 52), (255, 200, 82), (255, 228, 110), (255, 188, 86)],
        shadow=(48, 14, 8), hi=(255, 232, 128), glow=(236, 120, 36),
        splat=GOLD_SPLAT, ring_glow=(176, 74, 20), seed=27,
    ),
    '究极之印': dict(
        phrase='究极真身',
        stops=[(252, 212, 64), (250, 174, 62), (216, 120, 172), (108, 90, 208)],
        rims=[(255, 236, 110), (255, 216, 92), (232, 138, 238), (152, 124, 255)],
        shadow=(34, 14, 28), hi=(255, 238, 136), glow=(190, 126, 172),
        splat=[(246, 200, 66), (250, 148, 56), (216, 108, 200), (148, 98, 226),
               (238, 84, 66), (255, 228, 120)],
        ring_glow=(126, 70, 128), seed=28,
    ),
}


def font_glyph(ch, target_h, bold=0.15):
    ft = ImageFont.truetype(FONT, int(target_h * 1.35))
    im = Image.new('L', (int(target_h * 2.4), int(target_h * 2.4)), 0)
    d = ImageDraw.Draw(im)
    d.text((target_h * 0.4, target_h * 0.3), ch, font=ft, fill=255,
           stroke_width=max(0, int(round(bold))), stroke_fill=255)
    bb = im.getbbox()
    im = im.crop(bb)
    w = max(1, int(round(im.width * target_h / im.height * 0.64)))
    im = im.resize((w, max(1, int(target_h))), Image.LANCZOS)
    arr = np.asarray(im, dtype=np.float32) / 255.0
    h, w = arr.shape
    rng = np.random.default_rng(sum(ord(c) for c in ch) * 97 + w * 13 + h)
    # rough chipped edges (smaller amplitude than v3, keeps strokes crisp)
    n = rng.random((h, w)).astype(np.float32)
    n = np.asarray(Image.fromarray(np.uint8(n * 255)).filter(
        ImageFilter.GaussianBlur(0.45 * S)), dtype=np.float32) / 255.0
    arr = np.clip((arr - 0.10 + (n - 0.5) * 0.30) / 0.90, 0, 1)
    # dry-brush streaks (subtle)
    sh, sw = max(1, h // (5 * S)), max(1, w // (4 * S))
    streak = rng.random((sh, sw))
    streak = np.asarray(Image.fromarray(np.uint8(streak * 255)).resize((w, h), Image.BICUBIC),
                        dtype=np.float32) / 255.0
    arr = arr * (0.84 + 0.16 * streak)
    # sparse ink gaps
    gaps = rng.random((max(1, h // (4 * S)), max(1, w // (4 * S))))
    gaps = np.asarray(Image.fromarray(np.uint8(gaps * 255)).resize((w, h), Image.BICUBIC),
                      dtype=np.float32) / 255.0
    arr = arr * (1.0 - 0.55 * (gaps < 0.15))
    arr = np.clip((arr - 0.50) * 3.2 + 0.5 + (n - 0.5) * 0.45, 0, 1)
    im2 = Image.fromarray(np.uint8(arr * 255)).filter(ImageFilter.MinFilter(3))
    return im2


def lerp(a, b, t):
    return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(len(a)))


def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def palette_at(stops, t):
    t = max(0.0, min(1.0, t))
    seg = t * (len(stops) - 1)
    i = min(len(stops) - 2, int(seg))
    f = seg - i
    return lerp(stops[i], stops[i + 1], f)


def dilate(mask, r):
    size = int(round(r * 2)) + 1
    if size % 2 == 0:
        size += 1
    return mask.filter(ImageFilter.MaxFilter(size))


def tint_glyph(mask, fill, rim, style, glyph_idx, rng_seed):
    w, h = mask.size
    m = np.asarray(mask, dtype=np.float32) / 255.0
    img = Image.new('RGBA', (w, h), (0, 0, 0, 0))

    # --- outer soft colored glow (very restrained) ---
    dil = dilate(mask, 1.8 * S)
    gl_m = dil.filter(ImageFilter.GaussianBlur(1.6 * S))
    ga = np.asarray(gl_m, dtype=np.float32) / 255.0 * 0.0
    gl = Image.new('RGBA', (w, h), style['glow'] + (0,))
    gl.putalpha(Image.fromarray(np.uint8(np.clip(ga * 255, 0, 255))))
    img.alpha_composite(gl)

    # --- hard drop shadow ---
    sh_m = dilate(mask, 0.5 * S).filter(ImageFilter.GaussianBlur(0.16 * S))
    sh = Image.new('RGBA', (w, h), style['shadow'] + (0,))
    sh.putalpha(sh_m.point(lambda v: int(v * 0.86)))
    img.alpha_composite(sh, (int(1.7 * S), int(2.3 * S)))

    # --- warm bright rim (thin) ---
    rim_mask = ImageChops.subtract(dilate(mask, 0.35 * S), mask)
    rm = np.asarray(rim_mask, dtype=np.float32) / 255.0
    rng2 = np.random.default_rng(style['seed'] + glyph_idx * 23 + w)
    rn = rng2.random((h, w)).astype(np.float32)
    rn = np.asarray(Image.fromarray(np.uint8(rn * 255)).filter(
        ImageFilter.GaussianBlur(0.6 * S)), dtype=np.float32) / 255.0
    light_edge = ImageChops.subtract(mask, ImageChops.offset(mask, int(0.9 * S), int(0.9 * S)))
    le = np.asarray(light_edge.filter(ImageFilter.GaussianBlur(0.7 * S)), dtype=np.float32) / 255.0
    rm = rm * (0.28 + 0.95 * le) * np.clip(0.60 + 0.55 * rn, 0, 1)
    rimc = Image.new('RGBA', (w, h), rim + (0,))
    rimc.putalpha(Image.fromarray(np.uint8(np.clip(rm * 0.98 * 255, 0, 255))))
    img.alpha_composite(rimc)

    # --- flat vivid gradient fill with gentle tonal variation ---
    fill_rgb = np.zeros((h, w, 3), dtype=np.float32)
    for c in range(3):
        fill_rgb[:, :, c] = fill[c]
    yy = np.linspace(0, 1, h)[:, None, None]
    fill_rgb = fill_rgb * (1.08 - 0.24 * yy)
    ton = np.random.default_rng(rng_seed * 7 + w * 3 + h).random(
        (max(1, h // (4 * S)), max(1, w // (3 * S))))
    ton = np.asarray(Image.fromarray(np.uint8(ton * 255)).resize((w, h), Image.BICUBIC),
                     dtype=np.float32) / 255.0
    fill_rgb *= (0.88 + 0.18 * ton)[:, :, None]
    # top-left glint inside strokes
    d = ImageChops.subtract(mask, ImageChops.offset(mask, int(1.0 * S), int(1.4 * S)))
    hi_arr = np.asarray(d, dtype=np.float32) / 255.0
    hc = np.array(style['hi'], dtype=np.float32)
    fill_rgb = fill_rgb * (1 - 0.12 * hi_arr[:, :, None]) + hc * (0.12 * hi_arr[:, :, None])
    inner_dark = ImageChops.subtract(mask, ImageChops.offset(mask, -int(1.2 * S), -int(1.2 * S)))
    idk = np.asarray(inner_dark.filter(ImageFilter.GaussianBlur(0.8 * S)), dtype=np.float32) / 255.0
    fill_rgb *= (1.0 - 0.30 * idk)[:, :, None]
    rgba2 = np.zeros((h, w, 4), dtype=np.uint8)
    rgba2[:, :, :3] = np.uint8(np.clip(fill_rgb, 0, 255))
    rgba2[:, :, 3] = np.uint8(np.clip(m * 255, 0, 255))
    img.alpha_composite(Image.fromarray(rgba2, 'RGBA'))
    return img


def make_glyph_layers(style):
    phrase = style['phrase']
    heights = [58, 64, 82, 70]
    ys = [10, -12, -3, 13]
    rots = [-11, -5, 3, 8]
    prepared = []
    for i, ch in enumerate(phrase):
        h = int(heights[i] * S)
        g = font_glyph(ch, h, bold=0.0)
        fill = palette_at(style['stops'], i / (len(phrase) - 1.0))
        rim = style['rims'][i]
        layer = tint_glyph(g, fill, rim, style, i, style['seed'] + i * 13)
        pad = 22 * S
        canvas = Image.new('RGBA', (layer.width + pad * 2, layer.height + pad * 2), (0, 0, 0, 0))
        canvas.alpha_composite(layer, (pad, pad))
        ccx, ccy = canvas.width / 2, canvas.height / 2
        rng = random.Random(style['seed'] + i * 31)
        canvas = canvas.rotate(rots[i] + rng.uniform(-1.5, 1.5), resample=Image.BICUBIC,
                               center=(ccx, ccy))
        sh = 0.07 * (1 if i % 2 == 0 else -1)
        canvas = canvas.transform(canvas.size, Image.AFFINE,
                                  (1, sh, -sh * ccy, 0, 1, 0), resample=Image.BICUBIC)
        bb = canvas.getchannel('A').getbbox()
        canvas = canvas.crop(bb)
        prepared.append((canvas, rng))
    overlap = 0.02
    widths = [c.width / S for c, _ in prepared]
    span = sum(widths) - overlap * sum(widths[:-1])
    cursor = CX - span / 2.0
    layers = []
    for i, (c, rng) in enumerate(prepared):
        wlog = c.width / S
        cx = (cursor + wlog / 2.0 + rng.uniform(-1.0, 1.0)) * S
        cy = (CY + ys[i] + rng.uniform(-1.5, 1.5)) * S
        layers.append((c, cx, cy, i))
        cursor += wlog * (1.0 - overlap)
    return layers


def make_ring(style):
    size = int(300 * S)
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32)
    cx = cy = size / 2
    dx, dy = (xx - cx) / S, (yy - cy) / S
    r = np.sqrt(dx * dx + dy * dy)
    th = np.arctan2(dy, dx)
    rng = np.random.default_rng(style['seed'] + 7)

    def ang_noise(base, amp, kmax=4):
        v = np.full_like(th, float(base))
        for k in range(1, kmax + 1):
            v += amp * np.sin(k * th + rng.random() * 6.283) / (k ** 0.8)
        return v

    r_out = ang_noise(97, 6.5)
    r_in = ang_noise(65, 8.5) + 8.0 * np.sin(th + 1.9) + 4.0 * np.cos(2 * th - 0.6)
    r_in = np.minimum(r_in, r_out - 20)
    r_in = np.maximum(r_in, 48)
    band = smoothstep(r_in - 2.4, r_in + 3.0, r) * (1.0 - smoothstep(r_out - 4.5, r_out + 1.2, r))
    # brush ellipse slightly squashed horizontally
    # opening gap at upper-right, tapered ends (like an unclosed ink circle)
    gap_ang = -0.72
    dth = np.abs(np.angle(np.exp(1j * (th - gap_ang))))
    gap = smoothstep(0.34, 0.80, dth)
    band = band * gap
    # tangential brush streaks: noise stretched along theta (use low-freq along radius)
    nb = rng.random((int(size), 96)).astype(np.float32)
    nb = np.asarray(Image.fromarray(np.uint8(nb * 255)).resize((size, 96), Image.BICUBIC),
                    dtype=np.float32) / 255.0
    # sample noise by angle & radius: texture coordinate = angle * k, radius bucket
    ang_idx = ((th + math.pi) / (2 * math.pi) * 95).astype(np.int32)
    rad_idx = np.clip(((r - 40) / 80 * (size // 8)).astype(np.int32), 0, max(1, (size // 8) - 1))
    tex_small = rng.random((max(2, size // 8), 96)).astype(np.float32)
    tex_small = np.asarray(Image.fromarray(np.uint8(tex_small * 255)).filter(
        ImageFilter.GaussianBlur(1.0)), dtype=np.float32) / 255.0
    tex = 0.50 + 0.52 * tex_small[rad_idx, ang_idx]
    # a few thin tangential dry streaks near outer edge
    for _ in range(3):
        a0 = rng.random() * 6.283
        aw = rng.uniform(0.05, 0.12)
        dd = np.abs(np.angle(np.exp(1j * (th - a0))))
        rr0 = rng.uniform(80, 96)
        rw = rng.uniform(6, 14)
        streak = np.exp(-(dd / aw) ** 2) * np.exp(-((r - rr0) / rw) ** 2)
        tex *= 1 - 0.55 * streak * rng.uniform(0.4, 0.8)
    # soft dry edges (only near inner/outer boundary)
    edge = (r > r_out - 2.5) | (r < r_in + 2.0)
    en = rng.random((size, size)).astype(np.float32)
    en = np.asarray(Image.fromarray(np.uint8(en * 255)).filter(
        ImageFilter.GaussianBlur(0.7 * S)), dtype=np.float32) / 255.0
    tex = np.where(edge, tex * np.clip(0.30 + 1.0 * en, 0, 1), tex)
    alpha = np.clip(band * (tex ** 1.5) * 246, 0, 232)
    # inner warm/purple glow inside hole
    inner = np.exp(-((r - 38) / 40) ** 2) * 0.22 * (1 - band)
    rg = np.array(style['ring_glow'], dtype=np.float32)
    base = np.array((5, 4, 9), dtype=np.float32)
    col = base + rg * inner[:, :, None] + rg * 0.03
    rgba = np.zeros((size, size, 4), dtype=np.uint8)
    rgba[:, :, :3] = np.uint8(np.clip(col, 0, 255))
    rgba[:, :, 3] = np.uint8(np.clip(alpha, 0, 255))
    return Image.fromarray(rgba, 'RGBA')


def draw_star_splat(d, cx, cy, r, color, alpha, rng):
    n = rng.randint(13, 20)
    pts = []
    rot = rng.uniform(0, 6.283)
    for i in range(n):
        a = rot + 6.283 * i / n + rng.uniform(-0.14, 0.14)
        rr = r * rng.uniform(0.40, 0.74)
        if rng.random() < 0.30:
            rr = r * rng.uniform(1.0, 1.65)
        pts.append((cx + math.cos(a) * rr, cy + math.sin(a) * rr * 0.9))
    d.polygon(pts, fill=color + (int(255 * alpha),))
    # a couple of thin rays
    for _ in range(rng.randint(1, 3)):
        a = rng.uniform(0, 6.283)
        r0 = r * rng.uniform(0.5, 0.9)
        r1 = r * rng.uniform(1.5, 2.3)
        d.line([(cx + math.cos(a) * r0, cy + math.sin(a) * r0 * 0.9),
                (cx + math.cos(a) * r1, cy + math.sin(a) * r1 * 0.9)],
               fill=color + (int(255 * alpha * 0.9),), width=max(1, int(r * 0.12)))
    # satellite droplets
    for _ in range(rng.randint(2, 6)):
        a = rng.uniform(0, 6.283)
        dist = r * rng.uniform(0.9, 2.4)
        rr = max(0.35, r * rng.uniform(0.06, 0.20))
        d.ellipse([cx + math.cos(a) * dist - rr, cy + math.sin(a) * dist * 0.85 - rr,
                   cx + math.cos(a) * dist + rr, cy + math.sin(a) * dist * 0.85 + rr],
                  fill=color + (int(255 * alpha * 0.92),))


def make_particles(style):
    rng = random.Random(style['seed'] + 31)
    parts = []
    bursts = [
        (2, CX - 58, CY + 18, 2),
        (5, CX - 14, CY - 2, 3),
        (7, CX + 30, CY + 16, 3),
        (10, CX + 70, CY + 4, 2),
    ]
    for bf, bx, by, big_n in bursts:
        for _ in range(big_n):
            ang = rng.uniform(0, 2 * math.pi)
            dist = rng.uniform(2, 26)
            parts.append(dict(
                birth=bf + rng.uniform(-0.4, 1.2), life=rng.uniform(12, 21),
                x=bx + math.cos(ang) * dist, y=by + math.sin(ang) * dist * 0.75,
                vx=math.cos(ang) * rng.uniform(0.05, 0.30),
                vy=math.sin(ang) * rng.uniform(0.03, 0.22) - 0.06,
                r=rng.uniform(5.0, 9.5), color=rng.choice(style['splat']),
                alpha=rng.uniform(0.80, 1.0), kind='star',
                seed=rng.randint(0, 99999),
            ))
        for _ in range(9):
            ang = rng.uniform(0, 2 * math.pi)
            dist = rng.uniform(4, 50)
            parts.append(dict(
                birth=bf + rng.uniform(0.0, 2.2), life=rng.uniform(10, 20),
                x=bx + math.cos(ang) * dist, y=by + math.sin(ang) * dist * 0.74,
                vx=math.cos(ang) * rng.uniform(0.08, 0.4),
                vy=math.sin(ang) * rng.uniform(0.03, 0.26) - 0.06,
                r=rng.uniform(1.4, 3.6), color=rng.choice(style['splat']),
                alpha=rng.uniform(0.7, 1.0), kind='blob',
                seed=rng.randint(0, 99999),
            ))
    for (bf, bx, by, rr) in [(3, CX - 34, CY + 24, 10), (6, CX + 6, CY + 48, 8.5), (8, CX + 46, CY + 36, 7)]:
        parts.append(dict(
            birth=bf, life=18, x=bx, y=by, vx=0.0, vy=0.0,
            r=rr, color=rng.choice(style['splat']), alpha=0.95,
            kind='star', seed=rng.randint(0, 99999),
        ))
    for _ in range(120):
        parts.append(dict(
            birth=rng.uniform(2, 15), life=rng.uniform(6, 14),
            x=CX + rng.gauss(0, 62), y=CY + rng.gauss(0, 42),
            vx=rng.uniform(-0.10, 0.16), vy=rng.uniform(-0.20, 0.06),
            r=rng.uniform(0.4, 1.35), color=rng.choice(style['splat']),
            alpha=rng.uniform(0.55, 0.95), kind='dot',
            seed=rng.randint(0, 99999),
        ))
    return parts


def draw_splatter(frame, particles, f, S_):
    d = ImageDraw.Draw(frame)
    for p in particles:
        t = f - p['birth']
        if t < 0 or t > p['life']:
            continue
        a = p['alpha'] * min(1.0, t / 0.8) * max(0.0, 1.0 - max(0, t - p['life'] + 3) / 3.0)
        if a <= 0.01:
            continue
        x = (p['x'] + p['vx'] * t) * S_
        y = (p['y'] + p['vy'] * t) * S_
        grow = 1.0 if p['kind'] != 'star' else (0.55 + 0.45 * min(t, 3.5) / 3.5)
        r = p['r'] * S_ * grow
        if p['kind'] == 'star':
            r2 = random.Random(p['seed'])
            draw_star_splat(d, x, y, r, p['color'], a, r2)
        else:
            col = p['color'] + (int(255 * a),)
            d.ellipse([x - r, y - r, x + r, y + r], fill=col)
    return frame


def draw_slash(frame, style, f, S_):
    if f < 1 or f > 7:
        return frame
    alpha_t = [0.85, 1.0, 1.0, 0.8, 0.55, 0.3, 0.12][f - 1]
    rng = random.Random(style['seed'] + 99)
    ls = Image.new('RGBA', frame.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(ls)
    # tapered vertical brush slash near x=242
    segs = 22
    pts = []
    for i in range(segs + 1):
        t = i / segs
        x = 244 + math.sin(t * math.pi) * 9 + rng.uniform(-1.8, 1.8)
        y = 132 + t * 122
        pts.append((x * S_, y * S_))
    for i in range(len(pts) - 1):
        wdt = int((4 + 15 * math.sin(i / len(pts) * math.pi) ** 0.7) * S_ * 0.62)
        col = (9, 6, 12, int(238 * alpha_t))
        d.line([pts[i], pts[i + 1]], fill=col, width=max(2, wdt))
    frame.alpha_composite(ls)
    return frame


def draw_spark(frame, style, f, S_):
    """bright yellow-white lightning brush near center, frames 4-9."""
    if f < 4 or f > 9:
        return frame
    op = {4: 0.55, 5: 0.95, 6: 1.0, 7: 0.85, 8: 0.5, 9: 0.22}[f]
    layer = Image.new('RGBA', frame.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    rng = random.Random(style['seed'] + 77)
    cx, cy = CX + 10, CY - 8
    pts = []
    for i in range(13):
        t = i / 12
        x = cx + math.sin(t * 2.6) * 13 + rng.uniform(-3, 3)
        y = cy - 44 + t * 92
        pts.append((x, y))
    for i in range(len(pts) - 1):
        wdt = int((2.0 + 5.0 * math.sin(i / len(pts) * math.pi)) * S_)
        d.line([(pts[i][0] * S_, pts[i][1] * S_), (pts[i + 1][0] * S_, pts[i + 1][1] * S_)],
               fill=(255, 248, 200, int(250 * op)), width=max(2, wdt))
    glow = layer.filter(ImageFilter.GaussianBlur(2.2 * S))
    glow.putalpha(glow.getchannel('A').point(lambda v: int(v * 0.6)))
    frame.alpha_composite(glow)
    frame.alpha_composite(layer)
    return frame


def build_frames(name):
    style = STYLES[name]
    layers = make_glyph_layers(style)
    ring = make_ring(style)
    parts = make_particles(style)
    frames = []
    for f in range(38):
        img = Image.new('RGBA', (W * S, H * S), (0, 0, 0, 0))
        # ring: in 2-8, peak 8-15, fade 16-26
        ring_a = 0.0
        if 2 <= f <= 26:
            if f <= 8:
                ring_a = {2: 0.12, 3: 0.30, 4: 0.46, 5: 0.62, 6: 0.80, 7: 0.92, 8: 1.0}[f]
            elif f <= 15:
                ring_a = 1.0
            else:
                ring_a = max(0.0, 1.0 - (f - 15) / 11.0) ** 1.1
        if ring_a > 0:
            sc = 0.62 + 0.38 * min(1.0, (f + 1) / 8.0)
            rot = (f - 2) * 1.8
            rw = int(ring.width * sc)
            rh = int(ring.height * sc)
            rimg = ring.resize((rw, rh), Image.LANCZOS).rotate(rot, resample=Image.BICUBIC)
            if ring_a < 0.999:
                rimg = rimg.copy()
                rimg.putalpha(rimg.getchannel('A').point(lambda v: int(v * ring_a)))
            img.alpha_composite(rimg, (int(CX * S - rimg.width // 2), int(CY * S - rimg.height // 2)))
        draw_slash(img, style, f, S)
        draw_spark(img, style, f, S)
        draw_splatter(img, parts, f, S)
        appear = [2, 5, 7, 10]
        if 1 <= f <= 30:
            for layer, cx, cy, idx in layers:
                start = appear[idx]
                t = f - start
                if t < 0:
                    continue
                if t < 1:
                    sc, op = 0.45, 0.55
                elif t < 2:
                    sc, op = 1.10, 1.0
                elif t < 3:
                    sc, op = 0.97, 1.0
                else:
                    sc, op = 1.0, 1.0
                if f >= 26:
                    op *= {26: 0.94, 27: 0.78, 28: 0.55, 29: 0.32, 30: 0.12}.get(f, 0.0)
                if f >= 15:
                    sc *= 1.0 + 0.006 * math.sin((f - 15) * 0.9)
                if op <= 0.01:
                    continue
                lw = max(1, int(layer.width * sc))
                lh = max(1, int(layer.height * sc))
                im2 = layer.resize((lw, lh), Image.LANCZOS)
                if op < 0.999:
                    im2 = im2.copy()
                    im2.putalpha(im2.getchannel('A').point(lambda v: int(v * op)))
                img.alpha_composite(im2, (int(cx - lw / 2), int(cy - lh / 2)))
        frames.append(img.resize((W, H), Image.LANCZOS))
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
        bbox = alpha.getbbox()
        if idx == 0:
            bbox = (0, 0, W, H)
        elif not bbox:
            bbox = (int(W / 2) - 1, int(H / 2) - 1, int(W / 2) + 1, int(H / 2) + 1)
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
        hx = (W / 2 - x0) / w
        hy = (H / 2 - y0) / h
        pxw = W / (2 * w)
        pyh = H / (2 * h)
        poly = [-pxw, -pyh, pxw, -pyh, pxw, pyh, -pxw, pyh]
        meta.append([f'assets/images/{image_num}.webp', filesize, px, py, w, h, 1, hx, hy, [], poly, 0, 0,
                     [-pxw, -pyh, W, w, h]])
    return atlas, meta, out_path


def apply_data():
    src_path = V891 / 'data_986.json'
    dst = V891 / 'data_987.json'
    P = json.load(open(src_path, encoding='utf-8'))['project']
    anims = P[3][1538][7]
    by_name = {a[0]: a for a in anims}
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
    dst.write_text(raw, encoding='utf-8')
    (SLIM / 'data.json').write_bytes(dst.read_bytes())
    print('written', dst, len(raw))


if __name__ == '__main__':
    if len(sys.argv) > 1 and sys.argv[1] == 'preview':
        os.makedirs('/tmp/vid', exist_ok=True)
        sel = [1, 3, 5, 7, 9, 11, 13, 16, 20, 24, 28, 30]
        rows = []
        names = sys.argv[2:] or [s[0] for s in SPECS]
        for name in names:
            frames = build_frames(name)
            row = []
            for f in sel:
                bg = Image.new('RGBA', (W, H), (24, 28, 50, 255))
                bg.alpha_composite(frames[f])
                bg.thumbnail((260, 238))
                row.append(bg)
            rows.append(row)
        tw, th = rows[0][0].size
        sheet = Image.new('RGBA', (len(sel) * tw, len(rows) * th), (10, 12, 20, 255))
        for r, row in enumerate(rows):
            for c, im in enumerate(row):
                sheet.alpha_composite(im, (c * tw, r * th))
        sheet.convert('RGB').save('/tmp/vid/anim_v7_selfdrawn_preview.png')
        print('preview saved')
    else:
        apply_data()
