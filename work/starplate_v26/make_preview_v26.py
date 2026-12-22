#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v15 呈交预览：以 v10 为底稿，只做局部清杂色与接缝柔化。"""
import os
import shutil
import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

V10 = '/tmp/star_edit/final10'
V26 = '/tmp/star_edit/final26'
BACKUP = '/tmp/star_edit/backup'
OUT = '/workspace/work/starplate_v26'
SHOT = '/workspace/work/starplate3.png'
os.makedirs(OUT, exist_ok=True)

BG = (24, 30, 44, 255)
PANEL = (31, 39, 57, 255)
TXT = (232, 238, 248, 255)
SUB = (164, 174, 192, 255)
GOLD = (255, 209, 122, 255)
GREEN = (166, 226, 178, 255)
F_BOLD = '/usr/share/fonts/opentype/noto-cjk-otf/NotoSansCJKsc-Bold.otf'
F_REG = '/usr/share/fonts/opentype/noto-cjk-otf/NotoSansCJKsc-Regular.otf'

NAMES = ['3168340070', '1666869563', '2672359188']
LABELS = {
    '3168340070': '普通态',
    '1666869563': '悬停 / 按下',
    '2672359188': '禁用态',
}
CROPS = {
    '3168340070': ((14, 70, 116, 92), 10),
    '2672359188': ((14, 70, 116, 92), 10),
    '1666869563': ((18, 80, 124, 104), 9),
}
K = {'3168340070': 5, '2672359188': 5, '1666869563': 6}


def font(size, bold=True):
    return ImageFont.truetype(F_BOLD if bold else F_REG, size)


def dark(im):
    bg = Image.new('RGBA', im.size, BG)
    return Image.alpha_composite(bg, im)


def text_size(d, s, fnt):
    box = d.textbbox((0, 0), s, font=fnt)
    return box[2] - box[0], box[3] - box[1]


def wrap_cjk(text, fnt, max_width, draw):
    lines, cur = [], ''
    for ch in text:
        trial = cur + ch
        if cur and draw.textlength(trial, font=fnt) > max_width:
            lines.append(cur)
            cur = ch
        else:
            cur = trial
    if cur:
        lines.append(cur)
    return lines


def titled_tile(image, title, title_color=GOLD, title_h=42, title_size=24):
    tile = Image.new('RGBA', (image.width, image.height + title_h), BG)
    d = ImageDraw.Draw(tile)
    d.text((4, 6), title, font=font(title_size), fill=title_color)
    tile.alpha_composite(image, (0, title_h))
    return tile


# 持久化成品和脚本
for n in NAMES:
    shutil.copy(f'{V26}/{n}.png', f'{OUT}/{n}_v26.png')
    shutil.copy(f'{V26}/{n}.webp', f'{OUT}/{n}_v26.webp')
shutil.copy('/tmp/star_edit/build_v26.py', f'{OUT}/build_v26.py')
shutil.copy(os.path.abspath(__file__), f'{OUT}/make_preview_v26.py')

# ---------------- 主对比：v10 与 v15 完整普通帧 ----------------
SC = 5
M = 40
GAP = 48
TITLE_H = 54
DESC = ('回到你认可的 v10 结构与位移：普通/禁用仍为文字下移 5px，悬停/按下下移 6px。'
        'v26 不做 Gaussian、bilateral 或邻域平均，而是对底部露出的补块逐像素做材质分类，'
        '再从本帧未污染像素建立同材质、同半径/同排的鲁棒 Lab 参考；只软校正明显偏离的色度与少量亮度。'
        '金色只向金/铜/棕参考收敛，底部中央红环另有同排侧缘红基准；文字掩码和 alpha 轮廓完全不动。'
        '禁用灰帧不改变暖橙外缘和灰阶色相，只对明显异常的亮度做很轻的同类收敛，深描边与高光保留。')
measure = ImageDraw.Draw(Image.new('RGB', (8, 8)))
desc_font = font(19, False)
W = M * 2 + 135 * SC * 2 + GAP
desc_lines = wrap_cjk(DESC, desc_font, W - 2 * M, measure)
SUB_H = 12 + len(desc_lines) * 27
LAB_H = 44
ROW_H = 125 * SC
H = M + TITLE_H + 8 + SUB_H + 18 + LAB_H + ROW_H + M
canvas = Image.new('RGBA', (W, H), BG)
d = ImageDraw.Draw(canvas)
d.text((M, M), '天启星盘 UI · v26：逐像素材质校准，不模糊、不染红金三角', font=font(35), fill=GOLD)
for i, line in enumerate(desc_lines):
    d.text((M, M + TITLE_H + 8 + i * 27), line, font=desc_font, fill=SUB)
