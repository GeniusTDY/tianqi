import json, os
from PIL import Image, ImageDraw, ImageFont

D = json.load(open('/workspace/work/ultimate_skills.json'))
PETS, SK = D['pets'], D['skills']
OUT = '/workspace/work/ultimate_skills_minimal'
os.makedirs(OUT, exist_ok=True)

W = 1080
M = 40
CARD_W = W - M * 2

F_REG = '/usr/share/fonts/opentype/noto-cjk-otf/NotoSansCJKsc-Regular.otf'
F_BOLD = '/usr/share/fonts/opentype/noto-cjk-otf/NotoSansCJKsc-Bold.otf'
F_SERIF = '/usr/share/fonts/opentype/noto-cjk-otf/NotoSerifCJKsc-Bold.otf'
if not os.path.exists(F_SERIF):
    F_SERIF = F_BOLD

def font(path, size):
    return ImageFont.truetype(path, size)

T = font(F_SERIF, 48)
SUB = font(F_REG, 18)
NAME = font(F_BOLD, 27)
SKILL = font(F_BOLD, 22)
META = font(F_REG, 14)
BODY = font(F_REG, 16)
FOOT = font(F_REG, 13)
PAGE = font(F_REG, 14)

BG1 = (249, 247, 242)
BG2 = (240, 245, 241)
CARD = (255, 255, 255)
BORDER = (229, 234, 228)
SHADOW = (230, 235, 229)
INK = (31, 54, 56)
SUBTLE = (82, 100, 102)
MUTED = (133, 150, 144)
GOLD = (194, 156, 44)
SAGE = (150, 179, 158)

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

def wrap_balanced(text, fnt, maxw, draw):
    lines = wrap(text, fnt, maxw, draw)
    if len(lines) == 2 and len(lines[-1]) <= 2:
        for cut in (50, 70, 90, 110):
            l2 = wrap(text, fnt, maxw - cut, draw)
            if len(l2) == 2 and len(l2[-1]) >= 3:
                return l2
    return lines

def bg(w, h):
    im = Image.new('RGB', (w, h), BG1)
    d = ImageDraw.Draw(im)
    for y in range(h):
        t = y / max(1, h - 1)
        c = tuple(int(BG1[i] + (BG2[i] - BG1[i]) * t) for i in range(3))
        d.line([(0, y), (w, y)], fill=c)
    ov = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    od = ImageDraw.Draw(ov)
    od.ellipse((-240, -240, 360, 360), fill=(214, 228, 212, 26))
    od.ellipse((w - 220, h - 300, w + 220, h + 140), fill=(246, 230, 198, 24))
    return Image.alpha_composite(im.convert('RGBA'), ov).convert('RGB')

def meta_text(s):
    det = SK[s['name']]
    power = str(det.get('技能威力', '-1'))
    power = '—' if power in ('-1', '0', '') else power
    parts = [f'威力 {power}', det.get('技能系别', '—'), f"PP {s['pp']}", det.get('技能类型', '—')]
    if int(det.get('技能先发度', '0') or 0) > 0:
        parts.append('先发')
    if str(det.get('技能特殊命中率', '0')) == '100':
        parts.append('必中')
    return ' · '.join(parts)

def card_height():
    return 64 + 4 * 88 + 10

CARD_H = card_height()

def draw_card(d, x, y, idx, p):
    w = CARD_W
    h = CARD_H
    d.rounded_rectangle((x + 2, y + 4, x + w + 2, y + h + 4), radius=16, fill=SHADOW)
    d.rounded_rectangle((x, y, x + w, y + h), radius=16, fill=CARD, outline=BORDER)

    # header
    d.text((x + 26, y + 18), str(idx).zfill(2), font=META, fill=SAGE)
    d.text((x + 64, y + 12), p['pet'], font=NAME, fill=INK)
    d.line([(x + 26, y + 60), (x + w - 26, y + 60)], fill=(237, 242, 235), width=1)

    yy = y + 70
    for si, s in enumerate(p['skills']):
        det = SK[s['name']]
        # name
        nx = x + 26
        for ch in s['name']:
            col = GOLD if ch == '★' else INK
            d.text((nx, yy), ch, font=SKILL, fill=col)
            nx += d.textlength(ch, font=SKILL)
        # meta right
        meta = meta_text(s)
        mw = d.textlength(meta, font=META)
        d.text((x + w - 26 - mw, yy + 5), meta, font=META, fill=MUTED)
        # description, fixed two lines
        lines = wrap_balanced(det.get('技能介绍', '—'), BODY, w - 52, d)
        ly = yy + 32
        for ln in lines[:2]:
            d.text((x + 26, ly), ln, font=BODY, fill=SUBTLE)
            ly += 24
        if si != 3:
            d.line([(x + 26, yy + 82), (x + w - 26, yy + 82)], fill=(240, 244, 238), width=1)
        yy += 88

