import json, copy

SRC = '/workspace/work/tmp/out/data.json'
DST = '/workspace/work/tmp/out3_data.json'

d = json.load(open(SRC, encoding='utf-8'))
LY = d['project'][5]
O = d['project'][3]

# 同一活动界面覆盖的其它地图：布局下标 -> 复用已有图标对象
ADD = [
    (22, 2532, 474.6, 120.9, '焰照冰渊'),  # 白皇殿 -> 白皇星焰
    (23, 2533, 481.6, 106.7, '青辉龙吟'),  # 龙皇殿 -> 龙皇辉斗
    (24, 2535, 478.9, 112.2, '紫羽红莲'),  # 雀皇殿 -> 雀皇紫辰
    (25, 2534, 470.4, 129.3, '沧流玄凌'),  # 玄皇殿 -> 玄皇耀凌
]

maxuid = 0
for L in LY:
    for layer in L[6]:
        if isinstance(layer, list) and len(layer) > 14:
            for inst in layer[14]:
                if isinstance(inst, list) and len(inst) > 2 and isinstance(inst[2], int):
                    maxuid = max(maxuid, inst[2])
uid = max(maxuid, 30001) + 1

PARAMS = [True, '', True, [1, 1, 1, 1], 28, 'arial', 'center', 'none', '', '', {'isEditMode': False}]

for li, oidx, cy, dh, ver in ADD:
    loc = [60, cy, 0, 120.0, dh, 0, 0, 1, 0.5, 0.5, 0, 0, [], [], True]
    inst = [loc, oidx, uid, [[ver, '版本名']], [], copy.deepcopy(PARAMS)]
    uid += 1
    layer = [l for l in LY[li][6] if l[0] == '地图背景'][0]
    layer[14].append(inst)
    print(LY[li][0], O[oidx][0], ver, loc[:5])

json.dump(d, open(DST, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
