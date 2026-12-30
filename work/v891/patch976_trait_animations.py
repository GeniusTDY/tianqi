#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.11.976：为 v961/v962 新增且会播触发动画的特性制作正确的「特性发动」动画。

背景：v961/v962 时 12 个新增特性全部克隆了「灵锋之噬」的旧动画帧，
该动画是旧属性提升模板，画面上写死「属性+1级」，导致帝龙之印（免疫异常）、
修罗之印（回血）、宫主之印（属性锁定）等触发时显示错误的「属性+1级」。

本补丁为实际会在战斗中播放触发动画的 10 个新增特性各生成一套 16 帧 WebP
动画（415×380 透明画布，紫色「特性发动」+ 粉色正确效果短语，4×4 雪碧图），
替换对象 1538 中同名动画的帧列表；原「灵锋之噬」及其它老特性动画保持不动。
"""
import json
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import math

ROOT = Path('/workspace/work')
V891 = ROOT / 'v891'
SLIM = ROOT / 'slim' / 'assets' / 'www'
IMG_DIR = SLIM / 'assets' / 'images'
SRC = V891 / 'data_975.json'
DST = V891 / 'data_976.json'

FONT = SLIM / 'assets' / 'fonts' / 'da8be5f7.ttf'
W, H = 415, 380
COLS, ROWS = 4, 4
N_FRAMES = 16
SPEED = 25
DURATION = 2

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


def fit_font_size(text, base_size, max_width):
    size = base_size
    while size > 24:
        f = ImageFont.truetype(str(FONT), size)
        b = f.getbbox(text)
        if (b[2] - b[0]) <= max_width:
            return size
        size -= 2
    return size


def render_base(title, sub):
    S = 3
    w, h = W * S, H * S
    tf = ImageFont.truetype(str(FONT), int(58 * S))
    sub_size = fit_font_size(sub, 46, 340)
    sf = ImageFont.truetype(str(FONT), int(sub_size * S))
    tcy = int(h * 0.34)
    scy = int(h * 0.60)
    base = Image.new('RGBA', (w, h), (0, 0, 0, 0))

    # 外发光
    for text, font, cy, col in ((title, tf, tcy, (255, 70, 255)),
                                (sub, sf, scy, (255, 60, 220))):
        m = Image.new('L', (w, h), 0)
        d = ImageDraw.Draw(m)
        d.text((w // 2, cy), text, font=font, fill=255, anchor='mm',
               stroke_width=3 * S, stroke_fill=255)
        g = Image.new('RGBA', (w, h), col + (0,))
        g.putalpha(m)
        base.alpha_composite(g.filter(ImageFilter.GaussianBlur(11 * S)))
        g2 = Image.new('RGBA', (w, h), col + (0,))
        g2.putalpha(m)
        base.alpha_composite(g2.filter(ImageFilter.GaussianBlur(4 * S)))

    # 深紫描边 + 粉白渐变填充
    for text, font, cy, c_top, c_bot in (
            (title, tf, tcy, (255, 250, 255), (255, 150, 246)),
            (sub, sf, scy, (255, 248, 255), (255, 115, 222))):
        d = ImageDraw.Draw(base)
        d.text((w // 2, cy), text, font=font, fill=(48, 8, 78, 255),
               anchor='mm', stroke_width=4 * S, stroke_fill=(48, 8, 78, 255))
        m = Image.new('L', (w, h), 0)
        md = ImageDraw.Draw(m)
        md.text((w // 2, cy), text, font=font, fill=255, anchor='mm')
        grad = Image.new('RGBA', (w, h), (0, 0, 0, 0))
        gd = ImageDraw.Draw(grad)
        bbox = m.getbbox()
        top, bot = bbox[1], bbox[3]
        for yy in range(top, bot + 1):
            t = (yy - top) / max(1, bot - top)
            c = tuple(int(c_top[i] * (1 - t) + c_bot[i] * t) for i in range(3))
            gd.line([(0, yy), (w, yy)], fill=c + (255,))
        grad.putalpha(m)
        base.alpha_composite(grad)
    return base.resize((W, H), Image.LANCZOS)


def make_frames(title, sub):
    base = render_base(title, sub)
    bg = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    bd = ImageDraw.Draw(bg)
    bd.ellipse([70, 60, 345, 300], fill=(150, 35, 255, 90))
    bd.ellipse([120, 110, 295, 250], fill=(255, 80, 230, 70))
    bg = bg.filter(ImageFilter.GaussianBlur(28))
    frames = []
    for i in range(N_FRAMES):
        t = i / (N_FRAMES - 1)
        env = min(1.0, t / 0.18, (1 - t) / 0.18)
        env = max(0.0, min(1.0, env))
        p = min(1.0, t / 0.30)
        c1 = 1.70158
        c3 = c1 + 1
        scale = 0.82 + 0.18 * (1 + c3 * (p - 1) ** 3 + c1 * (p - 1) ** 2)
        dy = int((1 - p) * 14)
        canvas = Image.new('RGBA', (W, H), (0, 0, 0, 0))
        # 背景光晕
        r, g, b, a = bg.split()
        fac = env * (0.65 + 0.35 * math.sin(t * math.pi))
        a = a.point(lambda v: int(v * fac))
        canvas.alpha_composite(Image.merge('RGBA', (r, g, b, a)))
        # 文字层（缩放 + 淡入淡出）
        lay = base
        if abs(scale - 1) > 0.005:
            nw, nh = max(1, int(W * scale)), max(1, int(H * scale))
            lay = base.resize((nw, nh), Image.LANCZOS)
            tmp = Image.new('RGBA', (W, H), (0, 0, 0, 0))
            tmp.alpha_composite(lay, ((W - nw) // 2, (H - nh) // 2 - dy))
            lay = tmp
        elif dy:
            tmp = Image.new('RGBA', (W, H), (0, 0, 0, 0))
            tmp.alpha_composite(lay, (0, -dy))
            lay = tmp
        r, g, b, a = lay.split()
        a = a.point(lambda v: int(v * env))
        canvas.alpha_composite(Image.merge('RGBA', (r, g, b, a)))
        # 光点
        d = ImageDraw.Draw(canvas)
        for k in range(9):
            ang = k * 2.399 + t * 2.5
            rad = 115 + 38 * math.sin(k * 1.7 + t * 2)
            px = W // 2 + math.cos(ang) * rad
            py = H * 0.44 + math.sin(ang * 1.3) * rad * 0.72
            rr = 1.6 + 1.2 * math.sin(t * 9 + k * 1.4)
            if rr > 0.4:
                alpha = int(190 * env * min(1, rr / 1.2))
                d.ellipse([px - rr, py - rr, px + rr, py + rr],
                          fill=(255, 225, 255, alpha))
        frames.append(canvas)
    return frames


def main():
    P = json.load(open(SRC, encoding='utf-8'))['project']
    anim_obj = P[3][1538]
    anim_map = {a[0]: a for a in anim_obj[7] if isinstance(a, list) and a}

    for name, sub, img_id in SPECS:
        assert name in anim_map, name
        img_name = f'{img_id}.webp'
        assert img_name not in json.dumps(P, ensure_ascii=False), img_name
        frames = make_frames('特性发动', sub)
        sheet = Image.new('RGBA', (COLS * W, ROWS * H), (0, 0, 0, 0))
        for i, fr in enumerate(frames):
            sheet.alpha_composite(fr, ((i % COLS) * W, (i // COLS) * H))
        out = IMG_DIR / img_name
        sheet.save(out, 'WEBP', quality=78, method=4)
        size = out.stat().st_size

        frame_list = []
        for i in range(N_FRAMES):
            frame_list.append([
                f'assets/images/{img_name}', size,
                (i % COLS) * W, (i // COLS) * H, W, H,
                DURATION, 0.5, 0.5, [],
                [-0.5, -0.5, 0.5, -0.5, 0.5, 0.5, -0.5, 0.5],
                0, 0, [-0.5, -0.5, 415, 415, 380]
            ])
        anim = anim_map[name]
        anim[1] = SPEED
        anim[2] = False
        anim[3] = 1
        anim[4] = 0
        anim[5] = False
        anim[7] = frame_list
        print(name, sub, img_name, size, 'frames', len(frame_list))

    with open(DST, 'w', encoding='utf-8') as f:
        json.dump({'project': P}, f, ensure_ascii=False, separators=(',', ':'))
    (SLIM / 'data.json').write_bytes(DST.read_bytes())
    print('ok data_976 size', DST.stat().st_size)


if __name__ == '__main__':
    main()
