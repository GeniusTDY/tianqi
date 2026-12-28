# -*- coding: utf-8 -*-
"""v3.11.908：全部主地图「元宵节副本入口」图标统一到同一位置 (75,190)。

v3.11.907 为避免遮挡，把 3 张地图单独挪了位置（18 天启之塔 (75,280)、19 伏天之城 (75,170)、
32 奇灵神树 (460,120)）。本补丁把它们改回与其余 36 张地图一致的 (75,190)。
"""
import json

SRC = 'data_906.json'
DST = 'data_907.json'

OBJ_ENTRY = 2656
POS = (75, 190)
MAP_LAYOUTS = [
    3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25,
    32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47,
]


def main():
    data = json.load(open(SRC, encoding='utf-8'))
    p = data['project']
    n = 0
    for li in MAP_LAYOUTS:
        L = p[5][li]
        layer = [ly for ly in L[6] if isinstance(ly, list) and ly[0] == 'UI界面'][0]
        hits = [ins for ins in layer[14] if ins[1] == OBJ_ENTRY]
        assert len(hits) == 1, (li, len(hits))
        ins = hits[0]
        old = tuple(ins[0][:2])
        if old != POS:
            print('layout %d %s: (%s,%s) -> %s' % (li, L[0], old[0], old[1], POS))
            ins[0][0], ins[0][1] = POS
            n += 1
    print('moved', n)
    assert n == 3, n
    json.dump(data, open(DST, 'w', encoding='utf-8'), ensure_ascii=False)
    print('saved', DST)


if __name__ == '__main__':
    main()
