from PIL import Image
import gen_label as G

TARGETS = [
    # file, text, size, cutoff, center, bottom?, areacenter, scale
    ('3805034956', '孵化', 28.5, 58, 37.5, 79.0, 1.22),
    ('3168340070', '天启星盘', 28.0, 78, 66.5, 98.5, 0.889),
    ('3458348368', '仓库', 22.5, 80, 63.0, 96.5, 1.17),
    ('288535618', '背包', 19.0, 40, 34.0, 54.0, 1.846),
]

for fn, text, size, cut, cx, cy, sc in TARGETS:
    im = Image.open(f'fullassets/{fn}.webp').convert('RGBA')
    a = im.copy()
    px = a.load()
    for y in range(cut, a.height):
        for x in range(a.width):
            r, g, b, al = px[x, y]
            px[x, y] = (r, g, b, 0)
    lab = G.render_label(text, size, sc)
    x = int(round(cx - lab.width / 2))
    y = int(round(cy - lab.height / 2))
    a.alpha_composite(lab, (x, y))
    a.save(f'new_{fn}.webp', format='WEBP', lossless=True, quality=100, method=6)
    print(fn, text, 'size', size, 'lab', lab.size, 'at', x, y)

# 对比图：原版 / 新版
files = ['2316322479'] + [t[0] for t in TARGETS]
texts = ['信息卡'] + [t[1] for t in TARGETS]
cell = 300
sheet = Image.new('RGBA', (cell * len(files), 2 * cell), (30, 34, 42, 255))
from PIL import ImageDraw, ImageFont
f = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 14)
d = ImageDraw.Draw(sheet)
for i, fn in enumerate(files):
    newp = f'new_{fn}.webp' if fn != '2316322479' else 'test_info_rebuilt.webp'
    for j, p in enumerate([f'fullassets/{fn}.webp', newp]):
        im = Image.open(p).convert('RGBA')
        z = min(2.0, (cell - 20) / im.width, (cell - 40) / im.height)
        im = im.resize((int(im.width * z), int(im.height * z)), Image.LANCZOS)
        sheet.alpha_composite(im, (i * cell + (cell - im.width) // 2, j * cell + 30))
    d.text((i * cell + 8, 6), f'{texts[i]}  上:原版  下:新版', font=f, fill=(255, 255, 255, 255))
sheet.save('cmp_all_labels.png')
