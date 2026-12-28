# -*- coding: utf-8 -*-
"""v3.11.921：把全部主地图「元宵节副本入口」图标从 0.8 倍（120×97.6）放大到 0.9 倍（135×109.8），
保持中心位置 (75,190) 与原图比例（150:122）不变。
"""
import json

SRC = 'data_918.json'
DST = 'data_921.json'

OBJ_ENTRY = 2656
NEW_W = 135.0
NEW_H = 109.8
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
        assert ins[0][3] == 120.0 and ins[0][4] == 97.6, ins[0][3:5]
        ins[0][3] = NEW_W
        ins[0][4] = NEW_H
        n += 1
    assert n == 39, n
    with open(DST, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
    print('resized', n, 'saved', DST)


if __name__ == '__main__':
    main()
