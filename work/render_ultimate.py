import json, os, math
from PIL import Image, ImageDraw, ImageFont

D = json.load(open('/workspace/work/ultimate_skills.json'))
PETS, SK = D['pets'], D['skills']
OUT = '/workspace/work/ultimate_skills'
os.makedirs(OUT, exist_ok=True)

W = 1080
M = 34
CARD_W = W - M * 2

F_REG = '/usr/share/fonts/opentype/noto-cjk-otf/NotoSansCJKsc-Regular.otf'
F_BOLD = '/usr/share/fonts/opentype/noto-cjk-otf/NotoSansCJKsc-Bold.otf'
F_BLACK = '/usr/share/fonts/opentype/noto-cjk-otf/NotoSansCJKsc-Black.otf'
F_TITLE = '/usr/share/fonts/opentype/smiley-sans/SmileySans-Oblique.otf'

def font(path, size):
    return ImageFont.truetype(path, size)

T = font(F_TITLE, 62)
H1 = font(F_BOLD, 25)
H2 = font(F_REG, 19)
H3 = font(F_REG, 17)
BODY = font(F_REG, 19)
NAME = font(F_BOLD, 30)
IDX = font(F_BOLD, 24)
CHIP = font(F_REG, 17)
CHIPB = font(F_BOLD, 17)

BG1 = (7, 12, 24)
BG2 = (13, 22, 43)
CARD = (17, 27, 49)
CARD_HEAD = (24, 37, 65)
BORDER = (38, 56, 94)
WHITE = (242, 247, 255)
MUTED = (143, 163, 200)
SUBTLE = (201, 214, 238)
GOLD = (245, 193, 92)
GOLD2 = (255, 224, 150)
CYAN = (111, 227, 255)
GREEN = (126, 227, 139)
RED = (255, 138, 122)
PURPLE = (190, 150, 255)

TYPE_COLOR = {
    '攻击': ((58, 31, 42), (255, 138, 122)),
    '特攻': ((44, 32, 66), (190, 150, 255)),
    '属性': ((22, 48, 62), (111, 227, 255)),
}
ATTR_COLOR = ((58, 46, 20), (255, 209, 102))

def rounded(draw, box, r, fill=None, outline=None, width=1):
    draw.rounded_rectangle(box, radius=r, fill=fill, outline=outline, width=width)

def wrap(text, fnt, maxw, draw):
    lines, cur = [], ''
    for ch in text.replace('\n', ' '):
        test = cur + ch
        if draw.textlength(test, font=fnt) <= maxw:
            cur = test
        else:
            if cur:
                lines.append(cur)
            cur = ch
    if cur:
        lines.append(cur)
    return lines or ['']

def skill_lines(det, idx):
    intro = det.get('技能介绍', '') or '—'
    lines = wrap(intro, BODY, CARD_W - 92, ImageDraw.Draw(Image.new('RGB', (10, 10))))
    return lines

def draw_chip(draw, x, y, text, fg, bg, fnt=CHIP, pad=9, h=31):
    w = draw.textlength(text, font=fnt)
    rounded(draw, (x, y, x + w + pad * 2, y + h), 9, fill=bg)
    draw.text((x + pad, y + (h - fnt.size) / 2 - 1), text, font=fnt, fill=fg)
    return x + w + pad * 2

