import json, shutil, os

SRC = '/workspace/work/dl/b310/assets/www/data.json'
DSTDIR = '/workspace/work/dl/b311/assets/www'
os.makedirs(DSTDIR, exist_ok=True)

o = json.load(open(SRC))
p = o['project']
lay = p[5][15]          # 我的家园
ui = lay[6][2][14]      # UI界面 图层实例

POS = {
    # 王牌风暴：与究极挑战同高（102），保持原始宽高比 137:145
    2502: (848.5, 58, 96, 102),
    # 天启之塔：移到剧情图标(1124,63)下方
    2503: (1124, 190, 100, 117),
    # 挑战之路：移到究极挑战图标(988.75,58)下方
    2504: (988.75, 184, 110, 110),
}

hit = set()
for it in ui:
    if not isinstance(it, list) or len(it) < 3:
        continue
    eid = it[1]
    if eid in POS:
        x, y, w, h = POS[eid]
        r = it[0]
        r[0] = x
        r[1] = y
        r[3] = w
        r[4] = h
        hit.add(eid)
        print('moved', eid, '->', [r[0], r[1], r[3], r[4]])
missing = set(POS) - hit
assert not missing, 'missing instances: %s' % missing

# 参考基准（未改动）用于输出核对
for it in ui:
    if isinstance(it, list) and len(it) >= 3 and it[1] in (851, 861, 859, 860, 862, 2502, 2503, 2504):
        r = it[0]
        print('  ref', it[1], 'x', r[0], 'y', r[1], 'w', r[3], 'h', r[4])

json.dump(o, open(DSTDIR + '/data.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print('written')