y_lab = M + TITLE_H + 8 + SUB_H + 18
y_img = y_lab + LAB_H
x1 = M
x2 = M + 135 * SC + GAP
for x in (x1, x2):
    d.rounded_rectangle([x - 14, y_lab - 8, x - 14 + 135 * SC + 28, y_img + ROW_H + 14],
                        radius=14, fill=PANEL)
d.text((x1, y_lab), 'v10 底稿（结构、位移、补块不变）', font=font(25), fill=SUB)
d.text((x2, y_lab), 'v26 逐像素校准（同类同半径参考 + 红环专项，无空间模糊）', font=font(25), fill=GREEN)
im10 = dark(Image.open(f'{V10}/3168340070.png').convert('RGBA')).resize((135 * SC, 125 * SC), Image.NEAREST)
im15 = dark(Image.open(f'{V26}/3168340070.png').convert('RGBA')).resize((135 * SC, 125 * SC), Image.NEAREST)
canvas.alpha_composite(im10, (x1, y_img))
canvas.alpha_composite(im15, (x2, y_img))
for x, col, txt in [(x1, (158, 170, 190, 170), '文字顶沿 y85'),
                    (x2, (166, 226, 178, 190), '同样 y85 · 未改位移')]:
    d.line([(x + 4, y_img + 85 * SC), (x + 135 * SC - 4, y_img + 85 * SC)], fill=col, width=2)
    tw, _ = text_size(d, txt, font(18))
    d.text((x + 135 * SC - 8 - tw, y_img + 85 * SC - 25), txt, font=font(18), fill=col)
canvas.convert('RGB').save(f'{OUT}/starplate_v26_compare.png')

# ---------------- 三帧总览 ----------------
SC2 = 4
tiles = []
for n in NAMES:
    im = dark(Image.open(f'{V26}/{n}.png').convert('RGBA'))
    im = im.resize((im.width * SC2, im.height * SC2), Image.NEAREST)
    tiles.append(titled_tile(im, LABELS[n], title_h=42, title_size=25))
MG = 36
strip_w = MG * 2 + sum(t.width for t in tiles) + 42 * (len(tiles) - 1)
strip_h = MG * 2 + max(t.height for t in tiles)
strip = Image.new('RGBA', (strip_w, strip_h), BG)
x = MG
for t in tiles:
    strip.alpha_composite(t, (x, MG))
    x += t.width + 42
strip.convert('RGB').save(f'{OUT}/starplate_v26_frames.png')

# ---------------- 接缝放大：每帧 v10 / v15 对照 ----------------
seam_tiles = []
for n in NAMES:
    box, z = CROPS[n]
    cw, ch = (box[2] - box[0]) * z, (box[3] - box[1]) * z
    pair = Image.new('RGBA', (cw * 2 + 24, ch + 54), BG)
    dd = ImageDraw.Draw(pair)
    a = dark(Image.open(f'{V10}/{n}.png').convert('RGBA')).crop(box).resize((cw, ch), Image.NEAREST)
    b = dark(Image.open(f'{V26}/{n}.png').convert('RGBA')).crop(box).resize((cw, ch), Image.NEAREST)
    dd.text((2, 8), f'{LABELS[n]} · v10', font=font(22), fill=SUB)
    dd.text((cw + 26, 8), f'{LABELS[n]} · v26 逐像素校准后', font=font(22), fill=GREEN)
    pair.alpha_composite(a, (0, 44))
    pair.alpha_composite(b, (cw + 24, 44))
    pair.convert('RGB').save(f'{OUT}/seam26_{n}.png')
    seam_tiles.append(pair)

seam_w = max(t.width for t in seam_tiles) + MG * 2
seam_h = MG * 2 + sum(t.height for t in seam_tiles) + 24 * (len(seam_tiles) - 1)
seam_sheet = Image.new('RGBA', (seam_w, seam_h), BG)
y = MG
for t in seam_tiles:
    seam_sheet.alpha_composite(t, (MG, y))
    y += t.height + 24
seam_sheet.convert('RGB').save(f'{OUT}/starplate_v26_seam.png')

