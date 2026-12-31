#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.11.995 四个缺失特性动画按数据微调：背景取10%分位去除文字鬼影，并逐帧匹配原版背景-only亮度曲线（f6-13增强墨环/粒子、f20-29提前淡出）；淡出曲线按新背景重解。

原版 7 组印动画（奇灵/炎王/帝龙/狼王/修罗/阿波罗/宫主）里真实出现过这些字：
众、神、天、佑（阿波罗之印「众神天佑」）、炎、阳、太、古（炎王之印「炎阳太古」）、
身（狼王之印「吾身化剑」）。
本版改为：
1. 从对应原版帧（第 18 帧稳定段）按颜色/连通域抠出真实字形 RGBA（含原版渐变、暖边、
   残留墨点），在目标动画中直接复用原像素；
   - 众神之印「众神神佑」：众/神/神/佑 全部复用阿波罗之印真实字形；
   - 炎阳之印「炎阳焚天」：炎/阳 复用炎王之印、天 复用宫主之印真实字形；
   - 究极之印「究极真身」：身 复用狼王之印真实字形；
2. 原版没有的字（四象归元、焚、究极真）改用 OFL 毛笔字体 MaShanZheng 子集
   `trait_ink_font.ttf` 渲染，并按原版实测配色/渐变/暖色描边/硬投影/飞白边缘处理；
3. 背景仍用 v989 的中位数共用墨环底图；逐字出现与淡出节奏对齐原版实测
   （2/5/7/11 帧出现，26-30 帧淡出，38 帧/45fps）。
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
FONT = str(V891 / 'trait_ink_font.ttf')
SRC_DATA = V891 / 'data_995.json'
DST_DATA = V891 / 'data_996.json'
SPEED = 45

DONORS = ['奇灵之印', '炎王之印', '帝龙之印', '狼王之印', '修罗之印', '阿波罗之印', '宫主之印']
DONOR_BY = {a[0]: a for a in json.load(open(SRC_DATA, encoding='utf-8'))['project'][3][1538][7]}
DONOR_FRAME = 18

# 原版帧抠字区域：box=(x0,y0,x1,y1)，cut 用于排除相邻字/尾部重叠像素
SPRITE_SPECS = {
    ('阿波罗之印', '众'): dict(box=(82, 140, 133, 222)),
    ('阿波罗之印', '神'): dict(box=(133, 128, 180, 226)),
    ('阿波罗之印', '天'): dict(box=(179, 150, 272, 272), cut=lambda x, y: (x >= 244) & (y <= 218)),
    ('阿波罗之印', '佑'): dict(box=(242, 150, 302, 234), cut=lambda x, y: (x <= 256) & (y >= 211)),
    ('炎王之印', '炎'): dict(box=(88, 138, 153, 222)),
    ('炎王之印', '阳'): dict(box=(133, 128, 193, 226)),
    ('炎王之印', '太'): dict(box=(179, 148, 272, 272), cut=lambda x, y: (x >= 243) & (y <= 218)),
    ('炎王之印', '古'): dict(box=(243, 150, 306, 224), cut=lambda x, y: (y >= 214) & (x <= 270)),
    ('宫主之印', '天'): dict(box=(190, 140, 252, 236),
                               cut=lambda x, y: ((x >= 242) & (y <= 191)) | ((x >= 249) & (y >= 191))),
    ('狼王之印', '身'): dict(box=(128, 148, 171, 230)),
}
_SPRITES = {}
_BG_CACHE = {}

# 原版字形实测配色（kmeans 采样自对应原版帧）
PURPLE_GRAD = [(0.0, (180, 86, 198)), (0.44, (132, 50, 166)), (1.0, (78, 18, 104))]
PURPLE_RIM = (232, 104, 136)
PURPLE_GLOW = (172, 56, 128)
PURPLE_SHADOW = (20, 4, 24)

FIRE_GRAD = [(0.0, (255, 198, 96)), (0.30, (255, 126, 68)), (0.68, (226, 76, 44)), (1.0, (156, 40, 32))]
FIRE_RIM = (255, 228, 154)
FIRE_GLOW = (232, 96, 30)
FIRE_SHADOW = (40, 8, 6)

