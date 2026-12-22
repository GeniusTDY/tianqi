#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把 v10 三帧按实机实测变换贴回 starplate3.png，生成实机比例模拟对比。"""
import os, shutil
import cv2
import numpy as np
from PIL import Image

SHOT = '/workspace/work/starplate3.png'
OUTDIR = '/workspace/work/starplate_v14'
FINAL = '/tmp/star_edit/final14'
BACKUP = '/tmp/star_edit/backup'
os.makedirs(OUTDIR, exist_ok=True)

# 实测变换（模板匹配分 0.9861）
OX, OY, S = 296, 592, 0.88
EXT = 26
ERASE = [288, 585, 428, 700]
BOX = (250, 552, 470, 724)
Z = 5

FONT_T = '/usr/share/fonts/opentype/noto-cjk-otf/NotoSansCJKsc-Bold.otf'

def load_rgba(path):
    return Image.open(path).convert('RGBA')

def paste(base_rgb, layer_pil, x, y):
    base = Image.fromarray(base_rgb).convert('RGBA')
    base.alpha_composite(layer_pil, (int(round(x)), int(round(y))))
    return np.array(base.convert('RGB'))

def scaled(path):
    im = load_rgba(path)
    w, h = im.size
    nw, nh = max(1, int(round(w*S))), max(1, int(round(h*S)))
    return im.resize((nw, nh), Image.LANCZOS)

# ---------- 0. 复核原始禁用帧在截图中的模板匹配 ----------
shot_bgr = cv2.imread(SHOT)
orig_dis = cv2.imread(os.path.join(BACKUP, '2672359188.webp'), cv2.IMREAD_UNCHANGED)
best = None
for s in np.linspace(0.80, 0.96, 33):
    w = int(round(orig_dis.shape[1]*s)); h = int(round(orig_dis.shape[0]*s))
    t = cv2.resize(orig_dis, (w, h), interpolation=cv2.INTER_AREA)
    if t.shape[2] == 4:
        # 用 alpha 做 mask 的模板匹配
        res = cv2.matchTemplate(shot_bgr, t[..., :3], cv2.TM_CCORR_NORMED, mask=t[..., 3])
    else:
        res = cv2.matchTemplate(shot_bgr, t, cv2.TM_CCOEFF_NORMED)
    _, mx, _, ml = cv2.minMaxLoc(res)
    if best is None or mx > best[0]:
        best = (mx, ml, (w, h), s)
print('template best score=%.4f loc=%s size=%s scale=%.3f' % best)

# ---------- 1. 底图：向下扩白 + 擦除旧图标 ----------
shot = Image.open(SHOT).convert('RGB')
W, H = shot.size
canvas = Image.new('RGB', (W, H+EXT), (255, 255, 255))
canvas.paste(shot, (0, 0))
base = np.array(canvas)
x1, y1, x2, y2 = ERASE
base[y1:y2, x1:x2] = 255

# ---------- 2. 贴禁用帧（当前游戏就是禁用灰帧） ----------
dis = scaled(os.path.join(FINAL, '2672359188.webp'))
mock_dis = paste(base, dis, OX, OY)
Image.fromarray(mock_dis).save(os.path.join(OUTDIR, 'game_mock_full_disabled.png'))

# ---------- 3. 贴普通金帧 ----------
nor = scaled(os.path.join(FINAL, '3168340070.webp'))
mock_nor = paste(base, nor, OX, OY)
Image.fromarray(mock_nor).save(os.path.join(OUTDIR, 'game_mock_full_normal.png'))

# ---------- 4. 裁切放大对比：左=当前实机截图，右=v10 禁用模拟 ----------
from PIL import ImageDraw, ImageFont
x0, y0, x1b, y1b = BOX
left = np.array(shot.crop((x0, y0, x1b, min(y1b, H))))  # 原图不扩
# 左侧若裁到扩展区，用白补齐
lw = x1b-x0; lh = y1b-y0
left_canvas = Image.new('RGB', (lw, lh), (255,255,255))
left_canvas.paste(shot.crop((x0, y0, x1b, min(y1b, H))), (0,0))
right = Image.fromarray(mock_dis).crop(BOX)

cw, ch = lw*Z, lh*Z
gap = 28
title_h = 64
comp = Image.new('RGB', (cw*2+gap*3, ch+title_h+gap*2), (30, 34, 46))
d = ImageDraw.Draw(comp)
f_title = ImageFont.truetype(FONT_T, 30)
f_sub = ImageFont.truetype('/usr/share/fonts/opentype/noto-cjk-otf/NotoSansCJKsc-Regular.otf', 20)
d.text((gap, 14), '当前线上（实机截图）', font=f_title, fill=(235, 220, 170))
d.text((gap*2+cw, 14), 'v14 质感打磨后（实机比例 0.88× 模拟）', font=f_title, fill=(255, 214, 120))

lz = left_canvas.resize((cw, ch), Image.NEAREST)
rz = right.resize((cw, ch), Image.NEAREST)
comp.paste(lz, (gap, title_h))
comp.paste(rz, (gap*2+cw, title_h))
# 分隔线
d.line([(gap*2+cw-gap//2, title_h), (gap*2+cw-gap//2, title_h+ch)], fill=(90,96,116), width=2)
comp.save(os.path.join(OUTDIR, 'game_mock_compare.png'))

# ---------- 5. 普通金帧单图裁切放大 ----------
nor_crop = Image.fromarray(mock_nor).crop(BOX).resize((cw, ch), Image.NEAREST)
single = Image.new('RGB', (cw+gap*2, ch+title_h+gap*2), (30, 34, 46))
d2 = ImageDraw.Draw(single)
d2.text((gap, 14), 'v14 普通金帧 · 实机比例模拟', font=f_title, fill=(255, 214, 120))
single.paste(nor_crop, (gap, title_h))
single.save(os.path.join(OUTDIR, 'game_mock_normal.png'))

# 持久化脚本本身
shutil.copy(os.path.abspath(__file__), os.path.join(OUTDIR, 'mock_game.py'))
for f in ['game_mock_full_disabled.png','game_mock_full_normal.png','game_mock_compare.png','game_mock_normal.png']:
    p = os.path.join(OUTDIR, f)
    print(f, os.path.getsize(p))
print('done')
