#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.11.964 专属特性穿戴限制
对官网明确限定对应亚比的 10 个专属特性：
- 特性背包点击装备时校验当前亚比，不匹配则弹「错误通用」提示并阻止装备；
- 战斗加载特性（特性图标刷新）时再次校验，老存档里错装的特性不生效；
- 补齐 众神之印/炎阳之印/四灵之印 缺失的专用亚比描述。
"""
import json
from pathlib import Path

ROOT = Path('/workspace/work')
V891 = ROOT / 'v891'
SLIM = ROOT / 'slim' / 'assets' / 'www'
SRC = V891 / 'data_963.json'
DST = V891 / 'data_964.json'

# 特性 -> 允许装备的亚比名（官网限定）
RULES = [
    ('奇灵之印', ['创圣天奇灵'], '奇灵之印只能由创圣天奇灵装备'),
    ('众神之印', ['神谕阿波罗'], '众神之印只能由神谕阿波罗装备'),
    ('炎阳之印', ['太古炎王'], '炎阳之印只能由太古炎王装备'),
    ('狼王之印', ['赤霄狼王'], '狼王之印只能由赤霄狼王装备'),
    ('帝龙之印', ['帝皇真龙'], '帝龙之印只能由帝皇真龙装备'),
    ('修罗之印', ['神照修罗王'], '修罗之印只能由神照修罗王装备'),
    ('星神之眼', ['星', '上古星龙', '上古星龙·完全体'], '星神之眼只能由上古星龙装备'),
    ('四灵之印', ['天宇圣龙', '天宇圣龙·完全体'], '四灵之印只能由天宇圣龙装备'),
    ('斗战之印', ['小悟空', '孙悟空', '孙悟空·完全体'], '斗战之印只能由孙悟空装备'),
    ('亚历之印', ['亚历山大'], '亚历之印只能由亚历山大装备'),
]

SID_BASE = 1924620000000000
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


def cmp_expr_int(expr, op, val):
    return [-1, 41, None, 0, False, False, False, sid(), False,
            [[7, expr], [8, op], [7, [0, val]]]]


def setvar(scope, name, expr):
    return [-1, 31, None, sid(), False, [[3, scope], [11, name], [7, expr]]]


def call_error(msg):
    return [30, 30, None, sid(), False, [[1, [2, '错误通用']], [13, [7, [2, msg]]]]]


def main():
    P = json.load(open(SRC, encoding='utf-8'))['project']

    # 1. 全局变量：特性限制通过（默认 1）
    gv = P[6][129][1]
    assert all(r[1] != '特性限制通过' for r in gv)
    gv.append([1, '特性限制通过', 0, 1, False, False, sid(), False, False])

    # 2. 更新 3 个缺失专用亚比描述
    tr_arr = next(a for a in P[5][0][7] if isinstance(a, list) and len(a) > 5 and a[1] == 1535)
    tr_rows = tr_arr[5][4][0]
    desc_prefix = {
        '众神之印': '神谕阿波罗专用；',
        '炎阳之印': '太古炎王专用；',
        '四灵之印': '天宇圣龙专用；',
    }
    for r in tr_rows[1:]:
        if r[0] in desc_prefix and not r[2].startswith(desc_prefix[r[0]]):
            r[2] = desc_prefix[r[0]] + r[2]

    # 3. 特性系统：装备按钮(1536)增加校验
    ev6 = P[6][113][1][6]
    # 根动作先重置 特性限制通过=1
    ev6[6].insert(0, setvar(1, '特性限制通过', [0, 1]))
    # 原装备子事件（索引 0）增加 特性限制通过==1 条件
    equip_ev = ev6[7][0]
    assert equip_ev[4] == 1766554521384000
    equip_ev[5].append(cmp_var_int('特性限制通过', 0, 1))
    trait_expr = at_expr(1534, 0, [23, '已选中特性编号'])
    yabi_expr = at_expr(1494, 0, [23, '玩家背包亚比唯一性序号'])
    guards = []
    for tname, allowed, msg in RULES:
        conds = [
            [1534, 50, None, 0, False, False, False, sid(), False,
             [[0, [0, 2]], [0, [23, '已选中特性编号']], [8, 0], [7, [0, 0]]]],
            [1494, 50, None, 0, False, False, False, sid(), False,
             [[0, [0, 9]], [0, [23, '玩家背包亚比唯一性序号']], [8, 0], [7, [2, '无']]]],
        ]
        conds.append(cmp_expr_str(trait_expr, 0, tname))
        for name in allowed:
            conds.append(cmp_expr_str(yabi_expr, 1, name))
        acts = [
            setvar(1, '特性限制通过', [0, 0]),
            call_error(msg),
        ]
        guards.append([0, None, False, None, sid(), conds, acts])
    ev6[7] = guards + ev6[7]

    # 4. 特性图标刷新：玩家自带且老存档错装时，本次出战特性置空
    ev_refresh = P[6][76][1][1]
    ch = ev_refresh[7]
    # 找到 本次出战特性 玩家自带赋值子事件（索引 2）与其后判断图标子事件（索引 3）
    assert ch[2][4] == 1790683333931844 and ch[3][4] == 1773559050624001
    battle_guards = []
    for tname, allowed, _msg in RULES:
        conds = [
            cmp_var_str('本场我方阵容来源', 0, '玩家自带'),
            cmp_var_str('本次出战特性', 0, tname),
        ]
        for name in allowed:
            conds.append(cmp_expr_str(
                at_expr(1494, 0, [23, '当前出战亚比唯一序号']), 1, name))
        acts = [setvar(0, '本次出战特性', [2, '无'])]
        battle_guards.append([0, None, False, None, sid(), conds, acts])
    ev_refresh[7] = ch[:3] + battle_guards + ch[3:]

    # 5. 全局 sid 唯一性校验
    s = json.dumps(P, ensure_ascii=False)
    for n in range(SID_BASE + 1, _sid + 1):
        cnt = s.count(f',{n}]') + s.count(f', {n}]')
        if cnt == 0:
            # also check sid in event positions
            if str(n) not in s:
                raise AssertionError(f'sid missing {n}')
    # 更严格：所有新增 sid 仅出现一次（按 JSON 值统计）
    def walk_count(x, target, c):
        if isinstance(x, list):
            for y in x:
                c = walk_count(y, target, c)
        elif isinstance(x, int) and x == target:
            c += 1
        return c
    for n in range(SID_BASE + 1, _sid + 1):
        c = walk_count(P, n, 0)
        assert c == 1, (n, c)

    with open(DST, 'w', encoding='utf-8') as f:
        json.dump({'project': P}, f, ensure_ascii=False, separators=(',', ':'))
    (SLIM / 'data.json').write_bytes(DST.read_bytes())
    print('ok sid end', _sid, 'sheet113 ev6 children', len(ev6[7]),
          'sheet76 ev1 children', len(ev_refresh[7]), 'traits rows', len(tr_rows))


if __name__ == '__main__':
    main()