GOLD_GRAD = [(0.0, (255, 228, 58)), (0.38, (252, 170, 32)), (0.78, (222, 90, 24)), (1.0, (150, 34, 16))]
GOLD_RIM = (255, 240, 144)
GOLD_GLOW = (216, 112, 22)
GOLD_SHADOW = (34, 8, 4)

PINK_GRAD = [(0.0, (255, 178, 188)), (0.42, (248, 102, 122)), (0.78, (214, 62, 76)), (1.0, (140, 32, 50))]
PINK_RIM = (255, 222, 188)
PINK_GLOW = (230, 92, 102)
PINK_SHADOW = (38, 8, 14)

GRADE_BY_ANIM = {
    '四吸丸子': 'purple',
    '众神之印': 'purple',
    '炎阳之印': 'fire',
    '究极之印': 'gold',
}

# 每个特性的 4 个字槽：('sprite', donor, char) / ('sprite_scale', donor, char, (cx,cy,height))
# / ('font', char, ((cx,cy), height, max_w, grad, rim, glow, shadow, angle))
LAYER_SPECS = {
    '四吸丸子': [
        ('font', '四', ((107, 187), 56, 50, PURPLE_GRAD, PURPLE_RIM, PURPLE_GLOW, PURPLE_SHADOW, -5)),
        ('font', '象', ((163, 178), 74, 50, PURPLE_GRAD, PURPLE_RIM, PURPLE_GLOW, PURPLE_SHADOW, 2)),
        ('font', '归', ((226, 211), 100, 82, PURPLE_GRAD, PURPLE_RIM, PURPLE_GLOW, PURPLE_SHADOW, 2)),
        ('font', '元', ((274, 191), 56, 48, PURPLE_GRAD, PURPLE_RIM, PURPLE_GLOW, PURPLE_SHADOW, 5)),
    ],
    '众神之印': [
        ('sprite', '阿波罗之印', '众'),
        ('sprite', '阿波罗之印', '神'),
        ('sprite_scale', '阿波罗之印', '神', (222, 210, 104)),
        ('sprite', '阿波罗之印', '佑'),
    ],
    '炎阳之印': [
        ('sprite', '炎王之印', '炎'),
        ('sprite', '炎王之印', '阳'),
        ('font', '焚', ((226, 212), 104, 76, FIRE_GRAD, FIRE_RIM, FIRE_GLOW, FIRE_SHADOW, 3)),
        ('sprite_scale', '宫主之印', '天', (273, 191, 68), 'fire'),
    ],
    '究极之印': [
        ('font', '究', ((107, 186), 66, 50, GOLD_GRAD, GOLD_RIM, GOLD_GLOW, GOLD_SHADOW, -5)),
        ('font', '极', ((165, 179), 66, 58, GOLD_GRAD, GOLD_RIM, GOLD_GLOW, GOLD_SHADOW, -2)),
        ('font', '真', ((222, 212), 100, 78, PINK_GRAD, PINK_RIM, PINK_GLOW, PINK_SHADOW, 3)),
        ('sprite_scale', '狼王之印', '身', (277, 191, 68)),
    ],
}

SPECS = [
    ('四吸丸子', 3921000101),
    ('众神之印', 3921000111),
    ('炎阳之印', 3921000110),
    ('究极之印', 3921000112),
]

# 原版 7 组印实测入场编排（每个元素按帧给出：帧, 透明度, 缩放, dx, dy, 2x模糊半径）
# 首字 f2 淡入模糊、f3 清晰；第三字（最大字）f7 放大腾空半透明→f8 回落接近就位；
# 第二字 f9 半透明出现、f10 清晰；第四字 f10 出现、f11 清晰（f10 起顶部金焰出现）
# 按原版背景-only alpha 曲线（剔除各原版字形邻域后中位数，归一 f18）与当前 q10 背景曲线的比值
# 得到的逐帧背景透明度系数：f6-13 还原原版峰值墨环/粒子强度，f20-29 还原原版背景提前淡出
BG_GAIN = {
    6: 1.60, 7: 2.19, 8: 2.15, 9: 2.00, 10: 1.93, 11: 1.98, 12: 1.90,
    13: 2.00, 14: 1.74, 15: 1.68, 16: 1.64, 17: 1.58, 18: 1.50,
    19: 1.39, 20: 1.28, 21: 1.09, 22: 0.84, 23: 0.41, 24: 0.33,
    25: 0.33, 26: 0.35, 27: 0.36, 28: 0.30, 29: 0.23, 30: 0.0,
}

