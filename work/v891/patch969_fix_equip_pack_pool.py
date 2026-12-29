#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.11.969 随机紫色装备礼包池移除金色装备，恢复为 10 件紫色装备。
sheet87 ev10 中「随机紫色装备礼包」随机列表由 93 项（83 金 + 10 紫）还原为 10 紫。
"""
import json
from pathlib import Path

ROOT = Path('/workspace/work')
V891 = ROOT / 'v891'
SLIM = ROOT / 'slim' / 'assets' / 'www'
SRC = V891 / 'data_968.json'
DST = V891 / 'data_969.json'


def main():
    P = json.load(open(SRC, encoding='utf-8'))['project']
    arrs = {a[1]: a for a in P[5][0][7]
            if isinstance(a, list) and len(a) > 5 and isinstance(a[1], int)}
    eq_rows = arrs[1485][5][4][0][1:]
    purple = [r[0] for r in eq_rows if r[1] == '紫']
    gold = {r[0] for r in eq_rows if r[1] == '金'}

    ev = P[6][87][1][10]
    targets = []

    def walk(x):
        if isinstance(x, list):
            if len(x) >= 3 and x[0] == 19 and x[1] == 138 and isinstance(x[2], list):
                names = [i[1] for i in x[2] if isinstance(i, list) and len(i) > 1 and i[0] == 2]
                if len(names) == 93:
                    targets.append(x)
            for y in x:
                walk(y)

    walk(ev)
    assert len(targets) == 1, len(targets)
    node = targets[0]
    # 仅保留紫色装备，顺序沿用原列表前 10 项
    kept = []
    for it in node[2]:
        if isinstance(it, list) and len(it) > 1 and it[0] == 2 and it[1] not in gold:
            kept.append(it)
    assert len(kept) == 10, len(kept)
    assert [i[1] for i in kept] == purple[:10] or all(i[1] in purple for i in kept)
    node[2] = kept

    s = json.dumps(P, ensure_ascii=False)
    assert all(g not in json.dumps(node, ensure_ascii=False) for g in gold)

    with open(DST, 'w', encoding='utf-8') as f:
        json.dump({'project': P}, f, ensure_ascii=False, separators=(',', ':'))
    (SLIM / 'data.json').write_bytes(DST.read_bytes())
    print('kept', [i[1] for i in kept])


if __name__ == '__main__':
    main()
