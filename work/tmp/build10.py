import json

SRC = '/workspace/work/tmp/out/data.json'
DST = '/workspace/work/tmp/out5_data.json'

d = json.load(open(SRC, encoding='utf-8'))
LY = d['project'][5]
O = d['project'][3]

# 统一规格：所有入口图标左边贴边(x = 宽/2)，垂直中心与六芒神迹相同(490)
SIZE = {
    2532: (120.0, 120.9),   # 焰照冰渊 136x137
    2533: (120.0, 106.7),   # 青辉龙吟 180x160
    2534: (120.0, 129.3),   # 沧流玄凌 129x139
    2535: (148.0, 138.4),   # 紫羽红莲 200x187
    2536: (130.0, 109.2),   # 至高荣耀 156x131
    2537: (130.0, 109.2),
    2538: (130.0, 109.2),
    2539: (130.0, 109.2),
    2540: (142.0, 115.4),   # 日月辉耀 464x377
    1973: (120.0, 90.0),    # 六芒神迹（保持原样）
}
CENTER_Y = 490.0

for L in LY:
    for layer in L[6]:
        if not isinstance(layer, list) or len(layer) < 15: continue
        for inst in layer[14]:
            if not isinstance(inst, list) or len(inst) < 2: continue
            oi = inst[1]
            if oi not in SIZE: continue
            w, h = SIZE[oi]
            loc = inst[0]
            loc[0] = round(w / 2.0, 1)
            loc[1] = CENTER_Y
            loc[3] = w
            loc[4] = h
            print(L[0], O[oi][0], loc[:5])

json.dump(d, open(DST, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
