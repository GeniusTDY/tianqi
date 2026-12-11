import json, os

SRC = '/workspace/work/dl/b311/assets/www/data.json'
DSTDIR = '/workspace/work/dl/b312/assets/www'
os.makedirs(DSTDIR, exist_ok=True)

o = json.load(open(SRC))
p = o['project']
ui = p[5][15][6][2][14]

# 2502 王牌风暴：放大（96x102 -> 103x109，保持 137:145 比例）
# 2504 挑战之路：下移 5px
# 860  天启之巅：左移 5px
MOVES = {
    2502: {'w': 103, 'h': 109},
    2504: {'dy': 5},
    860: {'dx': -5},
}

for it in ui:
    if not isinstance(it, list) or len(it) < 3:
        continue
    eid = it[1]
    if eid not in MOVES:
        continue
    m = MOVES[eid]
    r = it[0]
    if 'dx' in m:
        r[0] = r[0] + m['dx']
    if 'dy' in m:
        r[1] = r[1] + m['dy']
    if 'w' in m:
        r[3] = m['w']
        r[4] = m['h']
    print('updated', eid, 'x', r[0], 'y', r[1], 'w', r[3], 'h', r[4])

for it in ui:
    if isinstance(it, list) and len(it) >= 3 and it[1] in (860, 861, 851, 2502, 2503, 2504):
        r = it[0]
        print('  ref', it[1], 'x', r[0], 'y', r[1], 'w', r[3], 'h', r[4])

json.dump(o, open(DSTDIR + '/data.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print('written')
