import json, os
from PIL import Image, ImageDraw, ImageFont

D = json.load(open('/workspace/work/ultimate_skills.json'))
PETS, SK = D['pets'], D['skills']
OUT = '/workspace/work/ultimate_skills_light'
os.makedirs(OUT, exist_ok=True)

W = 1080
M = 36
CARD_W = W - M * 2

F_REG = '/usr/share/fonts/opentype/noto-cjk-otf/NotoSansCJKsc-Regular.otf'
F_BOLD = '/usr/share/fonts/opentype/noto-cjk-otf/NotoSansCJKsc-Bold.otf'
F_BLACK = '/usr/share/fonts/opentype/noto-cjk-otf/NotoSansCJKsc-Black.otf'
F_SERIF = '/usr/share/fonts/opentype/noto-cjk-otf/NotoSerifCJKsc-Bold.otf'
if not os.path.exists(F_SERIF):
    F_SERIF = F_BLACK

def font(path, size):
    return ImageFont.truetype(path, size)

T = font(F_SERIF, 52)
H2 = font(F_REG, 19)
H3 = font(F_REG, 15)
BODY = font(F_REG, 18)
NAME = font(F_BOLD, 29)
IDX = font(F_BOLD, 21)
CHIP = font(F_REG, 16)
CHIPB = font(F_BOLD, 16)

BG1 = (250, 247, 240)
BG2 = (238, 245, 241)
CARD = (255, 255, 255)
CARD_HEAD = (247, 250, 247)
BORDER = (226, 232, 225)
SHADOW = (228, 234, 228)
WHITE = (32, 51, 53)
MUTED = (125, 143, 138)
SUBTLE = (76, 95, 97)
GOLD = (201, 162, 39)
SAGE = (168, 195, 174)
DARKGREEN = (31, 58, 60)

TYPE_COLOR = {
    '攻击': ((251, 234, 230), (176, 82, 59)),
    '特攻': ((242, 234, 251), (118, 87, 160)),
    '属性': ((230, 242, 241), (47, 119, 117)),
}
ATTR_COLOR = ((250, 243, 222), (154, 122, 31))
POWER_COLOR = ((252, 237, 231), (184, 92, 62))
PP_COLOR = ((238, 243, 248), (76, 107, 134))
SPEED_COLOR = ((234, 245, 235), (62, 124, 75))
HIT_COLOR = ((232, 242, 248), (46, 108, 138))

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

def draw_chip(draw, x, y, text, fg, bg):
    w = draw.textlength(text, font=CHIP)
    draw.rounded_rectangle((x, y, x + w + 18, y + 30), radius=8, fill=bg)
    draw.text((x + 9, y + 7), text, font=CHIP, fill=fg)
    return x + w + 18

def draw_skill(draw, x, y, wid, s):
    det = SK[s['name']]
    nx = x
    for ch in s['name']:
        col = GOLD if ch == '★' else DARKGREEN
        draw.text((nx, y), ch, font=NAME, fill=col)
        nx += draw.textlength(ch, font=NAME)

    chips = []
    power = str(det.get('技能威力', '-1'))
    power = '—' if power in ('-1', '0', '') else power
    chips.append((f'威力 {power}', *POWER_COLOR))
    chips.append((det.get('技能系别', '—'), *ATTR_COLOR))
    chips.append((f"PP {s['pp']}", *PP_COLOR))
    typ = det.get('技能类型', '—')
    tbg, tfg = TYPE_COLOR.get(typ, ((240, 243, 238), (100, 115, 110)))
    chips.append((typ, tbg, tfg))
    if int(det.get('技能先发度', '0') or 0) > 0:
        chips.append(('先发', *SPEED_COLOR))
    if str(det.get('技能特殊命中率', '0')) == '100':
        chips.append(('必中', *HIT_COLOR))

    gap = 7
    widths = [draw.textlength(t, font=CHIP) + 18 for t, _, _ in chips]
    total = sum(widths) + gap * (len(chips) - 1)
    cx = x + wid - total
    for (txt, bg, fg), cw in zip(chips, widths):
        draw.rounded_rectangle((cx, y + 2, cx + cw, y + 32), radius=8, fill=bg)
        draw.text((cx + 9, y + 9), txt, font=CHIP, fill=fg)
        cx += cw + gap

    y += 39
    for ln in wrap(det.get('技能介绍', '—'), BODY, wid - 18, draw):
        draw.text((x, y), ln, font=BODY, fill=SUBTLE)
        y += 27
    return y

def card_height(p):
    h = 72
    tmp = ImageDraw.Draw(Image.new('RGB', (10, 10)))
    for s in p['skills']:
        det = SK[s['name']]
        lines = wrap(det.get('技能介绍', '—'), BODY, CARD_W - 92, tmp)
        h += 39 + 27 * len(lines) + 16
    return h + 8