CHAR_ANIM = [
    [(2, 0.46, 1.00, 0, 0, 1.4), (3, 1.00, 1.00, 0, 0, 0.3), (4, 1.0, 1.0, 0, 0, 0.0)],
    [(9, 0.82, 1.00, 0, 0, 0.5), (10, 1.0, 1.0, 0, 0, 0.0)],
    [(7, 0.60, 1.42, 3, -30, 1.3), (8, 1.00, 1.10, 1, -8, 0.4),
     (9, 1.0, 1.00, 0, 0, 0.0)],
    [(10, 0.86, 1.00, 0, 0, 0.5), (11, 1.0, 1.0, 0, 0, 0.0)],
]
# 按原版 7 组印动画 f26-30 alpha 比例（83.2%/72.4%/33.5%/21.8%/0.3%）逐动画数值求解
FADE_BY_ANIM = {
    '四吸丸子': {26: 0.826, 27: 0.71, 28: 0.329, 29: 0.216, 30: 0.005},
    '众神之印': {26: 0.831, 27: 0.717, 28: 0.337, 29: 0.221, 30: 0.007},
    '炎阳之印': {26: 0.814, 27: 0.695, 28: 0.314, 29: 0.203, 30: 0.005},
    '究极之印': {26: 0.833, 27: 0.72, 28: 0.339, 29: 0.222, 30: 0.005},
}


def donor_array(name, fi):
    m = DONOR_BY[name][7][fi]
    im = Image.open(SLIM / m[0]).convert('RGBA')
    crop = im.crop((m[2], m[3], m[2] + m[4], m[3] + m[5]))
    canvas = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    canvas.alpha_composite(crop, (round(W / 2 - m[7] * m[4]), round(H / 2 - m[8] * m[5])))
    return np.asarray(canvas)


def core_mask(arr, s_min=115, v_min=55, a_min=100, min_area=250):
    rgb = arr[:, :, :3]
    a = arr[:, :, 3]
    hsv = cv2.cvtColor(rgb, cv2.COLOR_RGB2HSV)
    s, v = hsv[:, :, 1], hsv[:, :, 2]
    m = ((a > a_min) & (s > s_min) & (v > v_min)).astype(np.uint8) * 255
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
    n, lab, stats, _ = cv2.connectedComponentsWithStats(m, 8)
    out = np.zeros_like(m)
    for i in range(1, n):
        if stats[i, cv2.CC_STAT_AREA] >= min_area:
            out[lab == i] = 255
    return out


def extract_sprite(donor, ch):
    key = (donor, ch)
    if key in _SPRITES:
        return _SPRITES[key]
    spec = SPRITE_SPECS[key]
    arr = donor_array(donor, DONOR_FRAME)
    core = core_mask(arr)
    x0, y0, x1, y1 = spec['box']
    reg = np.zeros_like(core)
    reg[y0:y1, x0:x1] = core[y0:y1, x0:x1]
    cut = spec.get('cut')
    if cut is not None:
        yy, xx = np.mgrid[0:H, 0:W]
        reg[cut(xx, yy)] = 0
    n, lab, stats, _ = cv2.connectedComponentsWithStats(reg, 8)
    clean = np.zeros_like(reg)
    for i in range(1, n):
        if stats[i, cv2.CC_STAT_AREA] >= 60:
            clean[lab == i] = 255
    # 保留字形本体 + 邻近 3px 内的柔光/暖边像素
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7))
    keep = (cv2.dilate(clean, k) > 0) & (arr[:, :, 3] > 12)
    yy, xx = np.mgrid[0:H, 0:W]
    keep &= (xx >= x0) & (xx < x1) & (yy >= y0) & (yy < y1)
    if cut is not None:
        keep &= ~cut(xx, yy)
    ys, xs = np.where(keep)
    bx0, by0, bx1, by1 = xs.min(), ys.min(), xs.max() + 1, ys.max() + 1
    sub = np.zeros((by1 - by0, bx1 - bx0, 4), np.uint8)
    sub_keep = keep[by0:by1, bx0:bx1]
    sub[sub_keep] = arr[by0:by1, bx0:bx1][sub_keep]
    res = (Image.fromarray(sub, 'RGBA'), (int(bx0), int(by0)))
    _SPRITES[key] = res
    return res


