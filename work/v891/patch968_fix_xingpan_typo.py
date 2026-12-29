#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.11.968 修复星盘奇遇装备池错别字：传送无双战刃 → 传说无双战刃。"""
import json
from pathlib import Path

ROOT = Path('/workspace/work')
V891 = ROOT / 'v891'
SLIM = ROOT / 'slim' / 'assets' / 'www'
SRC = V891 / 'data_967.json'
DST = V891 / 'data_968.json'

OLD = '传送无双战刃'
NEW = '传说无双战刃'


def main():
    P = json.load(open(SRC, encoding='utf-8'))['project']
    ev = P[6][125][1][2]
    assert json.dumps(ev, ensure_ascii=False).count(OLD) == 1

    # 仅替换随机装备名列表中的字面量
    replaced = 0

    def walk(x):
        nonlocal replaced
        if isinstance(x, list):
            for i, y in enumerate(x):
                if y == OLD:
                    x[i] = NEW
                    replaced += 1
                else:
                    walk(y)

    walk(ev)
    assert replaced == 1, replaced

    s = json.dumps(P, ensure_ascii=False)
    assert OLD not in s

    with open(DST, 'w', encoding='utf-8') as f:
        json.dump({'project': P}, f, ensure_ascii=False, separators=(',', ':'))
    (SLIM / 'data.json').write_bytes(DST.read_bytes())
    print('ok replaced', replaced)


if __name__ == '__main__':
    main()
