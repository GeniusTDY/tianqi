#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.11.973：移除 19 个系别之印特性描述中的「，不播放触发特效」。"""
import json
from pathlib import Path

ROOT = Path('/workspace/work')
V891 = ROOT / 'v891'
SLIM = ROOT / 'slim' / 'assets' / 'www'
SRC = V891 / 'data_972.json'
DST = V891 / 'data_973.json'

OLD = '，不播放触发特效'
NEW = ''


def main():
    P = json.load(open(SRC, encoding='utf-8'))['project']
    arr = next(a for lay in P[5] for a in lay[7]
               if isinstance(a, list) and len(a) > 5 and a[1] == 1535)
    rows = arr[5][4][0]
    changed = []
    for r in rows[1:]:
        desc = r[2]
        if OLD in desc:
            assert desc.endswith(OLD + '。'), (r[0], desc)
            r[2] = desc.replace(OLD, NEW)
            changed.append((r[0], r[2]))
    assert len(changed) == 19, len(changed)
    assert all('不播放' not in r[2] for r in rows[1:])
    with open(DST, 'w', encoding='utf-8') as f:
        json.dump({'project': P}, f, ensure_ascii=False, separators=(',', ':'))
    (SLIM / 'data.json').write_bytes(DST.read_bytes())
    print('ok changed', len(changed), 'sample', changed[0])


if __name__ == '__main__':
    main()
