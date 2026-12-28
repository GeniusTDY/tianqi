# -*- coding: utf-8 -*-
"""v3.11.913：修复龙魂BOSS首杀奖励亚比未入仓 + 已通关老存档补发。

根因：战斗结算事件(sheet81) 的龙魂六龙首杀分支调用 `获得亚比直接仓库`，
该函数定义在「获得亚比」(sheet120)，而 sheet120 没有被「战斗系统<builtin>」(sheet48)
include（只在各主地图/龙魂挑战界面被引入）；C2 的 runtime.trigger(OnFunction) 只扫描
running_layout.event_sheet.deep_includes，因此战斗中 CALL 直接变成空操作（no-op），
首杀只写了「已通过」和刷新卡，亚比从未发放。

修复：
1. 在 战斗系统<builtin>(sheet48) 顶级事件里加入 include 「获得亚比」，让战斗布局激活
   sheet120 的所有函数（该表只有 4 个 OnFunction 函数，无自动事件，无副作用）；
2. 新增全局变量 龙魂补发拥有标记 用于存在性判断；
3. 在 龙魂挑战界面<builtin>(sheet148) 的 OnLayoutStart 事件(1772607711503000) 末尾追加
   4 个补发子事件：若 战胜数组(2731) 对应行已通过='是' 且 亚比数据(1494) 中未拥有该亚比，
   则 CALL 获得亚比直接仓库(pet) —— 修正老存档（已通过但没拿到亚比）下次打开界面自动补发，
   已拥有者不会再发，不重复。
"""
import json, sys

SRC = 'data_912.json'
DST = 'data_913.json'

PET_ROWS = [
    (1, '龙·冰罗皇'),
    (3, '龙·帝卡'),
    (4, '龙·炎王'),
    (5, '龙·圣羽凌风'),
]
FLAG_NAME = '龙魂补发拥有标记'


def main():
    root = json.load(open(SRC, encoding='utf-8'))
    p = root['project']

    def max_int(x, m=0):
        if isinstance(x, bool):
            return m
        if isinstance(x, int):
            return max(m, x)
        if isinstance(x, list):
            for y in x:
                m = max_int(y, m)
        return m

    nid = max_int(p) + 1000

    def fresh():
        nonlocal nid
        nid += 1
        return nid

    # ---------- 1) sheet48 加 include 获得亚比 ----------
    sh48 = p[6][48]
    assert sh48[0] == '战斗系统<builtin>', sh48[0]
    evs = sh48[1]
    assert not any(isinstance(e, list) and e and e[0] == 2 and e[1] == '获得亚比' for e in evs)
    idx = max(i for i, e in enumerate(evs) if isinstance(e, list) and e and e[0] == 2 and e[1] == '获得物品事件')
    evs.insert(idx + 1, [2, '获得亚比', False])
    print('sheet48 include 获得亚比 inserted at', idx + 1)

    # ---------- 2) 新增全局变量 ----------
    sh129 = p[6][129]
    assert sh129[0] == '<globalVariables>'
    gv = sh129[1]
    assert not any(isinstance(e, list) and len(e) > 1 and e[1] == FLAG_NAME for e in gv)
    gv.append([1, FLAG_NAME, 0, 0, False, False, fresh(), False, False])
    print('global var added:', FLAG_NAME, 'gv count', len(gv))

    # ---------- 3) 龙魂挑战界面 OnLayoutStart 补发 ----------
    sh148 = p[6][148]
    assert sh148[0] == '龙魂挑战界面<builtin>'
    start_ev = None
    for e in sh148[1]:
        if isinstance(e, list) and len(e) > 4 and e[4] == 1772607711503000:
            start_ev = e
            break
    assert start_ev is not None and len(start_ev) > 7 and isinstance(start_ev[7], list)

    def xy_cond(col, row, val):
        return [2731, 50, None, 0, False, False, False, fresh(), False,
                [[0, [0, col]], [0, [0, row]], [8, 0], [7, [2, val]]]]

    def foreach_cond():
        return [1494, 75, None, 0, True, False, False, fresh(), False, [[3, 1]]]

    def cmp_current(val):
        return [1494, 76, None, 0, False, False, False, fresh(), False,
                [[8, 0], [7, [2, val]]]]

    def set_var_action(val):
        return [-1, 31, None, fresh(), False, [[3, 1], [11, FLAG_NAME], [7, [0, val]]]]

    def cmp_flag_zero():
        return [-1, 41, None, 0, False, False, False, fresh(), False,
                [[7, [23, FLAG_NAME]], [8, 0], [7, [0, 0]]]]

    def call_grant(pet):
        return [30, 30, None, fresh(), False, [[1, [2, '获得亚比直接仓库']], [13, [7, [2, pet]]]]]

    def ev(sid, conds, acts, subs):
        return [0, None, False, None, sid, conds, acts, subs]

    for row, pet in PET_ROWS:
        scan = ev(fresh(), [foreach_cond(), cmp_current(pet)], [set_var_action(1)], [])
        grant = ev(fresh(), [cmp_flag_zero()], [call_grant(pet)], [])
        main_ev = ev(fresh(), [xy_cond(1, row, '是')], [set_var_action(0)], [scan, grant])
        start_ev[7].append(main_ev)
    print('sheet148 start_ev children now', len(start_ev[7]))

    json.dump(root, open(DST, 'w', encoding='utf-8'), ensure_ascii=False)
    print('saved', DST)


if __name__ == '__main__':
    main()