def grade_background(arr, kind):
    """把七个原版动画中位数里残留的多色杂色统一到目标特性色系。"""
    if kind not in ('purple', 'fire', 'gold'):
        return Image.fromarray(arr, 'RGBA')
    out = arr.copy()
    hsv = cv2.cvtColor(np.uint8(np.clip(out[:, :, :3], 0, 255)), cv2.COLOR_RGB2HSV).astype(np.float32)
    h, s, v = hsv[:, :, 0], hsv[:, :, 1], hsv[:, :, 2]
    colored = (out[:, :, 3] > 18) & (s > 18) & (v > 35) & (h > 14) & (h < 132)
    # 亮金/米白火焰纹章在 7 个原版动画中始终是暖金色，不随目标色系改为紫/其他色
    warm = (out[:, :, 3] > 18) & (v > 145) & (h >= 10) & (h <= 48) & (s < 185)
    colored &= ~warm
    if kind == 'purple':
        mask = colored & (h > 14) & (h < 132)
        h[mask] = 150.0 - (h[mask] - 14.0) / 118.0 * 18.0
        s[mask] = np.clip(np.maximum(s[mask] * 1.22, 78), 0, 255)
        # 暗部橙红墨渍也并入紫红系，使背景色相分布接近阿波罗之印（保留亮部珊瑚红点）
        lr = colored & (h < 14) & (v < 150)
        h[lr] = 158.0 + (h[lr] / 14.0) * 14.0
        s[lr] = np.clip(np.maximum(s[lr] * 1.22, 86), 0, 255)
    elif kind == 'fire':
        mask = colored & (h > 34) & (h < 172)
        h[mask] = 8.0 + (h[mask] - 34.0) / 138.0 * 16.0
        s[mask] = np.clip(np.maximum(s[mask] * 1.16, 82), 0, 255)
    else:
        mask = colored & (h > 34) & (h < 172)
        h[mask] = 14.0 + (h[mask] - 34.0) / 138.0 * 14.0
        s[mask] = np.clip(np.maximum(s[mask] * 1.16, 82), 0, 255)
    hsv[:, :, 0], hsv[:, :, 1] = h, s
    out[:, :, :3] = cv2.cvtColor(np.uint8(np.clip(hsv, 0, 255)), cv2.COLOR_HSV2RGB)
    return Image.fromarray(out, 'RGBA')


def grade_sprite(img, kind):
    """把复用字形的暖金色系（如宫主之印「天」）向目标色系（炎王火橙）迁移。"""
    out = np.asarray(img, dtype=np.uint8).copy()
    hsv = cv2.cvtColor(out[:, :, :3], cv2.COLOR_RGB2HSV).astype(np.float32)
    h, s, v = hsv[:, :, 0], hsv[:, :, 1], hsv[:, :, 2]
    m = (out[:, :, 3] > 12) & (s > 30) & (v > 45) & (h >= 10) & (h <= 75)
    if kind == 'fire':
        # 宫主天（金黄 h≈25-35）→ 炎王火橙（h≈4-16），保留亮部与墨渍
        h[m] = 4.0 + (h[m] - 10.0) / 65.0 * 15.0
        s[m] = np.clip(s[m] * 1.10, 0, 255)
        v[m] = np.clip(v[m] * 1.04, 0, 255)
    hsv[:, :, 0], hsv[:, :, 1], hsv[:, :, 2] = h, s, v
    out[:, :, :3] = cv2.cvtColor(np.uint8(np.clip(hsv, 0, 255)), cv2.COLOR_HSV2RGB)
    return Image.fromarray(out, 'RGBA')


