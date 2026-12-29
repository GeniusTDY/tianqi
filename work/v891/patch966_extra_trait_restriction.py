#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.11.966 补齐 APK 额外 3 个专属特性的穿戴限制
- 炎王之印 → 太古炎王
- 阿波罗之印 → 神谕阿波罗
- 宫主之印 → 天尊圣龙
沿用 v964 的双重校验：特性背包装备点击 + 战斗加载特性时校验。
"""
import json
from pathlib import Path

ROOT = Path('/workspace/work')
V891 = ROOT / 'v891'
SLIM = ROOT / 'slim' / 'assets' / 'www'
SRC = V891 / 'data_965.json'
DST = V891 / 'data_966.json'

RULES = [
    ('炎王之印', ['太古炎王'], '炎王之印只能由太古炎王装备'),
    ('阿波罗之印', ['神谕阿波罗'], '阿波罗之印只能由神谕阿波罗装备'),
    ('宫主之印', ['天尊圣龙'], '宫主之印只能由天尊圣龙装备'),
]

SID_BASE = 1924640000000000
_sid = SID_BASE


def sid():
    global _sid
    _sid += 1
    return _sid


def cmp_var_str(var, op, val):
    return [-1, 41, None, 0, False, False, False, sid(), False,
            [[7, [23, var]], [8, op], [7, [2, val]]]]


def cmp_var_int(var, op, val):
    return [-1, 41, None, 0, False, False, False, sid(), False,
            [[7, [23, var]], [8, op], [7, [0, val]]]]


def at_expr(obj, col, row_expr):
    return [20, obj, 42, False, None, [[0, col], row_expr]]


def cmp_expr_str(expr, op, val):
    return [-1, 41, None, 0, False, False, False, sid(), False,
            [[7, expr], [8, op], [7, [2, val]]]]


def setvar(scope, name, expr):
    return [-1, 31, None, sid(), False, [[3, scope], [11, name], [7, expr]]]


def call_error(msg):
    return [30, 30, None, sid(), False, [[1, [2, '错误通用']], [13, [7, [2, msg]]]]]


def main():
    P = json.load(open(SRC, encoding='utf-8'))['project']
    assert any(r[1] == '特性限制通过' for r in P[6][129][1])

    # 1. 特性系统：装备按钮(1536)增加 3 条专属限制
    ev6 = P[6][113][1][6]
    trait_expr = at_expr(1534, 0, [23, '已选中特性编号'])
    yabi_expr = at_expr(1494, 0, [23, '玩家背包亚比唯一性序号'])
    guards = []
    for tname, allowed, msg in RULES:
        # 避免重复添加
        assert not any(tname in json.dumps(ch[5], ensure_ascii=False) for ch in ev6[7]), tname
        conds = [
            [1534, 50, None, 0, False, False, False, sid(), False,
             [[0, [0, 2]], [0, [23, '已选中特性编号']], [8, 0], [7, [0, 0]]]],
            [1494, 50, None, 0, False, False, False, sid(), False,
             [[0, [0, 9]], [0, [23, '玩家背包亚比唯一性序号']], [8, 0], [7, [2, '无']]]],
            cmp_expr_str(trait_expr, 0, tname),
        ]
        for name in allowed:
            conds.append(cmp_expr_str(yabi_expr, 1, name))
        acts = [setvar(1, '特性限制通过', [0, 0]), call_error(msg)]
        guards.append([0, None, False, None, sid(), conds, acts])
    ev6[7] = guards + ev6[7]

    # 2. 战斗特性刷新：老存档错装时本次出战特性置空
    ev_refresh = P[6][76][1][1]
    ch = ev_refresh[7]
    icon_idx = next(i for i, c in enumerate(ch)
                    if isinstance(c, list) and c[0] == 0 and c[4] == 1773559050624001)
    battle_guards = []
    for tname, allowed, _msg in RULES:
        assert not any(tname in json.dumps(c[5], ensure_ascii=False) for c in ch), tname
        conds = [
            cmp_var_str('本场我方阵容来源', 0, '玩家自带'),
            cmp_var_str('本次出战特性', 0, tname),
        ]
        for name in allowed:
            conds.append(cmp_expr_str(
                at_expr(1494, 0, [23, '当前出战亚比唯一序号']), 1, name))
        acts = [setvar(0, '本次出战特性', [2, '无'])]
        battle_guards.append([0, None, False, None, sid(), conds, acts])
    ev_refresh[7] = ch[:icon_idx] + battle_guards + ch[icon_idx:]

    # 3. 新 sid 唯一性校验
    def walk_count(x, target, c):
        if isinstance(x, list):
            for y in x:
                c = walk_count(y, target, c)
        elif isinstance(x, int) and x == target:
            c += 1
        return c

    for n in range(SID_BASE + 1, _sid + 1):
        assert walk_count(P, n, 0) == 1, n

    with open(DST, 'w', encoding='utf-8') as f:
        json.dump({'project': P}, f, ensure_ascii=False, separators=(',', ':'))
    (SLIM / 'data.json').write_bytes(DST.read_bytes())
    print('sid end', _sid, 'sheet113 ev6 children', len(ev6[7]),
          'sheet76 ev1 children', len(ev_refresh[7]))


if __name__ == '__main__':
    main()
