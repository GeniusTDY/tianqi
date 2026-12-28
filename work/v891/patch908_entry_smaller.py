# -*- coding: utf-8 -*-
"""v3.11.909：把全部主地图「元宵节副本入口」图标缩小到原来的 0.8 倍（150×122 -> 120×97.6），
保持中心位置 (75,190) 与原图比例不变。
"""
import json

SRC = 'data_907.json'
DST = 'data_908.json'

OBJ_ENTRY = 2656
NEW_W = 120.0
NEW_H = 97.6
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
        assert ins[0][:2] == [75, 190], ins[0][:2]
        assert ins[0][3] == 150 and ins[0][4] == 122, ins[0][3:5]
        ins[0][3] = NEW_W
        ins[0][4] = NEW_H
        n += 1
    assert n == 39, n
    json.dump(data, open(DST, 'w', encoding='utf-8'), ensure_ascii=False)
    print('resized', n, 'saved', DST)


if __name__ == '__main__':
    main()