def common_background(fi, grade):
    key = (fi, grade)
    if key in _BG_CACHE:
        return _BG_CACHE[key]
    arrs = np.stack([donor_array(n, fi) for n in DONORS]).astype(np.float32)
    # 10% 分位：七组印字形各异，低分位可剔除中位数残留的文字鬼影，保留共用墨环/粒子
    med = np.percentile(arrs, 10, axis=0)
    std = arrs.std(axis=0)
    rgb_std = std[:, :, :3].max(axis=2)
    alpha_std = std[:, :, 3]
    stable = np.clip(1.0 - (rgb_std - 18.0) / 70.0, 0.0, 1.0) * \
             np.clip(1.0 - (alpha_std - 18.0) / 95.0, 0.0, 1.0)
    factor = 0.95 * (0.63 + 0.37 * stable)
    med[:, :, 3] = np.clip(med[:, :, 3] * factor, 0, 255)
    # 七组印动画共用的金白火焰纹章（f6-12 顶部）恢复原版不透明度
    mh = cv2.cvtColor(np.uint8(np.clip(med[:, :, :3], 0, 255)), cv2.COLOR_RGB2HSV)
    hm, sm, vm = mh[:, :, 0], mh[:, :, 1], mh[:, :, 2]
    warm = ((med[:, :, 3] > 14) & (vm > 130) & (hm >= 10) & (hm <= 48) & (sm < 195)).astype(np.uint8)
    warm = cv2.dilate(warm, np.ones((3, 3), np.uint8)) > 0
    med[:, :, 3] = np.where(warm, np.clip(med[:, :, 3] * 1.85, 0, 255), med[:, :, 3])
    img = grade_background(np.uint8(np.clip(med, 0, 255)), grade)
    _BG_CACHE[key] = img
    return img


