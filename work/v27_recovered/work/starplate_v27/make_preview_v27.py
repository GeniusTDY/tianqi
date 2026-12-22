#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v27 预览：分层拆解、文字放大、三帧总览与 0.88 实机比例模拟。"""
import os
import shutil
import numpy as np
from PIL import Image, ImageDraw, ImageFont

OUT = '/workspace/work/starplate_v27'
V26 = '/workspace/work/starplate_v26'
BACKUP = '/tmp/star_edit/backup'
SHOT = '/workspace/work/starplate3.png'

BG = (18, 23, 34, 255)
PANEL = (29, 37, 55, 255)
PANEL2 = (38, 48, 70, 255)
TXT = (235, 240, 250, 255)
SUB = (164, 175, 194, 255)
GOLD = (255, 211, 126, 255)
BLUE = (126, 174, 255, 255)
GREEN = (166, 226, 178, 255)

F_BOLD = '/usr/share/fonts/opentype/noto-cjk-otf/NotoSansCJKsc-Bold.otf'
F_REG = '/usr/share/fonts/opentype/noto-cjk-otf/NotoSansCJKsc-Regular.otf'

NAMES = ['3168340070', '1666869563', '2672359188']
LABELS = {
    '3168340070': '普通态',
    '1666869563': '悬停 / 按下',
    '2672359188': '禁用态',
}


def font(size, bold=True):
    return ImageFont.truetype(F_BOLD if bold else F_REG, size)


