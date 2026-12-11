import json, os

SRC = '/workspace/work/dl/b313/assets/www/data.json'
DST = '/workspace/work/dl/b314/assets/www'
os.makedirs(DST, exist_ok=True)

o = json.load(open(SRC))
p = o['project']
els = p[3]
lays = p[5]

TARGET = {
    2502: (848.5, 58, 110, 116),
    2503: (1124, 190, 100, 117),
    2504: (988.75, 189, 117, 117),
    860: (202, 61, 130, 111),
}

def name(i):
    try:
        return str(els[i][0])
    except Exception:
        return '?'

changed = 0
scenes = 0
warn = []
for li, lay in enumerate(lays):
    touched = False
    for gi, grp in enumerate(lay[6]):
        if not isinstance(grp, list) or len(grp) < 15:
            continue
        insts = grp[14]
        for it in insts:
            if not (isinstance(it, list) and len(it) >= 3 and isinstance(it[1], int)):
                continue
            eid = it[1]
            if eid not in TARGET:
                continue
            x, y, w, h = TARGET[eid]
            r = it[0]
            if (r[0], r[1], r[3], r[4]) != (x, y, w, h):
                r[0], r[1], r[3], r[4] = x, y, w, h
                changed += 1
            touched = True
        # 碰撞检查：新位置是否压到同层的其他 UI
        newrects = [(it[1], it[0]) for it in insts
                    if isinstance(it, list) and len(it) >= 3 and isinstance(it[1], int)
                    and it[1] in (2503, 2504)]
        for eid, r in newrects:
            x1, y1 = r[0] - r[3] / 2, r[1] - r[4] / 2
            x2, y2 = r[0] + r[3] / 2, r[1] + r[4] / 2
            for other in insts:
                if not (isinstance(other, list) and len(other) >= 3 and isinstance(other[1], int)):
                    continue
                if other is None or other[1] in TARGET:
                    continue
                orr = other[0]
                ox1, oy1 = orr[0] - orr[3] / 2, orr[1] - orr[4] / 2
                ox2, oy2 = orr[0] + orr[3] / 2, orr[1] + orr[4] / 2
                if x1 < ox2 and ox1 < x2 and y1 < oy2 and oy1 < y2:
                    warn.append((li, lay[0], name(eid), name(other[1])))
    if touched:
        scenes += 1

print('scenes with entry icons', scenes, 'instances updated', changed)
print('collisions:', len(warn))
for w in warn[:15]:
    print('  ', w)

json.dump(o, open(DST + '/data.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print('written')
