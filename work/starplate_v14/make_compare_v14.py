# -*- coding: utf-8 -*-
"""v14 呈交预览：主对比 / 三帧总览 / 接缝放大 / 前后接缝 / 持久化脚本。"""
import os, shutil
from PIL import Image, ImageDraw, ImageFont

SRC = '/tmp/star_edit/'
BAK = '/tmp/star_edit/backup/'
OUT = '/workspace/work/starplate_v14/'
os.makedirs(OUT, exist_ok=True)

BG = (24, 30, 44, 255)
PANEL = (31, 39, 57, 255)
TXT = (232, 238, 248, 255)
SUB = (158, 170, 190, 255)
GOLD = (255, 209, 122, 255)
F_BOLD = '/usr/share/fonts/opentype/noto-cjk-otf/NotoSansCJKsc-Bold.otf'
F_REG = '/usr/share/fonts/opentype/noto-cjk-otf/NotoSansCJKsc-Regular.otf'


def font(size, bold=True):
    return ImageFont.truetype(F_BOLD if bold else F_REG, size)


def dark(im):
    bg = Image.new('RGBA', im.size, BG)
    return Image.alpha_composite(bg, im)


def label(d, xy, text, fnt, fill=TXT, anchor='la'):
    d.text(xy, text, font=fnt, fill=fill, anchor=anchor)


for n in ['3168340070', '1666869563', '2672359188']:
    shutil.copy(f'{SRC}final14/{n}.webp', OUT + f'{n}_v14.webp')
shutil.copy('/tmp/star_edit/build_v14.py', OUT + 'build_v14.py')
shutil.copy('/tmp/star_edit/mock_v14.py', OUT + 'mock_v14.py')
shutil.copy(os.path.abspath(__file__), OUT + 'make_compare_v14.py')

# ---------------- 1) 主对比（普通帧） ----------------
SC = 5
before = dark(Image.open(BAK + '3168340070.webp').convert('RGBA'))
after = dark(Image.open(SRC + 'final14/3168340070.png').convert('RGBA'))
b_big = before.resize((before.width * SC, before.height * SC), Image.NEAREST)
a_big = after.resize((after.width * SC, after.height * SC), Image.NEAREST)
PW = 135 * SC
GAP = 56
M = 40
TITLE_H = 52
LAB_H = 46
ROW_H = max(b_big.height, a_big.height)
W = M * 2 + PW * 2 + GAP
DESC = ('位移幅度不变：普通/禁用 135×120→135×125（文字下移 5px）；悬停/按下 147×133→147×139（下移 6px）。'
        '本轮只磨质感：补全像素全部取自本帧真实罗盘——下三角按 180° 旋转配对移植，内心环带优先镜像顶部真实像素、剖面兜底，'
        '外圈仅在挂环遮挡角段混合本帧剖面；短交叉淡化，无跨素材色差、无额外锐化。')
SUB_FONT = font(19, False)
measure = ImageDraw.Draw(Image.new('RGB', (8, 8)))

def wrap_cjk(text, fnt, max_width):
    lines = []
    cur = ''
    for ch in text:
        trial = cur + ch
        if cur and measure.textlength(trial, font=fnt) > max_width:
            lines.append(cur)
            cur = ch
        else:
            cur = trial
    if cur:
        lines.append(cur)
    return lines

desc_lines = wrap_cjk(DESC, SUB_FONT, W - 2 * M)
SUB_H = 10 + len(desc_lines) * 26
H = M + TITLE_H + 10 + SUB_H + 22 + LAB_H + ROW_H + M
canvas = Image.new('RGBA', (W, H), BG)
d = ImageDraw.Draw(canvas)
label(d, (M, M), '天启星盘 UI · 罗盘相对文字上移微调 v14（质感打磨）', font(36), GOLD)
for i, line in enumerate(desc_lines):
    label(d, (M, M + TITLE_H + 6 + i * 26), line, SUB_FONT, SUB)
