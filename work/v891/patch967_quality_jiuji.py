#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.11.967 特性品质与限制修正
1. 众神之印、炎阳之印：品质由 紫 → 专属（描述已带专用亚比前缀）；
2. 究极之印：新增穿戴限制（仅 系列=究极亚比 的亚比可装备），
   沿用双重校验：特性背包装备点击校验 + 战斗加载特性校验。
"""
import json
from pathlib import Path

ROOT = Path('/workspace/work')
V891 = ROOT / 'v891'
SLIM = ROOT / 'slim' / 'assets' / 'www'
SRC = V891 / 'data_966.json'
DST = V891 / 'data_967.json'

QUALITY_CHANGES = ['众神之印', '炎阳之印']
JI_MSG = '究极之印只能由究极亚比装备'
JI_DESC_PREFIX = '究极亚比专用；'

SID_BASE = 1924650000000000
_sid = SID_BASE


def sid():
    global _sid
    _sid += 1
    return _sid


def cmp_var_str(var, op, val):
    return [-1, 41, None, 0, False, False, False, sid(), False,
            [[7, [23, var]], [8, op], [7, [2, val]]]]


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

    # 1. 特性库品质修改 + 究极之印描述前缀
    tr_arr = next(a for a in P[5][0][7] if isinstance(a, list) and len(a) > 5 and a[1] == 1535)
    tr_rows = tr_arr[5][4][0]
    for r in tr_rows[1:]:
        if r[0] in QUALITY_CHANGES:
            assert r[1] == '紫', (r[0], r[1])
            r[1] = '专属'
        if r[0] == '究极之印':
            assert r[1] == '紫', r[1]
            if not r[2].startswith(JI_DESC_PREFIX):
                r[2] = JI_DESC_PREFIX + r[2]

    # 2. 特性系统：装备按钮(1536)增加 究极之印 校验
    ev6 = P[6][113][1][6]
    assert not any('究极之印' in json.dumps(ch[5], ensure_ascii=False) for ch in ev6[7])
    trait_expr = at_expr(1534, 0, [23, '已选中特性编号'])
    pet_cls_expr = at_expr(1494, 3, [23, '玩家背包亚比唯一性序号'])
    conds = [
        [1534, 50, None, 0, False, False, False, sid(), False,
         [[0, [0, 2]], [0, [23, '已选中特性编号']], [8, 0], [7, [0, 0]]]],
        [1494, 50, None, 0, False, False, False, sid(), False,
         [[0, [0, 9]], [0, [23, '玩家背包亚比唯一性序号']], [8, 0], [7, [2, '无']]]],
        cmp_expr_str(trait_expr, 0, '究极之印'),
        cmp_expr_str(pet_cls_expr, 1, '究极亚比'),
    ]
    acts = [setvar(1, '特性限制通过', [0, 0]), call_error(JI_MSG)]
    ev6[7] = [[0, None, False, None, sid(), conds, acts]] + ev6[7]

    # 3. 战斗特性刷新：老存档错装时本次出战特性置空
    ev_refresh = P[6][76][1][1]
    ch = ev_refresh[7]
    assert not any('究极之印' in json.dumps(c[5], ensure_ascii=False)
                   for c in ch if isinstance(c, list) and len(c) > 5)
    icon_idx = next(i for i, c in enumerate(ch)
                    if isinstance(c, list) and c[0] == 0 and c[4] == 1773559050624001)
    battle_conds = [
        cmp_var_str('本场我方阵容来源', 0, '玩家自带'),
        cmp_var_str('本次出战特性', 0, '究极之印'),
        cmp_expr_str(at_expr(1494, 3, [23, '当前出战亚比唯一序号']), 1, '究极亚比'),
    ]
    battle_acts = [setvar(0, '本次出战特性', [2, '无'])]
    ev_refresh[7] = ch[:icon_idx] + [[0, None, False, None, sid(), battle_conds, battle_acts]] + ch[icon_idx:]

    # 4. 新 sid 唯一性校验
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
    print('ok sid end', _sid, 'sheet113 ev6 children', len(ev6[7]),
          'sheet76 ev1 children', len(ev_refresh[7]))


if __name__ == '__main__':
    main()
