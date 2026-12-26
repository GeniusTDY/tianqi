import json, hashlib, os, shutil

SRC = 'cur827/assets/www/data.json'
DST_DIR = 'cur828/assets/www'
DST = DST_DIR + '/data.json'

with open(SRC, encoding='utf-8') as f:
    D = json.load(f)
P = D['project']
L = P[5][0]


def arr(tid):
    for o in L[7]:
        if isinstance(o, list) and len(o) > 5 and o[1] == tid:
            return o
    raise KeyError(tid)


def walk(evs):
    for x in evs if isinstance(evs, list) else []:
        if isinstance(x, list) and len(x) in (7, 8) and isinstance(x[5], list) and isinstance(x[6], list):
            yield x
            if len(x) > 7:
                yield from walk(x[7])


def find_event(sid):
    for si in range(len(P[6])):
        for e in walk(P[6][si][1]):
            if e[4] == sid:
                return si, e
    raise KeyError(sid)


# ---------- 1. 复苏之轮：修复技能类型尾空格 ----------
rows = arr(1543)[5][4][0]
assert rows[401][0] == '复苏之轮' and rows[401][5] == '属性 ', rows[401]
rows[401][5] = '属性'

# ---------- 2. 复苏之轮：修复属性技能结算方式条件（0 -> 0,3） ----------
_, c = find_event(1790341283910683)
cond = c[5][1]
assert cond[0] == -1 and cond[1] == 41
assert cond[9][0] == [7, [12, [23, '效果结算方式'], [0, 0]]], cond[9]
cond[9][0] = [7, [11, [12, [23, '效果结算方式'], [0, 0]], [12, [23, '效果结算方式'], [0, 3]]]]

# ---------- 3. 复苏之轮：补齐描述中的特攻+1 ----------
_, ev_player = find_event(1790341283910681)
assert ev_player[6] == [], ev_player[6]
ev_player[6].append([
    30, 30, None, 1803000000000003, False, [
        [1, [2, '属性提升']],
        [13,
         [7, [23, '效果使用者']],
         [7, [0, 0]], [7, [0, 0]], [7, [0, 1]], [7, [0, 0]],
         [7, [0, 0]], [7, [0, 0]], [7, [0, 0]], [7, [0, 0]],
         [7, [18, [12, [23, '效果结算方式'], [0, 3]], [0, 1], [23, '效果结算方式']]]]
    ]
])

# ---------- 4. 无限之拳：合并重复的 switch 分支 ----------
_, sw = find_event(1790341283913452)


def cname(case):
    try:
        return case[5][0][-1][0][1][1]
    except Exception:
        return None


wq_cases = [x for x in sw[7] if isinstance(x, list) and len(x) in (7, 8) and cname(x) == '无限之拳']
assert len(wq_cases) == 2, len(wq_cases)
case_cfg = next(x for x in wq_cases if x[4] == 1802000000000057)
case_stop = next(x for x in wq_cases if x[4] == 1802000000000080)
assert case_cfg[6] == [] and len(case_stop[6]) == 1 and case_stop[6][0][0] == 490, (case_cfg[6], case_stop[6])
case_cfg[6].append(case_stop[6][0])
sw[7].remove(case_stop)

# ---------- 保存 ----------
os.makedirs(DST_DIR, exist_ok=True)
out = json.dumps(D, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
with open(DST, 'wb') as f:
    f.write(out)

print('saved', DST, len(out), hashlib.md5(out).hexdigest())
print('1543 meta', arr(1543)[5][:4], 'row401', rows[401])
print('switch cases', len(sw[7]))

# ---------- 校验 ----------
D2 = json.loads(open(DST, encoding='utf-8').read())
P2 = D2['project']


def walk2(evs):
    for x in evs if isinstance(evs, list) else []:
        if isinstance(x, list) and len(x) in (7, 8) and isinstance(x[5], list) and isinstance(x[6], list):
            yield x
            if len(x) > 7:
                yield from walk2(x[7])


all_ev = [e for si in range(len(P2[6])) for e in walk2(P2[6][si][1])]
sids = [e[4] for e in all_ev]
from collections import Counter
base = json.load(open(SRC, encoding='utf-8'))
base_sids = [e[4] for si in range(len(base['project'][6])) for e in walk2(base['project'][6][si][1])]
base_dups = {k for k, v in Counter(base_sids).items() if v > 1}
dups2 = {k for k, v in Counter(sids).items() if v > 1}
assert dups2 <= base_dups, dups2 - base_dups
new_sid = 1803000000000003
s = open(DST, encoding='utf-8').read()
assert s.count(str(new_sid)) == 1
assert open(SRC, encoding='utf-8').read().count(str(new_sid)) == 0
assert s.count('"属性 "') == 0
# 确认无限之拳只剩 1 个分支且带 490 写动作
sw2 = None
for si in range(len(P2[6])):
    for e in walk2(P2[6][si][1]):
        if e[4] == 1790341283913452:
            sw2 = (si, e)
wq = [x for x in sw2[1][7] if isinstance(x, list) and len(x) in (7, 8) and cname(x) == '无限之拳']
assert len(wq) == 1 and len(wq[0][6]) == 1 and wq[0][6][0][0] == 490
print('validated ok, events', len(all_ev))
