import json, copy, os
from PIL import Image

SRC = '/workspace/work/tmp/pack/assets/www/data.json'
DST = '/workspace/work/tmp/out/data.json'
IMG_DIR = '/workspace/work/slim/assets/www/assets/images'
OUT_IMG = '/workspace/work/tmp/pack/assets/www/assets/images'

d = json.load(open(SRC, encoding='utf-8'))
pr = d['project']
O, LY, SH = pr[3], pr[5], pr[6]
sheet = [s for s in SH if s[0] == '究极版本挑战'][0]

# 地图图标对象 -> 版本界面名
ICONS = {
    2532: '焰照冰渊', 2533: '青辉龙吟', 2534: '沧流玄凌', 2535: '紫羽红莲',
    2536: '至高荣耀', 2537: '至高荣耀', 2538: '至高荣耀', 2539: '至高荣耀',
    2540: '日月辉耀', 1973: '六芒神迹',
}

used = set()
def collect(x):
    if isinstance(x, list):
        for y in x: collect(y)
    elif isinstance(x, int) and x >= 1_700_000_000_000_000:
        used.add(x)
collect(pr[6]); collect(O); collect(LY)
nid = [1_799_200_000_000_000]
def newsid():
    while nid[0] in used: nid[0] += 1
    v = nid[0]; used.add(v); nid[0] += 1
    return v

# ---- 生成按下态（缩小）图片 ----
press_cache = {}
press_no = [2761000001]
def press_image(path):
    if path in press_cache: return press_cache[path]
    src = os.path.join(IMG_DIR, os.path.basename(path))
    im = Image.open(src).convert('RGBA')
    w, h = im.size
    small = im.resize((max(1, int(w * 0.88)), max(1, int(h * 0.88))), Image.LANCZOS)
    canvas = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    canvas.alpha_composite(small, ((w - small.width) // 2, (h - small.height) // 2))
    name = '%d.webp' % press_no[0]; press_no[0] += 1
    canvas.save(os.path.join(OUT_IMG, name), 'WEBP', quality=95, method=4)
    info = ('assets/images/' + name, os.path.getsize(os.path.join(OUT_IMG, name)), w, h)
    press_cache[path] = info
    print('pressed img', name, w, h)
    return info

def add_press(obj):
    for a in obj[7]:
        if a[0] != 'pressed': continue
        f = a[7][0]
        p, size, w, h = press_image(f[0])
        f[0] = p; f[1] = size; f[4] = w; f[5] = h
        f[13] = [-0.5, -0.5, w, w, h]

for oidx in ICONS:
    add_press(O[oidx])

# ---- 重写点击事件：打开对应版本究极挑战活动界面 ----
tail = sheet[1][-10:]
assert [e[5][0][0] for e in tail] == [2532, 2533, 2534, 2535, 2536, 2537, 2538, 2539, 2540, 1973], [e[5][0][0] for e in tail]
for e in tail:
    obj = e[5][0][0]
    ts = e[4]
    ver = ICONS[obj]
    new = [0, None, False, None, ts,
           [[obj, 29, None, 1, False, False, False, newsid(), False]],
           [[30, 30, None, newsid(), False, [[1, [2, '功能界面创建']], [13, [7, [2, ver]]]]]],
           []]
    sheet[1][sheet[1].index(e)] = new

json.dump(d, open(DST, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
for obj, ver in ICONS.items(): print(obj, ver, '->', O[obj][0])
print('ok')