def font_mask(ch, height, max_w=None, bold=0.5, seed=0, compress=0.92, angle=0.0):
    px_h = int(height * S)
    fs = int(px_h * 1.35)
    ft = ImageFont.truetype(FONT, fs)
    canvas = Image.new('L', (fs * 3, fs * 3), 0)
    d = ImageDraw.Draw(canvas)
    d.text((fs // 2, fs // 2), ch, font=ft, fill=255)
    im = canvas.crop(canvas.getbbox())
    natural_h = int(height * S)
    nw = max(1, int(im.width * natural_h / im.height * compress))
    if max_w and nw > max_w * S:
        # 保持字高，横向收窄以贴合原版窄长毛笔字形
        nw = int(max_w * S)
    im = im.resize((nw, natural_h), Image.LANCZOS)
    if abs(angle) > 0.01:
        im = im.rotate(angle, resample=Image.BICUBIC, expand=True)
    m = im
    if bold >= 0.8:
        # 更粗的毛笔笔锋，贴近原版厚笔画
        m = m.filter(ImageFilter.MaxFilter(7))
    elif bold >= 0.4:
        m = m.filter(ImageFilter.MaxFilter(3))
    w, h = m.size
    a = np.asarray(m, dtype=np.float32) / 255.0
    er = np.asarray(m.filter(ImageFilter.MinFilter(5)), dtype=np.float32) / 255.0
    edge = np.clip(a - er, 0, 1)
    rng = np.random.default_rng((ord(ch) * 977 + seed * 131 + h) & 0xFFFF)
    n1 = rng.random((h, w)).astype(np.float32)
    n1 = np.asarray(Image.fromarray(np.uint8(n1 * 255)).filter(
        ImageFilter.GaussianBlur(0.45 * S)), dtype=np.float32) / 255.0
    n2 = rng.random((max(1, h // 6), max(1, w // 5))).astype(np.float32)
    n2 = np.asarray(Image.fromarray(np.uint8(n2 * 255)).resize((w, h), Image.BICUBIC),
                    dtype=np.float32) / 255.0
    rough = np.clip((n1 * 0.6 + n2 * 0.55 - 0.34) * 1.8, 0.0, 1.25)
    a2 = er + edge * rough
    a2 = np.clip((a2 - 0.36) * 2.8 + 0.36, 0.0, 1.0)
    # 笔画内部纵向干刷飞白暗纹（低频拉长噪声，只轻削实心区域）
    st = rng.random((max(1, h // 22), max(1, w // 5))).astype(np.float32)
    st = np.asarray(Image.fromarray(np.uint8(st * 255)).resize((w, h), Image.BICUBIC),
                    dtype=np.float32) / 255.0
    streak = np.clip((st - 0.40) * 1.9, 0.0, 1.0)
    a2 = a2 * (1.0 - 0.06 * streak * er)
    return Image.fromarray(np.uint8(a2 * 255), 'L')


def style_font_glyph(mask, grad_stops, rim, glow, shadow, seed=0):
    w, h = mask.size
    arr = np.asarray(mask, dtype=np.float32) / 255.0
    yy = np.linspace(0, 1, h, dtype=np.float32)
    ts = [t for t, _ in grad_stops]
    cs = np.array([c for _, c in grad_stops], np.float32)
    fill = np.zeros((h, 3), np.float32)
    for k in range(3):
        fill[:, k] = np.interp(yy, ts, cs[:, k])
    rgb = np.repeat(fill[:, None, :], w, axis=1)
    xx = np.linspace(1.0, 0.88, w, dtype=np.float32)[None, :, None]
    rgb = rgb * (0.87 + 0.13 * xx) * (1.10 - 0.16 * yy[:, None, None])
    rng = np.random.default_rng(seed)
    t1 = rng.random((max(1, h // 16), max(1, w // 12))).astype(np.float32)
    t1 = np.asarray(Image.fromarray(np.uint8(t1 * 255)).resize((w, h), Image.BICUBIC),
                    dtype=np.float32) / 255.0
    t2 = rng.random((max(1, h // 5), max(1, w // 4))).astype(np.float32)
    t2 = np.asarray(Image.fromarray(np.uint8(t2 * 255)).resize((w, h), Image.BICUBIC),
                    dtype=np.float32) / 255.0
    rgb *= (0.84 + 0.20 * t1 + 0.08 * t2)[:, :, None]

    out = Image.new('RGBA', (w + 20, h + 20), (0, 0, 0, 0))
    pad = 10
    m_full = Image.new('L', (w + 20, h + 20), 0)
    m_full.paste(mask, (pad, pad))

    glw = m_full.filter(ImageFilter.GaussianBlur(1.8 * S))
    gl = Image.new('RGBA', m_full.size, glow + (0,))
    gl.putalpha(glw.point(lambda v: int(v * 0.36)))
    out.alpha_composite(gl)

    # 深色外轮廓：把整字从背景与墨渍中分离出来，整体更重更清晰
    ol_m = m_full.filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.GaussianBlur(0.3 * S))
    oll = Image.new('RGBA', m_full.size, shadow + (0,))
    oll.putalpha(ol_m.point(lambda v: int(v * 0.78)))
    out.alpha_composite(oll, (int(0.5 * S), int(0.7 * S)))

    sh = m_full.filter(ImageFilter.GaussianBlur(0.3 * S))
    shl = Image.new('RGBA', m_full.size, shadow + (0,))
    shl.putalpha(sh.point(lambda v: int(v * 0.72)))
    out.alpha_composite(shl, (int(1.5 * S), int(2.0 * S)))

    rim_m = m_full.filter(ImageFilter.MaxFilter(7)).filter(ImageFilter.GaussianBlur(0.30 * S))
    rim_shift = ImageChops.offset(rim_m, int(0.4 * S), int(0.7 * S))
    rn = rng.random((max(1, (h + 20) // 10), max(1, (w + 20) // 8))).astype(np.float32)
    rn = np.asarray(Image.fromarray(np.uint8(rn * 255)).resize(m_full.size, Image.BICUBIC).filter(
        ImageFilter.GaussianBlur(0.5 * S)), dtype=np.float32) / 255.0
    ra = np.asarray(rim_shift, dtype=np.float32) / 255.0 * np.clip(0.45 + 0.75 * rn, 0, 1.0)
    rl = Image.new('RGBA', m_full.size, rim + (0,))
    rl.putalpha(Image.fromarray(np.uint8(np.clip(ra * 1.08, 0, 1) * 255)))
    out.alpha_composite(rl)

    rgba = np.dstack([np.uint8(np.clip(rgb, 0, 255)), np.uint8(arr * 255)])
    out.alpha_composite(Image.fromarray(rgba, 'RGBA'), (pad, pad))

    # 下右侧内暗边，增加原版手写字的厚度感
    dark_in = ImageChops.subtract(m_full, ImageChops.offset(m_full, -int(0.7 * S), -int(0.9 * S)))
    da = np.asarray(dark_in.filter(ImageFilter.GaussianBlur(0.3 * S)), dtype=np.float32) / 255.0
    dl = Image.new('RGBA', m_full.size, shadow + (0,))
    dl.putalpha(Image.fromarray(np.uint8(np.clip(da * 0.58, 0, 1) * 255)))
    out.alpha_composite(dl)

    inner = ImageChops.subtract(m_full, ImageChops.offset(m_full, int(0.8 * S), int(1.0 * S)))
    ia = np.asarray(inner.filter(ImageFilter.GaussianBlur(0.35 * S)), dtype=np.float32) / 255.0
    hi_rgb = np.clip(cs[0] * 1.2 + 36, 0, 255)
    hi_l = Image.new('RGBA', m_full.size, tuple(int(v) for v in hi_rgb) + (0,))
    hi_l.putalpha(Image.fromarray(np.uint8(np.clip(ia * 0.46, 0, 1) * 255)))
    out.alpha_composite(hi_l)
    return out


def heavy_sprite(img):
    """原版复用字形整体加重：提高不透明度与饱和度，并加统一深色投影/外轮廓。"""
    arr = np.asarray(img, dtype=np.float32).copy()
    hsv = cv2.cvtColor(arr[:, :, :3].astype(np.uint8), cv2.COLOR_RGB2HSV).astype(np.float32)
    hsv[:, :, 1] = np.clip(hsv[:, :, 1] * 1.12, 0, 255)
    hsv[:, :, 2] = np.clip(hsv[:, :, 2] * 1.02, 0, 255)
    arr[:, :, :3] = cv2.cvtColor(np.uint8(hsv), cv2.COLOR_HSV2RGB)
    arr[:, :, 3] = np.clip(arr[:, :, 3] * 1.12, 0, 255)
    src = Image.fromarray(np.uint8(np.clip(arr, 0, 255)), 'RGBA')
    pad = 12
    out = Image.new('RGBA', (src.width + pad * 2, src.height + pad * 2), (0, 0, 0, 0))
    am = src.getchannel('A')
    # 深色外轮廓 + 右下投影
    outline = Image.new('L', out.size, 0)
    outline.paste(am.filter(ImageFilter.MaxFilter(7)).filter(ImageFilter.GaussianBlur(0.4)), (pad, pad))
    ol = Image.new('RGBA', out.size, (22, 8, 22, 0))
    ol.putalpha(outline.point(lambda v: int(v * 0.72)))
    out.alpha_composite(ol, (int(0.4 * S), int(0.6 * S)))
    shadow = Image.new('L', out.size, 0)
    shadow.paste(am.filter(ImageFilter.GaussianBlur(0.45 * S)), (pad, pad))
    shl = Image.new('RGBA', out.size, (18, 6, 18, 0))
    shl.putalpha(shadow.point(lambda v: int(v * 0.62)))
    out.alpha_composite(shl, (int(1.4 * S), int(1.9 * S)))
    out.alpha_composite(src, (pad, pad))
    return out


def materialize_layers(name):
    """把配置转成 2x 分辨率的最终字形图层 [(img, cx, cy), ...]。"""
    layers = []
    for item in LAYER_SPECS[name]:
        kind = item[0]
        if kind == 'sprite':
            _, donor, ch = item
            sp, (sx, sy) = extract_sprite(donor, ch)
            # 先在 1x 做统一加重（含 12px 对称留白），再放大到 2x
            sp = heavy_sprite(sp)
            img = sp.resize((sp.width * S, sp.height * S), Image.LANCZOS)
            layers.append((img, sx + sp.width / 2.0 - 12, sy + sp.height / 2.0 - 12))
        elif kind == 'sprite_scale':
            _, donor, ch, (cx, cy, th), *rest = item
            grade = rest[0] if rest else None
            sp, _ = extract_sprite(donor, ch)
            if grade:
                sp = grade_sprite(sp, grade)
            # 目标字高按自然尺寸换算（预留 heavy_sprite 的 24px 留白）
            sc = th / sp.height
            sp = heavy_sprite(sp)
            img = sp.resize((max(1, int(sp.width * sc * S)), max(1, int(sp.height * sc * S))), Image.LANCZOS)
            if sc > 1.05:
                img = img.filter(ImageFilter.UnsharpMask(radius=1.4, percent=62, threshold=2))
            layers.append((img, cx, cy))
        else:
            _, ch, ((cx, cy), th, mw, grad, rim, glow, shadow, angle) = item
            m = font_mask(ch, th, max_w=mw, bold=0.8, seed=ord(ch), angle=angle)
            img = style_font_glyph(m, grad, rim, glow, shadow, seed=ord(ch))
            layers.append((img, cx, cy))
    return layers


def soft_layer(im, radius):
    """预乘 alpha 的高斯模糊，模拟原版难度入场的动态模糊且避免透明边缘发黑。"""
    if radius <= 0.05:
        return im
    arr = np.asarray(im).astype(np.float32)
    a = arr[:, :, 3:4] / 255.0
    pm = Image.fromarray(np.uint8(np.clip(arr[:, :, :3] * a, 0, 255))).filter(
        ImageFilter.GaussianBlur(radius))
    am = Image.fromarray(np.uint8(arr[:, :, 3])).filter(ImageFilter.GaussianBlur(radius))
    pm2 = np.asarray(pm).astype(np.float32)
    a2 = np.asarray(am).astype(np.float32) / 255.0
    rgb = np.where(a2[:, :, None] > 1e-3, pm2 / np.maximum(a2[:, :, None], 1e-3), arr[:, :, :3])
    out = np.dstack([np.clip(rgb, 0, 255), np.clip(a2 * 255, 0, 255)]).astype(np.uint8)
    return Image.fromarray(out, 'RGBA')


def build_frames(name):
    grade = GRADE_BY_ANIM[name]
    layers = materialize_layers(name)
    fade = FADE_BY_ANIM[name]
    frames = []
    for fi in range(38):
        bg = common_background(fi, grade).resize((W * S, H * S), Image.LANCZOS)
        gain = BG_GAIN.get(fi, 1.0)
        if gain <= 0:
            bg = Image.new('RGBA', bg.size, (0, 0, 0, 0))
        elif abs(gain - 1.0) > 1e-3:
            bg.putalpha(bg.getchannel('A').point(lambda v: min(255, int(round(v * gain)))))
        frame = bg
        for i, (layer, cx, cy) in enumerate(layers):
            state = None
            for st in CHAR_ANIM[i]:
                if fi >= st[0]:
                    state = st
            if state is None:
                continue
            _, opacity, scale, dx, dy, blur = state
            if fi >= 26:
                opacity *= fade.get(fi, 0.0)
            if opacity < 0.002:
                continue
            lw = max(1, int(round(layer.width * scale)))
            lh = max(1, int(round(layer.height * scale)))
            sprite = layer.resize((lw, lh), Image.LANCZOS)
            if blur > 0.05:
                sprite = soft_layer(sprite, blur)
            if opacity < 0.999:
                sprite = sprite.copy()
                sprite.putalpha(sprite.getchannel('A').point(lambda v: int(v * opacity)))
            frame.alpha_composite(sprite, (int((cx + dx) * S - lw / 2), int((cy + dy) * S - lh / 2)))
        frames.append(frame.resize((W, H), Image.LANCZOS))
    return frames


def pack_atlas(frames, image_num):
    items = []
    for idx, im in enumerate(frames):
        # 第30帧与原版一样保留极淡残影（alpha 1-5），其余帧维持阈值去噪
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
    out = '/tmp/v994_preview.jpg'
    sheet.save(out, quality=92)
    print(out)
    for name, _, f16 in rows:
        p = f'/tmp/v994_{name}_f16.png'
        bg = Image.new('RGBA', (W, H), (18, 22, 34, 255))
        bg.alpha_composite(f16)
        bg.convert('RGB').save(p)
        print(p)


if __name__ == '__main__':
    if len(sys.argv) > 1 and sys.argv[1] == 'preview':
        preview(sys.argv[2:] or [s[0] for s in SPECS])
    else:
        apply_data()