def page(pets, page_no, page_total):
    head_h = 166
    footer_h = 44
    total_h = head_h + len(pets) * CARD_H + 14 * (len(pets) - 1) + footer_h + 16
    im = bg(W, total_h)
    d = ImageDraw.Draw(im)

    d.text((M, 34), '究极亚比 · 四究极技能', font=T, fill=INK)
    d.text((M, 104), f'{len(PETS)} 只亚比 · 92 个究极技能', font=SUB, fill=MUTED)
    badge = f'{page_no:02d} / {page_total:02d}'
    bw = d.textlength(badge, font=PAGE) + 24
    d.rounded_rectangle((W - M - bw, 44, W - M, 78), radius=9, fill=(255, 255, 255), outline=BORDER)
    d.text((W - M - bw + 12, 53), badge, font=PAGE, fill=(105, 135, 120))
    d.line([(M, 146), (W - M, 146)], fill=(224, 231, 223), width=1)

    y = head_h
    for i, p in enumerate(pets):
        draw_card(d, M, y, i + 1 + (page_no - 1) * 6, p)
        y += CARD_H + 14

    fy = total_h - footer_h
    d.line([(M, fy), (W - M, fy)], fill=(224, 231, 223), width=1)
    d.text((M, fy + 12), '数据：游戏技能表 / 究极技能表 · 威力 — 为属性或变化技能', font=FOOT, fill=(145, 160, 154))
    d.text((W - M - 38, fy + 12), f'{page_no}/{page_total}', font=FOOT, fill=(105, 135, 120))

    path = os.path.join(OUT, f'page{page_no}.png')
    im.save(path, optimize=True)
    print('saved', path, im.size)
    return path

pages = [PETS[i:i + 6] for i in range(0, len(PETS), 6)]
paths = [page(g, i, len(pages)) for i, g in enumerate(pages, 1)]

cards = '\n'.join(
    f'<a class="shot" href="{os.path.basename(p)}" target="_blank"><img src="{os.path.basename(p)}" alt="第{i}页"><span>第 {i} 页 / {len(pages)}</span></a>'
    for i, p in enumerate(paths, 1)
)
html = f'''<!doctype html><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>究极亚比 · 四究极技能</title>
<style>
body{{margin:0;background:#f9f7f2;color:#1f3638;font:15px/1.7 system-ui,"Microsoft YaHei",sans-serif}}
header{{padding:26px 22px 6px;max-width:820px;margin:0 auto}}
h1{{margin:0;font-size:23px;color:#1f3638;letter-spacing:1px;font-weight:700}}
p{{margin:6px 0;color:#859690;font-size:13px}}
.wrap{{max-width:820px;margin:0 auto;padding:6px 22px 36px}}
.shot{{display:block;margin:14px 0 24px;text-decoration:none}}
.shot img{{width:100%;display:block;border-radius:14px;border:1px solid #e5eae4;box-shadow:0 6px 18px rgba(80,100,90,.08)}}
.shot span{{display:block;margin-top:7px;color:#6f8a80;font-size:13px;text-align:center}}
.note{{background:#fff;border:1px solid #e5eae4;border-radius:12px;padding:11px 14px;color:#5b6f6b;font-size:13px}}
</style>
<header><h1>究极亚比 · 四究极技能</h1><p>23 只亚比 · 92 个究极技能</p></header>
<div class="wrap"><div class="note">点图片可看原图。</div>{cards}</div>'''
open(os.path.join(OUT, 'index.html'), 'w', encoding='utf-8').write(html)
print('gallery ok')