def checker(w, h, cell=10):
    img = Image.new('RGBA', (w, h), (30, 36, 51, 255))
    d = ImageDraw.Draw(img)
    c1 = (34, 42, 60, 255)
    c2 = (45, 54, 76, 255)
    for y in range(0, h, cell):
        for x in range(0, w, cell):
            if ((x // cell) + (y // cell)) % 2 == 0:
                d.rectangle([x, y, x + cell - 1, y + cell - 1], fill=c1)
            else:
                d.rectangle([x, y, x + cell - 1, y + cell - 1], fill=c2)
    return img


def on_checker(im):
    bg = checker(im.width, im.height)
    bg.alpha_composite(im)
    return bg


def text_w(d, s, f):
    b = d.textbbox((0, 0), s, font=f)
    return b[2] - b[0]


def save(im, name):
    path = os.path.join(OUT, name)
    im.convert('RGB').save(path)
    print(name, im.size, os.path.getsize(path))
    return path


def label_block(w, title, subtitle=None, title_color=GOLD, title_size=28):
    h = 48 if subtitle is None else 76
    block = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(block)
    d.text((2, 4), title, font=font(title_size), fill=title_color)
    if subtitle:
        d.text((2, 42), subtitle, font=font(18, False), fill=SUB)
    return block


# ---------------- 1. 普通帧分层拆解 ----------------
SC = 4
items = [
    ('3168340070_disc.png', '① 无文字圆盘层', 'v10 补洞 + v26 校准'),
    ('3168340070_text_original.png', '② 原标题像素层', '从 WebP 抽出并下移 5px'),
    ('3168340070_text_blue.png', '③ 蓝白精修文字层', '独立重绘，可单独替换'),
    ('3168340070_text_gold.png', '④ 金漆统一文字层', '与红金罗盘同色系'),
]
tile_w, tile_h = 135 * SC, 125 * SC
gap = 26
head_h = 118
sheet_w = 56 + len(items) * tile_w + (len(items) - 1) * gap
sheet_h = 56 + head_h + 82 + tile_h + 54
sheet = Image.new('RGBA', (sheet_w, sheet_h), BG)
d = ImageDraw.Draw(sheet)
d.text((28, 26), '天启星盘 UI · v27：圆盘与标题真正分层处理', font=font(38), fill=GOLD)
desc = ('圆盘层不再包含蓝色字形；文字层是独立透明 PNG/WebP。后续可以只微调字号、颜色、描边或位置，'
        '不必再次改动罗盘。以下为普通态 4× NEAREST 放大，棋盘底用于检查透明边缘。')
y = 78
for line in [desc]:
    d.text((28, y), line, font=font(21, False), fill=SUB)
for i, (fn, title, sub) in enumerate(items):
    x = 28 + i * (tile_w + gap)
    block = label_block(tile_w, title, sub, BLUE if i >= 2 else GOLD, 25)
    sheet.alpha_composite(block, (x, 132))
    im = Image.open(os.path.join(OUT, fn)).convert('RGBA')
    im = im.resize((tile_w, tile_h), Image.NEAREST)
    bg = on_checker(im)
    sheet.alpha_composite(bg, (x, 218))
    d.rectangle([x, 218, x + tile_w - 1, 218 + tile_h - 1], outline=(92, 105, 132, 255), width=2)
save(sheet, 'v27_layers_normal.png')

# ---------------- 2. 三帧 × 三种合成风格总览 ----------------
SC2 = 4
cell_w, cell_h = 147 * SC2, 139 * SC2
cols = [
    ('v27_original_split.png', 'A · 原版蓝字分层'),
    ('v27_blue.png', 'B · 蓝白精修'),
    ('v27_gold.png', 'C · 金漆统一'),
]
left_w = 132
grid_w = 44 + left_w + len(cols) * cell_w + (len(cols) - 1) * 30 + 44
grid_h = 44 + 112 + len(NAMES) * (cell_h + 82) + (len(NAMES) - 1) * 34 + 40
grid = Image.new('RGBA', (grid_w, grid_h), BG)
gd = ImageDraw.Draw(grid)
gd.text((44, 34), '三帧总览：同一圆盘层，三种文字处理', font=font(36), fill=GOLD)
gd.text((44, 82), '所有方案均保持普通/禁用文字下移 5px、悬停/按下下移 6px；圆盘像素不随文字方案变化。',
        font=font(21, False), fill=SUB)
for r, name in enumerate(NAMES):
    y = 150 + r * (cell_h + 82 + 34)
    gd.text((44, y + cell_h // 2 - 18), LABELS[name], font=font(30), fill=TXT)
    for c, (suffix, title) in enumerate(cols):
        x = 44 + left_w + c * (cell_w + 30)
        gd.rounded_rectangle([x - 14, y - 12, x + cell_w + 14, y + cell_h + 58],
                             radius=16, fill=PANEL)
        gd.text((x, y - 4), title, font=font(24),
                fill=SUB if c == 0 else (BLUE if c == 1 else GOLD))
        im = Image.open(os.path.join(OUT, f'{name}_{suffix}')).convert('RGBA')
        im = im.resize((im.width * SC2, im.height * SC2), Image.NEAREST)
        tile = Image.new('RGBA', (cell_w, cell_h), (0, 0, 0, 0))
        tile.alpha_composite(im, ((cell_w - im.width) // 2, cell_h - im.height))
        tile = on_checker(tile)
        grid.alpha_composite(tile, (x, y + 34))
save(grid, 'starplate_v27_frames.png')

# ---------------- 3. 标题区域 8× 像素对照 ----------------
def zoom_sheet(state_name, variants, out_name, crop=(0, 80, 135, 125), z=8):
    cw, ch = (crop[2] - crop[0]) * z, (crop[3] - crop[1]) * z
    head = 58
    cols_n = len(variants)
    W = 36 + cols_n * cw + (cols_n - 1) * 24 + 36
    H = 36 + 76 + ch + head + 36
    canvas = Image.new('RGBA', (W, H), BG)
    dd = ImageDraw.Draw(canvas)
    dd.text((36, 28), state_name + ' · 标题区域 8× 放大', font=font(32), fill=GOLD)
    dd.text((36, 70), '从左到右：v26 合并定稿 / 分层往返 / 重绘方案；用于检查基线、白边厚度与底部像素。',
            font=font(19, False), fill=SUB)
    for i, (title, path) in enumerate(variants):
        x = 36 + i * (cw + 24)
        y = 122
        dd.text((x, y), title, font=font(23), fill=TXT)
        im = Image.open(path).convert('RGBA').crop(crop)
        im = im.resize((cw, ch), Image.NEAREST)
        canvas.alpha_composite(on_checker(im), (x, y + head))
        dd.rectangle([x, y + head, x + cw - 1, y + head + ch - 1],
                     outline=(92, 105, 132, 255), width=2)
    save(canvas, out_name)

zoom_sheet('普通态', [
    ('v26 定稿', f'{V26}/3168340070_v26.png'),
    ('v27 原版分层往返', f'{OUT}/3168340070_v27_original_split.png'),
    ('蓝白精修', f'{OUT}/3168340070_v27_blue.png'),
    ('金漆统一', f'{OUT}/3168340070_v27_gold.png'),
], 'v27_text_zoom_normal.png')

zoom_sheet('禁用态', [
    ('v26 定稿', f'{V26}/2672359188_v26.png'),
    ('v27 原版分层往返', f'{OUT}/2672359188_v27_original_split.png'),
    ('蓝白精修', f'{OUT}/2672359188_v27_blue.png'),
    ('银灰配套', f'{OUT}/2672359188_v27_silver.png'),
], 'v27_text_zoom_disabled.png')

# ---------------- 4. 0.88 实机比例模拟 ----------------
OX, OY, S = 296, 592, 0.88
EXT = 26
ERASE = [288, 585, 428, 700]
BOX = (250, 552, 470, 724)
Z = 4

shot = Image.open(SHOT).convert('RGB')
sw, sh = shot.size
orig_ext = Image.new('RGB', (sw, sh + EXT), (255, 255, 255))
orig_ext.paste(shot, (0, 0))

game_canvas = orig_ext.copy()
arr = np.array(game_canvas)
x1, y1, x2, y2 = ERASE
arr[y1:y2, x1:x2] = 255
erase_base = Image.fromarray(arr).convert('RGBA')
live_crop = orig_ext.crop(BOX)


def mock_image(path):
    im = Image.open(path).convert('RGBA')
    im = im.resize((round(im.width * S), round(im.height * S)), Image.LANCZOS)
    out = erase_base.copy()
    out.alpha_composite(im, (OX, OY))
    return out.convert('RGB')


def mock_compare(state_title, variants, out_name):
    cw, ch = (BOX[2] - BOX[0]) * Z, (BOX[3] - BOX[1]) * Z
    head = 64
    W = 34 + len(variants) * cw + (len(variants) - 1) * 22 + 34
    H = 34 + 82 + head + ch + 34
    sheet = Image.new('RGB', (W, H), (24, 29, 41))
    dd = ImageDraw.Draw(sheet)
    dd.text((34, 26), state_title + ' · 实机比例 0.88× 局部模拟', font=font(34), fill=GOLD)
    dd.text((34, 70), '普通态左一为原始普通素材，禁用态左一为实机截图局部；离线模拟只用于比例和可读性判断。',
            font=font(19, False), fill=SUB)
    for i, (title, img) in enumerate(variants):
        x = 34 + i * (cw + 22)
        y = 126
        dd.text((x, y), title, font=font(24), fill=TXT if i == 0 else GREEN)
        crop = img.crop(BOX).resize((cw, ch), Image.NEAREST)
        sheet.paste(crop, (x, y + 48))
        dd.rectangle([x, y + 48, x + cw - 1, y + 48 + ch - 1], outline=(88, 96, 118), width=2)
    save(sheet, out_name)

normal_mocks = [
    ('原始普通素材', mock_image(f'{BACKUP}/3168340070.webp')),
    ('v26 蓝字', mock_image(f'{V26}/3168340070_v26.png')),
    ('v27 蓝白精修', mock_image(f'{OUT}/3168340070_v27_blue.png')),
    ('v27 金漆统一', mock_image(f'{OUT}/3168340070_v27_gold.png')),
]
mock_compare('普通态', normal_mocks, 'game_mock_v27_normal.png')

disabled_mocks = [
    ('当前线上截图', orig_ext),
    ('v26 蓝字', mock_image(f'{V26}/2672359188_v26.png')),
    ('v27 蓝白精修', mock_image(f'{OUT}/2672359188_v27_blue.png')),
    ('v27 金漆统一', mock_image(f'{OUT}/2672359188_v27_gold.png')),
    ('v27 银灰配套', mock_image(f'{OUT}/2672359188_v27_silver.png')),
]
mock_compare('禁用态', disabled_mocks, 'game_mock_v27_disabled.png')

# 单独保存普通/禁用推荐方案的完整模拟图。
for key, path in [
    ('normal_blue', f'{OUT}/3168340070_v27_blue.png'),
    ('normal_gold', f'{OUT}/3168340070_v27_gold.png'),
    ('disabled_blue', f'{OUT}/2672359188_v27_blue.png'),
    ('disabled_gold', f'{OUT}/2672359188_v27_gold.png'),
    ('disabled_silver', f'{OUT}/2672359188_v27_silver.png'),
]:
    mock_image(path).save(f'{OUT}/game_mock_v27_{key}.png')

# 持久化预览脚本本身。
_self = os.path.abspath(__file__)
_dst = os.path.join(OUT, 'make_preview_v27.py')
if os.path.abspath(_dst) != _self:
    shutil.copy(_self, _dst)
print('done')
