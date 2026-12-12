import json, copy, os

SRC = '/workspace/work/tmp/out/data.json'
DST = '/workspace/work/tmp/out2_data.json'
IMG_DIR = '/workspace/work/slim/assets/www/assets/images'

d = json.load(open(SRC, encoding='utf-8'))
pr = d['project']
O, LY, SH = pr[3], pr[5], pr[6]

# 每个地图：布局下标, 入口对象(点击后打开该挑战界面), 图标图片, 版本名
MAPS = [
    (33, 1940, '461039422.webp',  '焰照冰渊'),
    (34, 2037, '1745520706.webp', '青辉龙吟'),
    (35, 2076, '1202724356.webp', '沧流玄凌'),
    (36, 2053, '2345755411.webp', '紫羽红莲'),
    (37, 1977, '1758913243.webp', '至高荣耀'),
    (38, 1994, '1758913243.webp', '至高荣耀'),
    (39, 2000, '1758913243.webp', '至高荣耀'),
    (40, 2012, '1758913243.webp', '至高荣耀'),
    (41, 2130, '1406550560.webp', '日月辉耀'),
]

# ---- 收集已用 id ----
used = set()
def collect(x):
    if isinstance(x, list):
        for y in x: collect(y)
    elif isinstance(x, int) and x >= 1_700_000_000_000_000:
        used.add(x)
collect(pr[6]); collect(O); collect(LY)
nid = [1_799_100_000_000_000]
def newsid():
    while nid[0] in used: nid[0] += 1
    v = nid[0]; used.add(v); nid[0] += 1
    return v

# ---- 实例 uid ----
maxuid = 0
for L in LY:
    for layer in L[6]:
        if isinstance(layer, list) and len(layer) > 14:
            for inst in layer[14]:
                if isinstance(inst, list) and len(inst) > 2 and isinstance(inst[2], int):
                    maxuid = max(maxuid, inst[2])
uidc = [max(maxuid, 30001) + 1]

TPL = O[1973]  # 六芒神迹按钮

def find_click_event(sheet, obj):
    """找到以 obj 点击为条件的事件树（顶层优先，其次子事件）"""
    def scan(evs):
        for e in evs:
            if not isinstance(e, list) or len(e) < 6: continue
            if isinstance(e[5], list):
                for c in e[5]:
                    if isinstance(c, list) and len(c) > 1 and c[0] == obj and c[1] == 29:
                        return e
            if len(e) > 7 and isinstance(e[7], list):
                r = scan(e[7])
                if r: return r
        return None
    return scan(sheet[1])

def reseed(x):
    if isinstance(x, list): return [reseed(y) for y in x]
    if isinstance(x, int) and x >= 1_700_000_000_000_000: return newsid()
    return x

def make_icon_object(img, name):
    obj = copy.deepcopy(TPL)
    obj[0] = name
    obj[3] = [newsid()]
    obj[11] = newsid()
    size = os.path.getsize(os.path.join(IMG_DIR, img))
    from PIL import Image
    w, h = Image.open(os.path.join(IMG_DIR, img)).size
    for anim in obj[7]:
        anim[6] = newsid()
        if anim[0] == 'disabled':
            continue
        f = anim[7][0]
        f[0] = 'assets/images/' + img
        f[1] = size
        f[4] = w
        f[5] = h
        f[13] = [-0.5, -0.5, w, w, h]
    return obj, w, h

sheet_name_126 = [s for s in SH if s[0] == '究极版本挑战'][0]

log = []
for li, entrance, img, ver in MAPS:
    obj, iw, ih = make_icon_object(img, '究极挑战入口_%s' % ver)
    oidx = len(O)
    O.append(obj)
    dw = 120.0
    dh = round(120.0 * ih / iw, 1)
    if dh > 130: dh = 130.0
    cy = round(535 - dh / 2.0, 1)
    loc = [60, cy, 0, dw, dh, 0, 0, 1, 0.5, 0.5, 0, 0, [], [], True]
    inst = [loc, oidx, uidc[0], [[ver, '版本名']], [], copy.deepcopy([True, '', True, [1, 1, 1, 1], 28, 'arial', 'center', 'none', '', '', {'isEditMode': False}])]
    uidc[0] += 1
    layer = [l for l in LY[li][6] if l[0] == '地图背景'][0]
    layer[14].append(inst)

    ev = find_click_event(sheet_name_126, entrance)
    assert ev is not None, (li, entrance)
    ev2 = reseed(copy.deepcopy(ev))
    for c in ev2[5]:
        if isinstance(c, list) and len(c) > 1 and c[1] == 29:
            c[0] = oidx
    sheet_name_126[1].append(ev2)
    log.append((LY[li][0], ver, img, oidx, dw, dh, cy))

# 奇灵神树：给已有 1973 图标补上点击事件（打开神照修罗王挑战界面）
ev = find_click_event(sheet_name_126, 1948)
assert ev is not None
ev2 = reseed(copy.deepcopy(ev))
for c in ev2[5]:
    if isinstance(c, list) and len(c) > 1 and c[1] == 29:
        c[0] = 1973
sheet_name_126[1].append(ev2)

json.dump(d, open(DST, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
for row in log: print(row)
print('objects', len(O), 'events', len(sheet_name_126[1]))
