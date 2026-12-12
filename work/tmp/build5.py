import json, copy

SRC = '/workspace/work/tmp/p3.11.377/assets/www/data.json'
DST = '/workspace/work/tmp/out/data.json'
d = json.load(open(SRC, encoding='utf-8'))
pr = d['project']
O, LY, SH = pr[3], pr[5], pr[6]

used = set()
def collect(x):
    if isinstance(x, list):
        for y in x: collect(y)
    elif isinstance(x, int) and x >= 1_700_000_000_000_000:
        used.add(x)
collect(pr[6])
sid_next = [1_799_000_000_000_000]
def newsid():
    while sid_next[0] in used: sid_next[0] += 1
    v = sid_next[0]; used.add(v); sid_next[0] += 1
    return v

ROLE_SRC = {'背包': 1780, '仓库': 1781, '治疗': 1782}
ROLE_ORDER = ['治疗', '背包', '仓库']
# 每关 3 个图标的屏幕坐标（治疗, 背包, 仓库）
POS = {
    '1': [(496.4, 624.2), (567.2, 624.3), (640.9, 624.3)],
    '2': [(496.3, 619.4), (567.1, 619.4), (640.8, 619.4)],
    '3': [(493.1, 615.7), (564.3, 615.7), (637.8, 615.6)],
    '4': [(489.2, 618.5), (560.2, 618.6), (633.6, 618.6)],
    '5': [(676.3, 613.0), (747.4, 612.9), (820.9, 613.1)],
}

lay12 = LY[37][6][12]
old = {i[1]: copy.deepcopy(i) for i in lay12[14] if i[1] in (1780, 1781, 1782)}

new_ids = {}
for k in ['1', '2', '3', '4', '5']:
    for role in ROLE_ORDER:
        src = ROLE_SRC[role]
        obj = copy.deepcopy(O[src])
        obj[0] = '%s_阿波罗第%s关' % (O[src][0], k)
        obj[11] = newsid()
        obj[7][2][6] = newsid()
        new_ids[(k, role)] = len(O)
        O.append(obj)

lay12[14] = [i for i in lay12[14] if i[1] not in (1780, 1781, 1782)]
uid = 23000
for k in ['1', '2', '3', '4', '5']:
    for idx, role in enumerate(ROLE_ORDER):
        tpl = old[ROLE_SRC[role]]
        loc = list(tpl[0]); loc[0], loc[1] = POS[k][idx]
        lay12[14].append([loc, new_ids[(k, role)], uid, [], [], copy.deepcopy(tpl[5])])
        uid += 1

def setvis(o, v, ts):
    return [o, 81, None, ts, False, [[3, 1 if v else 0]]]
def cmpframe(name, ts):
    return [1978, 121, None, 0, False, False, False, ts, False, [[1, [2, name]]]]

sheet = [e for e in SH if e[0] == '究极版本挑战'][0]
for frame in ['主界面', '1', '2', '3', '4', '5']:
    acts = []
    for k in ['1', '2', '3', '4', '5']:
        for role in ROLE_ORDER:
            acts.append(setvis(new_ids[(k, role)], k == frame, newsid()))
    sheet[1].append([0, None, False, None, newsid(), [cmpframe(frame, newsid())], acts])

btn = [e for e in SH if e[0] == '副本通用按钮'][0]
def gather(x, out):
    if isinstance(x, list):
        if len(x) >= 7 and x[0] == 0 and isinstance(x[5], list) and isinstance(x[6], list):
            out.append(x)
            for y in x[7:]: gather(y, out)
        else:
            for y in x: gather(y, out)
allEv = []; gather(btn[1], allEv)
src_ev = {}
for e in allEv:
    for c in e[5]:
        if isinstance(c, list) and c and isinstance(c[0], int) and c[0] in (1780, 1781, 1782):
            src_ev.setdefault(c[0], e)

def reseed(x, mp):
    if isinstance(x, list): return [reseed(y, mp) for y in x]
    if isinstance(x, int) and x >= 1_700_000_000_000_000:
        if x not in mp: mp[x] = newsid()
        return mp[x]
    return x

for k in ['1', '2', '3', '4', '5']:
    for role in ROLE_ORDER:
        src = ROLE_SRC[role]; nid = new_ids[(k, role)]
        ev = copy.deepcopy(src_ev[src])
        for c in ev[5]:
            if isinstance(c, list) and c and c[0] == src: c[0] = nid
        btn[1].append(reseed(ev, {}))

json.dump(d, open(DST, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print('objects', len(O), 'layer12', len(lay12[14]), 'sheet', len(sheet[1]), 'btn', len(btn[1]))