# ---------------- 实机比例模拟 ----------------
OX, OY, S = 296, 592, 0.88
EXT = 26
ERASE = [288, 585, 428, 700]
BOX = (250, 552, 470, 724)
Z = 5
shot_bgr = cv2.imread(SHOT)
orig_dis = cv2.imread(f'{BACKUP}/2672359188.webp', cv2.IMREAD_UNCHANGED)
best = None
for s in np.linspace(0.80, 0.96, 33):
    ww = int(round(orig_dis.shape[1] * s))
    hh = int(round(orig_dis.shape[0] * s))
    t = cv2.resize(orig_dis, (ww, hh), interpolation=cv2.INTER_AREA)
    res = cv2.matchTemplate(shot_bgr, t[..., :3], cv2.TM_CCORR_NORMED, mask=t[..., 3])
    _, mx, _, ml = cv2.minMaxLoc(res)
    if best is None or mx > best[0]:
        best = (mx, ml, (ww, hh), s)
print('template best score=%.4f loc=%s size=%s scale=%.3f' % best)

shot = Image.open(SHOT).convert('RGB')
W0, H0 = shot.size
game_canvas = Image.new('RGB', (W0, H0 + EXT), (255, 255, 255))
game_canvas.paste(shot, (0, 0))
arr = np.array(game_canvas)
x1, y1, x2, y2 = ERASE
arr[y1:y2, x1:x2] = 255
base = Image.fromarray(arr).convert('RGBA')


def paste_icon(path):
    im = Image.open(path).convert('RGBA')
    im = im.resize((round(im.width * S), round(im.height * S)), Image.LANCZOS)
    out = base.copy()
    out.alpha_composite(im, (OX, OY))
    return out.convert('RGB')

mock_dis = paste_icon(f'{V26}/2672359188.webp')
mock_nor = paste_icon(f'{V26}/3168340070.webp')
mock_dis.save(f'{OUT}/game_mock_full_disabled.png')
mock_nor.save(f'{OUT}/game_mock_full_normal.png')

left = Image.new('RGB', (BOX[2] - BOX[0], BOX[3] - BOX[1]), (255, 255, 255))
left.paste(shot.crop((BOX[0], BOX[1], BOX[2], min(BOX[3], H0))), (0, 0))
right = mock_dis.crop(BOX)
cw, ch = (BOX[2] - BOX[0]) * Z, (BOX[3] - BOX[1]) * Z
gap = 28
title_h = 64
comp = Image.new('RGB', (cw * 2 + gap * 3, ch + title_h + gap * 2), (30, 34, 46))
dd = ImageDraw.Draw(comp)
dd.text((gap, 14), '当前线上（实机截图）', font=font(30), fill=(235, 220, 170))
dd.text((gap * 2 + cw, 14), 'v26 禁用态（实机比例 0.88× 模拟）', font=font(30), fill=GREEN)
comp.paste(left.resize((cw, ch), Image.NEAREST), (gap, title_h))
comp.paste(right.resize((cw, ch), Image.NEAREST), (gap * 2 + cw, title_h))
dd.line([(gap * 2 + cw - gap // 2, title_h), (gap * 2 + cw - gap // 2, title_h + ch)],
        fill=(90, 96, 116), width=2)
comp.save(f'{OUT}/game_mock_compare.png')

nor_crop = mock_nor.crop(BOX).resize((cw, ch), Image.NEAREST)
single = Image.new('RGB', (cw + gap * 2, ch + title_h + gap * 2), (30, 34, 46))
dd = ImageDraw.Draw(single)
dd.text((gap, 14), 'v26 普通金帧 · 实机比例模拟', font=font(30), fill=GREEN)
single.paste(nor_crop, (gap, title_h))
single.save(f'{OUT}/game_mock_normal.png')

# v10 / v15 实机比例并排（普通 + 禁用）
panels = []
for state, n in [('禁用态', '2672359188'), ('普通态', '3168340070')]:
    row = []
    for ver, path in [('v10', f'{V10}/{n}.webp'), ('v26', f'{V26}/{n}.webp')]:
        im = paste_icon(path).crop(BOX).resize((cw, ch), Image.NEAREST)
        tile = Image.new('RGB', (cw, ch + 46), (30, 34, 46))
        td = ImageDraw.Draw(tile)
        td.text((10, 8), f'{state} · {ver}', font=font(25),
                fill=SUB if ver == 'v10' else GREEN)
        tile.paste(im, (0, 46))
        row.append(tile)
    panels.append(row)
grid_w = cw * 2 + gap * 3
grid_h = (ch + 46) * 2 + gap * 3
grid = Image.new('RGB', (grid_w, grid_h), (20, 24, 34))
for r, row in enumerate(panels):
    for c, tile in enumerate(row):
        grid.paste(tile, (gap + c * (cw + gap), gap + r * (ch + 46 + gap)))
grid.save(f'{OUT}/mock_v10_v26_compare.png')

print('done')
for f in sorted(os.listdir(OUT)):
    p = os.path.join(OUT, f)
    if os.path.isfile(p):
        print(f, os.path.getsize(p))
