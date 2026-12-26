import json, hashlib, zipfile, os

d = json.load(open('data.json', encoding='utf-8'))
# (action SID, 原 y, 新 y)
plan = [
    (1787158142035000, 350, 330),  # 2061 究极挑战版本活动 面板
    (1787156950906000, 125, 105),  # 2062 关闭按钮
    (1787156809698000, 285, 265),  # 2443 六芒神迹按钮_究极
    (1787157209361000, 285, 265),  # 1941 焰照冰渊版本
    (1787157231022000, 285, 265),  # 2034 青辉龙吟按钮
    (1787157343565000, 285, 265),  # 2052 紫羽红莲版本按钮
    (1788097592692000, 410, 390),  # 2078 沧流玄凌按钮
    (1788097618015000, 410, 390),  # 2014 至高荣耀按钮
    (1793434523960000, 410, 390),  # 2126 日月辉耀按钮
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
    params = a[5]
    # params: [[4, obj], [5, [2, "功能界面放置"]], [0, x], [0, y]]
    xexpr = params[2]; yexpr = params[3]
    assert xexpr[0] == 0 and xexpr[1][0] == 0
    assert yexpr[0] == 0 and yexpr[1][0] == 0 and yexpr[1][1] == oy, (sid, yexpr)
    yexpr[1][1] = ny
    print('moved', obj, d['project'][3][obj][0], 'y', oy, '->', ny)

out = json.dumps(d, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
open('data.json', 'wb').write(out)
print('written', len(out), hashlib.md5(out).hexdigest())
