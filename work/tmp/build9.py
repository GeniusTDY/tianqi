import json

SRC = '/workspace/work/tmp/out/data.json'
DST = '/workspace/work/tmp/out4_data.json'

d = json.load(open(SRC, encoding='utf-8'))
LY = d['project'][5]
O = d['project'][3]

# 需要放大的图标：对象 -> (宽, 高)
SIZE = {
    2535: (148.0, 138.0),   # 紫羽红莲
    2536: (145.0, 122.0),   # 至高荣耀
    2537: (145.0, 122.0),
    2538: (145.0, 122.0),
    2539: (145.0, 122.0),
    2540: (142.0, 115.0),   # 日月辉耀
}

BOTTOM = 535.0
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
            loc[1] = round(BOTTOM - h / 2.0, 1)
            loc[3] = w
            loc[4] = h
            print(L[0], O[oi][0], loc[:5])

json.dump(d, open(DST, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