def draw_skill(draw, x, y, wid, idx, s):
    det = SK[s['name']]
    # name
    nx = x
    for ch in s['name']:
        fnt = NAME
        col = GOLD if ch == '★' else WHITE
        draw.text((nx, y), ch, font=fnt, fill=col)
        nx += draw.textlength(ch, font=fnt)
    # chips right side
    chips = []
    power = str(det.get('技能威力', '-1'))
    power = '—' if power in ('-1', '0', '') else power
    chips.append((f'威力 {power}', (255, 196, 170), (56, 30, 36)))
    chips.append((det.get('技能系别', '—'), ATTR_COLOR[1], ATTR_COLOR[0]))
    chips.append((f"PP {s['pp']}", (159, 182, 224), (27, 43, 77)))
    typ = det.get('技能类型', '—')
    tfg, tbg = TYPE_COLOR.get(typ, ((36, 44, 66), (190, 205, 235)))
    chips.append((typ, tfg, tbg))
    if int(det.get('技能先发度', '0') or 0) > 0:
        chips.append(('先发', GREEN, (22, 52, 36)))
    if str(det.get('技能特殊命中率', '0')) == '100':
        chips.append(('必中', CYAN, (18, 48, 62)))
    # right align chips
    gap = 7
    widths = [draw.textlength(t, font=CHIP) + 18 for t, _, _ in chips]
    total = sum(widths) + gap * (len(chips) - 1)
    cx = x + wid - total
    for (txt, fg, bg), cw in zip(chips, widths):
        rounded(draw, (cx, y + 2, cx + cw, y + 33), 9, fill=bg)
        draw.text((cx + 9, y + 9), txt, font=CHIP, fill=fg)
        cx += cw + gap
    y += 40
    # description
    lines = wrap(det.get('技能介绍', '—'), BODY, wid - 18, draw)
    for ln in lines:
        draw.text((x, y), ln, font=BODY, fill=SUBTLE)
        y += 28
    return y

def card_height(p):
    h = 72
    for s in p['skills']:
        det = SK[s['name']]
        tmp = ImageDraw.Draw(Image.new('RGB', (10, 10)))
        lines = wrap(det.get('技能介绍', '—'), BODY, CARD_W - 92, tmp)
        h += 40 + 28 * len(lines) + 16
    h += 10
    return h

def bg(w, h):
    im = Image.new('RGB', (w, h), BG1)
    d = ImageDraw.Draw(im)
    for y in range(h):
        t = y / max(1, h - 1)
        c = tuple(int(BG1[i] + (BG2[i] - BG1[i]) * t) for i in range(3))
        d.line([(0, y), (w, y)], fill=c)
    ov = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    od = ImageDraw.Draw(ov)
    od.ellipse((-260, -220, 420, 460), fill=(38, 96, 140, 40))
    od.ellipse((w - 260, h - 420, w + 260, h + 120), fill=(110, 76, 28, 36))
    od.ellipse((w - 180, -160, w + 160, 180), fill=(30, 120, 150, 26))
    return Image.alpha_composite(im.convert('RGBA'), ov).convert('RGB')

