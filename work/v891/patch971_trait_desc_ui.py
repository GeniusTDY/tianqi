#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.11.971 特性描述底框自适应加高 + 特性描述左对齐（数据部分）：
1. 全部 52 个布局里的「特性名字文本」(1273) 与「特性详细说明文本」(1274) 水平对齐
   由居中(1)改为左对齐(0)，与装备提示框(装备属性 1270)保持一致；
   对象库模板里的「亚比背包特性说明」(1523) 本身已是左对齐，保持不动；
2. 底框「特性名字说明」(1277) 的自适应加高在 autoRuntime.js 中实现（参考装备提示框
   __TQ_TIPFIT__ 挂 Text.updateTextLayout，按真实排版高度同步放大 1274 与 1277）。
"""
import json
from pathlib import Path

ROOT = Path('/workspace/work')
V891 = ROOT / 'v891'
SLIM = ROOT / 'slim' / 'assets' / 'www'
SRC = V891 / 'data_970.json'
DST = V891 / 'data_971.json'

TARGETS = (1273, 1274)


def patch_container(container, name, counts):
    def walk(x):
        if isinstance(x, list):
            if (len(x) >= 6 and isinstance(x[0], list) and isinstance(x[1], int)
                    and x[1] in TARGETS and isinstance(x[2], int)):
                props = x[5]
                assert isinstance(props, list) and len(props) > 20, x[1]
                assert props[18] == 1, (x[1], props[18])
                props[18] = 0
                counts[x[1]] = counts.get(x[1], 0) + 1
            for y in x:
                walk(y)
    walk(container)


def main():
    P = json.load(open(SRC, encoding='utf-8'))['project']
    counts = {}
    patch_container(P[5], 'layout', counts)
    assert counts == {1273: 52, 1274: 52}, counts

    # 对象库模板：亚比背包特性说明(1523) 已左对齐，确认未被误改
    tpl_found = []

    def check_tpl(x):
        if isinstance(x, list):
            if (len(x) >= 6 and isinstance(x[0], list) and isinstance(x[1], int)
                    and x[1] == 1523 and isinstance(x[2], int)):
                tpl_found.append(x[5][18])
            for y in x:
                check_tpl(y)
    check_tpl(P[40])
    assert tpl_found == [0], tpl_found

    # 复核所有布局中的对齐值
    def verify(x):
        if isinstance(x, list):
            if (len(x) >= 6 and isinstance(x[0], list) and isinstance(x[1], int)
                    and x[1] in TARGETS and isinstance(x[2], int)):
                assert x[5][18] == 0, x[1]
            for y in x:
                verify(y)
    verify(P[5])

    with open(DST, 'w', encoding='utf-8') as f:
        json.dump({'project': P}, f, ensure_ascii=False, separators=(',', ':'))
    (SLIM / 'data.json').write_bytes(DST.read_bytes())
    print('ok counts', counts, '1523 tpl align', tpl_found)


if __name__ == '__main__':
    main()