y_lab = M + TITLE_H + 10 + SUB_H + 22
y_img = y_lab + LAB_H
d.rounded_rectangle([M - 14, y_lab - 8, M - 14 + PW + 28, y_img + ROW_H + 14], radius=14, fill=PANEL)
x2 = M + PW + GAP
d.rounded_rectangle([x2 - 14, y_lab - 8, x2 - 14 + PW + 28, y_img + ROW_H + 14], radius=14, fill=PANEL)
label(d, (M, y_lab), '修改前 · 原图（文字顶沿 y80，压住罗盘下缘）', font(25), SUB)
label(d, (x2, y_lab), '修改后 · v14（文字顶沿 y85，罗盘下缘自然露出）', font(25), GOLD)
canvas.alpha_composite(b_big, (M, y_img))
canvas.alpha_composite(a_big, (x2, y_img))
for px, col, yy, txt in [
    (M, (120, 132, 152, 160), 80 * SC, 'y80'),
    (x2, (255, 209, 122, 170), 85 * SC, 'y85 +5'),
]:
    d.line([(px + 4, y_img + yy), (px + PW - 4, y_img + yy)], fill=col, width=2)
    label(d, (px + PW - 8, y_img + yy - 24), txt, font(18),
          GOLD if '+' in txt else SUB, anchor='ra')
canvas.convert('RGB').save(OUT + 'starplate_v14_compare.png')

# ---------------- 2) 三帧总览 ----------------
frames = [
    ('3168340070', '普通态', 4),
    ('1666869563', '悬停 / 按下', 4),
    ('2672359188', '禁用态（灰阶+暖橙外缘）', 4),
]
imgs = []
for n, t, sc in frames:
    im = dark(Image.open(SRC + f'final14/{n}.png').convert('RGBA'))
    im = im.resize((im.width * sc, im.height * sc), Image.NEAREST)
    imgs.append((n, t, im))
MG = 36
LGAP = 44
LW = sum(im.width for _, _, im in imgs) + LGAP * 2 + MG * 2
LH = MG + 44 + max(im.height for _, _, im in imgs) + MG
strip = Image.new('RGBA', (LW, LH), BG)
d = ImageDraw.Draw(strip)
x = MG
for n, t, im in imgs:
    label(d, (x, MG), t, font(26), TXT)
    strip.alpha_composite(im, (x, MG + 44))
    x += im.width + LGAP
strip.convert('RGB').save(OUT + 'starplate_v14_frames.png')

# ---------------- 3) 三帧接缝放大 ----------------
crops = [
    ('3168340070', '普通 · 下缘 8×', (12, 70, 123, 112), 8),
    ('1666869563', '悬停 · 下缘 7×', (16, 80, 132, 126), 7),
    ('2672359188', '禁用 · 下缘 8×', (12, 70, 123, 112), 8),
]
zims = []
for n, t, box, z in crops:
    im = dark(Image.open(SRC + f'final14/{n}.png').convert('RGBA'))
    c = im.crop(box).resize(((box[2]-box[0]) * z, (box[3]-box[1]) * z), Image.NEAREST)
    zims.append((t, c))
    c.convert('RGB').save(OUT + f'seam14_{n}.png')
ZW = MG * 2 + sum(c.width for _, c in zims) + 36 * (len(zims) - 1)
ZH = MG + 40 + max(c.height for _, c in zims) + MG
zs = Image.new('RGBA', (ZW, ZH), BG)
d = ImageDraw.Draw(zs)
x = MG
for t, c in zims:
    label(d, (x, MG), t, font(24), GOLD)
    zs.alpha_composite(c, (x, MG + 40))
    x += c.width + 36
zs.convert('RGB').save(OUT + 'starplate_v14_seam.png')

# ---------------- 4) 普通帧前后接缝对照 ----------------
box = (12, 70, 123, 112)
z = 8
bo = dark(Image.open(BAK + '3168340070.webp').convert('RGBA')).crop(box)
ne = dark(Image.open(SRC + 'final14/3168340070.png').convert('RGBA')).crop(box)
bo = bo.resize((bo.width * z, bo.height * z), Image.NEAREST)
ne = ne.resize((ne.width * z, ne.height * z), Image.NEAREST)
stack = Image.new('RGB', (bo.width, bo.height * 2 + 16), (10, 12, 18))
stack.paste(bo.convert('RGB'), (0, 0))
stack.paste(ne.convert('RGB'), (0, bo.height + 16))
stack.save(OUT + 'seam_before_after_normal_v14.png')

print('done')
for f in sorted(os.listdir(OUT)):
    print(f, os.path.getsize(os.path.join(OUT, f)))