def page(idx, pets, page_no, page_total):
    # measure
    head_h = 176
    heights = [card_height(p) for p in pets]
    footer_h = 54
    total_h = head_h + sum(heights) + 20 * (len(pets) - 1) + footer_h + 20
    im = bg(W, total_h)
    d = ImageDraw.Draw(im)
    # header
    d.text((M, 26), 'U L T I M A T E   ·   S K I L L   C O D E X', font=H3, fill=(111, 227, 255))
    d.text((M - 3, 54), '究极亚比 · 四究极技能', font=T, fill=GOLD2)
    d.text((M, 132), f'{len(PETS)} 只亚比 / 92 个究极技能 · 按游戏技能表整理', font=H2, fill=MUTED)
    # page badge
    badge = f'PAGE {page_no:02d} / {page_total:02d}'
    bw = d.textlength(badge, font=CHIPB) + 26
    rounded(d, (W - M - bw, 70, W - M, 108), 10, fill=(24, 37, 65), outline=(48, 68, 108))
    d.text((W - M - bw + 13, 79), badge, font=CHIPB, fill=GOLD)
    d.line([(M, 160), (W - M, 160)], fill=(48, 68, 108), width=2)

    y = head_h
    for gi, p in enumerate(pets):
        h = heights[gi]
        rounded(d, (M, y, W - M, y + h), 18, fill=CARD, outline=BORDER)
        # left accent
        d.rounded_rectangle((M, y, M + 7, y + h), radius=18, fill=GOLD)
        # header bar
        rounded(d, (M + 7, y, W - M, y + 66), 14, fill=CARD_HEAD)
        d.rectangle((M + 7, y + 52, W - M, y + 66), fill=CARD_HEAD)
        # index
        rounded(d, (M + 24, y + 15, M + 78, y + 55), 10, fill=(245, 193, 92))
        num = str(idx + gi + 1).zfill(2)
        d.text((M + 34, y + 20), num, font=IDX, fill=(20, 30, 52))
        # pet name
        d.text((M + 94, y + 15), p['pet'], font=NAME, fill=WHITE)
        # right tag
        tag = '4 究极技能'
        tw = d.textlength(tag, font=CHIP) + 20
        rounded(d, (W - M - tw - 22, y + 19, W - M - 22, y + 50), 9, fill=(27, 43, 77))
        d.text((W - M - tw - 12, y + 26), tag, font=CHIP, fill=(159, 182, 224))
        yy = y + 78
        for si, s in enumerate(p['skills']):
            yy = draw_skill(d, M + 28, yy, CARD_W - 56, si, s)
            if si != 3:
                d.line([(M + 28, yy - 3), (W - M - 28, yy - 3)], fill=(31, 47, 78), width=1)
                yy += 10
        y += h + 20

    # footer
    fy = total_h - footer_h
    d.line([(M, fy), (W - M, fy)], fill=(48, 68, 108), width=1)
    d.text((M, fy + 14), '数据来源：data.json「技能表」/「究极技能表」 · 威力 — 表示属性或变化技能', font=H3, fill=MUTED)
    d.text((W - M - 110, fy + 14), f'{page_no}/{page_total}', font=H3, fill=(111, 227, 255))
    path = os.path.join(OUT, f'page{page_no}.png')
    im.save(path, optimize=True)
    print('saved', path, im.size)
    return path

pages = [PETS[i:i + 6] for i in range(0, len(PETS), 6)]
paths = []
for i, group in enumerate(pages, 1):
    paths.append(page(0, group, i, len(pages)))

# gallery html
cards = '\n'.join(
    f'<a class="shot" href="{os.path.basename(p)}" target="_blank"><img src="{os.path.basename(p)}" alt="第{i}页"><span>第 {i} 页 / {len(pages)}</span></a>'
    for i, p in enumerate(paths, 1)
)
html = f'''<!doctype html><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>究极亚比 · 四究极技能</title>
<style>
body{{margin:0;background:#070c18;color:#eaf1ff;font:15px/1.7 system-ui,"Microsoft YaHei",sans-serif}}
header{{padding:28px 22px 12px;max-width:820px;margin:0 auto}}
h1{{margin:0;font-size:24px;color:#ffe096;letter-spacing:1px}}
p{{margin:6px 0;color:#8fa3c8;font-size:13px}}
.wrap{{max-width:820px;margin:0 auto;padding:8px 22px 40px}}
.shot{{display:block;margin:16px 0 28px;text-decoration:none}}
.shot img{{width:100%;display:block;border-radius:14px;border:1px solid #263a5e;box-shadow:0 8px 28px rgba(0,0,0,.45)}}
.shot span{{display:block;margin-top:8px;color:#6fe3ff;font-size:13px;text-align:center}}
.note{{background:#111b31;border:1px solid #263a5e;border-radius:12px;padding:12px 14px;color:#c9d6ee;font-size:13px}}
b{{color:#ffe096}}
</style>
<header>
<h1>究极亚比 · 四究极技能</h1>
<p>23 只亚比 / 92 个究极技能 · 按游戏技能表整理 · 适合手机竖屏查看</p>
</header>
<div class="wrap">
<div class="note">每页 6 只，点图片可看原图。技能数值来自 <b>data.json</b> 的「技能表」与「究极技能表」；<b>威力 —</b> 表示属性/变化技能。</div>
{cards}
</div>'''
open(os.path.join(OUT, 'index.html'), 'w', encoding='utf-8').write(html)
print('gallery ok')
