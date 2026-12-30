#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.11.975：从根本上修复特性浮窗切换不刷新。

数据事件 sheet113 ev8 原条件含系统「TriggerOnce」：鼠标/手指从特性 A 移到/点到特性 B
时始终停留在同一对象类型 1520 上，条件保持为真，ev8 不再触发，内容停留在第一个特性。
本补丁直接改数据事件：
1. 去掉 ev8 的 TriggerOnce，使其在指针位于任一 1520 特性图标上时每帧执行（位置跟手）；
2. 新增全局变量「当前悬浮特性名」，ev8 下新增子事件：仅当指针命中的 1520 图标
   特性名与「当前悬浮特性名」不同时，更新变量、1273 特性名文本，再执行原有
   1535 查表子事件刷新 1274 特性描述 / 特性名颜色字体；
3. autoRuntime.js 移除临时在 tick 里读数组改文本的兜底逻辑，仅保留定位职责。
"""
import json
from pathlib import Path

ROOT = Path('/workspace/work')
V891 = ROOT / 'v891'
SLIM = ROOT / 'slim' / 'assets' / 'www'
SRC = V891 / 'data_974.json'
DST = V891 / 'data_975.json'

SID_VAR = 1924670000000001
SID_PARENT = 1924670000000002
SID_COND = 1924670000000003
SID_SETVAR = 1924670000000004
SID_SETTEXT = 1924670000000005

PICKED_NAME = [21, 1520, True, None, 0]
VAR_NAME = '当前悬浮特性名'


def main():
    P = json.load(open(SRC, encoding='utf-8'))['project']

    # 1. 全局变量
    gv = P[6][129][1]
    assert all(r[1] != VAR_NAME for r in gv)
    gv.append([1, VAR_NAME, 0, '', False, False, SID_VAR, False, False])

    # 2. ev8
    ev8 = P[6][113][1][8]
    assert ev8[4] == 1766375473157000
    conds = ev8[5]
    assert len(conds) == 2
    assert conds[0][0] == 2 and conds[0][1] == 88
    assert conds[1][0] == -1 and conds[1][1] == 89
    ev8[5] = [conds[0]]  # 去掉 TriggerOnce

    acts = ev8[6]
    assert len(acts) == 4
    pos_acts = acts[:3]
    set_name_act = acts[3]
    assert set_name_act[0] == 1273 and set_name_act[1] == 44
    assert set_name_act[5] == [[7, PICKED_NAME]], set_name_act[5]
    ev8[6] = pos_acts  # 名字刷新移入变更子事件

    old_children = ev8[7]
    assert len(old_children) == 2
    assert old_children[0][4] == 1766375645552000
    assert old_children[1][4] == 1766376074096000

    # 3. 变更检测子事件
    cmp_cond = [-1, 41, None, 0, False, False, False, SID_COND, False,
                [[7, PICKED_NAME], [8, 1], [7, [23, VAR_NAME]]]]
    set_var_act = [-1, 31, None, SID_SETVAR, False,
                   [[3, 1], [11, VAR_NAME], [7, PICKED_NAME]]]
    new_settext = [1273, 44, None, SID_SETTEXT, False, [[7, PICKED_NAME]]]
    parent = [0, None, False, None, SID_PARENT, [cmp_cond],
              [set_var_act, new_settext], old_children]
    ev8[7] = [parent]
    # 原 SetText action 的旧 sid 不再存在
    assert '1766375624061000' not in json.dumps(P, ensure_ascii=False)

    # 4. sid 唯一性校验
    s = json.dumps(P, ensure_ascii=False)
    for n in (SID_VAR, SID_PARENT, SID_COND, SID_SETVAR, SID_SETTEXT):
        c = s.count(str(n))
        assert c == 1, (n, c)

    with open(DST, 'w', encoding='utf-8') as f:
        json.dump({'project': P}, f, ensure_ascii=False, separators=(',', ':'))
    (SLIM / 'data.json').write_bytes(DST.read_bytes())
    print('ok ev8 conds', len(ev8[5]), 'acts', len(ev8[6]), 'children', len(ev8[7]))


if __name__ == '__main__':
    main()
