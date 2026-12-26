import json, hashlib, zipfile, os

d = json.load(open('data.json', encoding='utf-8'))
plan = [
    (1787158142035000, 330, 325),  # 2061 面板
    (1787156950906000, 105, 100),  # 2062 关闭按钮
    (1787156809698000, 265, 260),  # 2443
    (1787157209361000, 265, 260),  # 1941
    (1787157231022000, 265, 260),  # 2034
    (1787157343565000, 265, 260),  # 2052
    (1788097592692000, 390, 385),  # 2078
    (1788097618015000, 390, 385),  # 2014
    (1793434523960000, 390, 385),  # 2126
]
found = {}
def scan(ev):
    if not isinstance(ev, list) or len(ev) < 5: return
    acts = ev[6] if len(ev) > 6 and isinstance(ev[6], list) else []
    for a in acts:
        if isinstance(a, list) and len(a) >= 6 and a[1] == 54 and isinstance(a[5], list):
            for p in a[5]:
                if isinstance(p, list) and len(p) > 1 and p[0] == 4:
                    found.setdefault(a[3], []).append((a, p[1]))
    subs = ev[7] if len(ev) > 7 and isinstance(ev[7], list) else []
    for s in subs: scan(s)

for sh in d['project'][6]:
    if isinstance(sh, list) and len(sh) > 1:
        for e in sh[1]: scan(e)

for sid, oy, ny in plan:
    hits = found.get(sid, [])
    assert len(hits) == 1, (sid, len(hits))
    a, obj = hits[0]
    yexpr = a[5][3]
    assert yexpr[0] == 0 and yexpr[1][0] == 0 and yexpr[1][1] == oy, (sid, yexpr)
    yexpr[1][1] = ny
    print('moved', obj, d['project'][3][obj][0], 'y', oy, '->', ny)

out = json.dumps(d, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
open('data.json', 'wb').write(out)
print('written', len(out), hashlib.md5(out).hexdigest())
