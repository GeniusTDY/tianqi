# -*- coding: utf-8 -*-
"""Generate BEFORE/AFTER comparison previews for the starplate v10 edit."""
import os, shutil
from PIL import Image, ImageDraw, ImageFont

SRC = '/tmp/star_edit/'
BAK = '/tmp/star_edit/backup/'
OUT = '/workspace/work/starplate_v10/'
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


# persist final webp + build script
for n in ['3168340070', '1666869563', '2672359188']:
    shutil.copy(f'{SRC}final10/{n}.webp', OUT + f'{n}_v10.webp')
shutil.copy('/tmp/star_edit/build_v10.py', OUT + 'build_v10.py')

# individual 5x dark previews
for n in ['3168340070', '1666869563', '2672359188']:
    im = Image.open(f'{SRC}final10/{n}.png').convert('RGBA')
    dark(im).convert('RGB').resize((im.width * 5, im.height * 5), Image.NEAREST).save(
        OUT + f'preview_{n}_5x.png')

# ---------------- 1) main BEFORE / AFTER comparison (normal) ----------------
SC = 5
before = dark(Image.open(BAK + '3168340070.webp').convert('RGBA'))
after = dark(Image.open(SRC + 'final10/3168340070.png').convert('RGBA'))
b_big = before.resize((before.width * SC, before.height * SC), Image.NEAREST)
a_big = after.resize((after.width * SC, after.height * SC), Image.NEAREST)

PW = 135 * SC
GAP = 56
M = 40
TITLE_H = 52
SUB_H = 56
LAB_H = 46
ROW_H = max(b_big.height, a_big.height)
W = M * 2 + PW * 2 + GAP
H = M + TITLE_H + 10 + SUB_H + 22 + LAB_H + ROW_H + M
canvas = Image.new('RGBA', (W, H), BG)
d = ImageDraw.Draw(canvas)
label(d, (M, M), '天启星盘 UI · 罗盘相对文字上移微调 v10', font(36), GOLD)
label(d, (M, M + TITLE_H + 6),
      '普通帧 135×120→135×125（罗盘像素不动，标题文字下移 5px）；悬停/按下 147×133→147×139（下移 6px）；禁用帧同普通。',
      font(19, False), SUB)
label(d, (M, M + TITLE_H + 32),
      '罗盘下缘原被文字遮挡：用游戏内同款「星盘奇遇」真实罗盘供体配准补全内部刻纹，外圈金环→深棕描边→黑阴影→柔边采用本图未遮挡侧采样的真实径向层次重建。',
      font(19, False), SUB)

y_lab = M + TITLE_H + 10 + SUB_H + 22
y_img = y_lab + LAB_H
d.rounded_rectangle([M - 14, y_lab - 8, M - 14 + PW + 28, y_img + ROW_H + 14],
                    radius=14, fill=PANEL)
x2 = M + PW + GAP
d.rounded_rectangle([x2 - 14, y_lab - 8, x2 - 14 + PW + 28, y_img + ROW_H + 14],
                    radius=14, fill=PANEL)
label(d, (M, y_lab), '修改前 · 原图（文字顶沿 y80，压住罗盘下缘）', font(25), SUB)
label(d, (x2, y_lab), '修改后 · v10（文字顶沿 y85，罗盘下缘露出）', font(25), GOLD)
canvas.alpha_composite(b_big, (M, y_img))
canvas.alpha_composite(a_big, (x2, y_img))
for px, col, yy, txt in [
    (M, (120, 132, 152, 160), 80 * SC, 'y80'),
    (x2, (255, 209, 122, 170), 85 * SC, 'y85 +5'),
]:
    d.line([(px + 4, y_img + yy), (px + PW - 4, y_img + yy)], fill=col, width=2)
    label(d, (px + PW - 8, y_img + yy - 24), txt, font(18),
          GOLD if '+' in txt else SUB, anchor='ra')
canvas.convert('RGB').save(OUT + 'starplate_v10_compare.png')

# ---------------- 2) three frames after strip ----------------
frames = [
    ('3168340070', '普通态', 4),
    ('1666869563', '悬停 / 按下', 4),
    ('2672359188', '禁用态（灰阶+暖橙外缘）', 4),
]
imgs = []
for n, t, sc in frames:
    im = dark(Image.open(SRC + f'final10/{n}.png').convert('RGBA'))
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
strip.convert('RGB').save(OUT + 'starplate_v10_frames.png')

# ---------------- 3) seam zooms ----------------
crops = [
    ('3168340070', '普通 · 接缝 8×', (12, 72, 123, 119), 8),
    ('1666869563', '悬停 · 接缝 7×', (16, 82, 132, 132), 7),
    ('2672359188', '禁用 · 接缝 8×', (12, 72, 123, 119), 8),
]
zims = []
for n, t, box, z in crops:
    im = dark(Image.open(SRC + f'final10/{n}.png').convert('RGBA'))
    c = im.crop(box)
    c = c.resize((c.width * z, c.height * z), Image.NEAREST)
    zims.append((t, c))
    c.convert('RGB').save(OUT + f'seam_{n}.png')
ZW = MG * 2 + sum(c.width for _, c in zims) + 36 * (len(zims) - 1)
ZH = MG + 40 + max(c.height for _, c in zims) + MG
zs = Image.new('RGBA', (ZW, ZH), BG)
d = ImageDraw.Draw(zs)
x = MG
for t, c in zims:
    label(d, (x, MG), t, font(24), GOLD)
    zs.alpha_composite(c, (x, MG + 40))
    x += c.width + 36
zs.convert('RGB').save(OUT + 'starplate_v10_seam.png')

# ---------------- 4) same-box before/after seam (normal) ----------------
box = (12, 72, 123, 119)
z = 8
bo = dark(Image.open(BAK + '3168340070.webp').convert('RGBA')).crop(box)
ne = dark(Image.open(SRC + 'final10/3168340070.png').convert('RGBA')).crop(box)
bo = bo.resize((bo.width * z, bo.height * z), Image.NEAREST)
ne = ne.resize((ne.width * z, ne.height * z), Image.NEAREST)
stack = Image.new('RGB', (bo.width, bo.height * 2 + 16), (10, 12, 18))
stack.paste(bo.convert('RGB'), (0, 0))
stack.paste(ne.convert('RGB'), (0, bo.height + 16))
stack.save(OUT + 'seam_before_after_normal.png')

print('done')
for f in sorted(os.listdir(OUT)):
    print(f, os.path.getsize(OUT + f))