def bg(w, h):
    im = Image.new('RGB', (w, h), BG1)
    d = ImageDraw.Draw(im)
    for y in range(h):
        t = y / max(1, h - 1)
        c = tuple(int(BG1[i] + (BG2[i] - BG1[i]) * t) for i in range(3))
        d.line([(0, y), (w, y)], fill=c)
    ov = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    od = ImageDraw.Draw(ov)
    od.ellipse((-180, -200, 360, 340), fill=(214, 228, 212, 38))
    od.ellipse((w - 260, 200, w + 140, 600), fill=(246, 229, 195, 34))
    od.ellipse((w - 120, h - 260, w + 220, h + 120), fill=(214, 230, 224, 30))
    return Image.alpha_composite(im.convert('RGBA'), ov).convert('RGB')

def page(pets, page_no, page_total):
    head_h = 172
    heights = [card_height(p) for p in pets]
    footer_h = 46
    total_h = head_h + sum(heights) + 20 * (len(pets) - 1) + footer_h + 18
    im = bg(W, total_h)
    d = ImageDraw.Draw(im)

    d.text((M, 34), '究极亚比 · 四究极技能', font=T, fill=DARKGREEN)
    d.text((M, 108), f'{len(PETS)} 只亚比 · 92 个究极技能', font=H2, fill=MUTED)
    badge = f'{page_no:02d} / {page_total:02d}'
    bw = d.textlength(badge, font=CHIPB) + 26
    d.rounded_rectangle((W - M - bw, 46, W - M, 82), radius=10, fill=(255, 255, 255), outline=BORDER)
    d.text((W - M - bw + 13, 55), badge, font=CHIPB, fill=(90, 122, 108))
    d.line([(M, 150), (W - M, 150)], fill=(222, 230, 222), width=1)

    y = head_h
    for gi, p in enumerate(pets):
        h = heights[gi]
        d.rounded_rectangle((M + 1, y + 4, W - M + 1, y + h + 4), radius=18, fill=SHADOW)
        d.rounded_rectangle((M, y, W - M, y + h), radius=18, fill=CARD, outline=BORDER)
        d.rounded_rectangle((M, y + 14, M + 5, y + h - 14), radius=3, fill=SAGE)
        d.rounded_rectangle((M + 5, y, W - M, y + 66), radius=16, fill=CARD_HEAD)
        d.rectangle((M + 5, y + 50, W - M, y + 66), fill=CARD_HEAD)
        d.line([(M, y + 66), (W - M, y + 66)], fill=(234, 239, 233), width=1)

        d.rounded_rectangle((M + 24, y + 15, M + 76, y + 53), radius=9, fill=(226, 239, 230))
        d.text((M + 34, y + 21), str(gi + 1 + (page_no - 1) * 6).zfill(2), font=IDX, fill=(63, 111, 90))
        d.text((M + 94, y + 14), p['pet'], font=NAME, fill=DARKGREEN)
        tag = '4 究极技能'
        tw = d.textlength(tag, font=CHIP) + 18
        d.rounded_rectangle((W - M - tw - 22, y + 19, W - M - 22, y + 49), radius=8, fill=(240, 245, 240))
        d.text((W - M - tw - 13, y + 25), tag, font=CHIP, fill=(122, 143, 135))

        yy = y + 78
        for si, s in enumerate(p['skills']):
            yy = draw_skill(d, M + 28, yy, CARD_W - 56, s)
            if si != 3:
                d.line([(M + 28, yy - 2), (W - M - 28, yy - 2)], fill=(237, 242, 235), width=1)
                yy += 10
        y += h + 20

    fy = total_h - footer_h
    d.line([(M, fy), (W - M, fy)], fill=(222, 230, 222), width=1)
    d.text((M, fy + 12), '数据：游戏技能表 / 究极技能表 · 威力 — 为属性或变化技能', font=H3, fill=(142, 158, 152))
    d.text((W - M - 42, fy + 12), f'{page_no}/{page_total}', font=H3, fill=(90, 122, 108))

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
body{{margin:0;background:#faf7f0;color:#203335;font:15px/1.7 system-ui,"Microsoft YaHei",sans-serif}}
header{{padding:26px 22px 8px;max-width:820px;margin:0 auto}}
h1{{margin:0;font-size:23px;color:#1f3a3c;letter-spacing:1px;font-weight:700}}
p{{margin:6px 0;color:#7d8f8a;font-size:13px}}
.wrap{{max-width:820px;margin:0 auto;padding:6px 22px 36px}}
.shot{{display:block;margin:14px 0 24px;text-decoration:none}}
.shot img{{width:100%;display:block;border-radius:14px;border:1px solid #e2e8e1;box-shadow:0 6px 20px rgba(80,100,90,.10)}}
.shot span{{display:block;margin-top:7px;color:#6f8a80;font-size:13px;text-align:center}}
.note{{background:#fff;border:1px solid #e2e8e1;border-radius:12px;padding:11px 14px;color:#5b6f6b;font-size:13px}}
b{{color:#2f6f5a}}
</style>
<header><h1>究极亚比 · 四究极技能</h1><p>23 只亚比 · 92 个究极技能</p></header>
<div class="wrap">
<div class="note">点图片可看原图。数据来自游戏技能表；<b>威力 —</b> 为属性或变化技能。</div>
{cards}
</div>'''
open(os.path.join(OUT, 'index.html'), 'w', encoding='utf-8').write(html)
print('gallery ok')
