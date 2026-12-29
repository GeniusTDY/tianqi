#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.11.965 移除超系/传奇专属
移除当前 APK 内超系专属特性：星神之眼、四灵之印、斗战之印、战拳之印；
移除传奇专属金装：御星之刃、御星之靴、炽寒神轮、炽寒神符、炽寒神盾、炽寒神靴。
同步清理：定义表、动画、鉴定分支、随机池、战斗效果事件、全局变量与重置动作。
"""
import json
from pathlib import Path

ROOT = Path('/workspace/work')
V891 = ROOT / 'v891'
SLIM = ROOT / 'slim' / 'assets' / 'www'
SRC = V891 / 'data_964.json'
DST = V891 / 'data_965.json'

REMOVED_TRAITS = {'星神之眼', '四灵之印', '斗战之印', '战拳之印'}
REMOVED_EQUIPS = {'御星之刃', '御星之靴', '炽寒神轮', '炽寒神符', '炽寒神盾', '炽寒神靴'}
REMOVED_VARS = {
    '四灵之印_随机', '四灵之印_青龙', '四灵之印_白虎', '四灵之印_朱雀',
    '四灵之印_玄武生效回合',
}
ALL_NAMES = REMOVED_TRAITS | REMOVED_EQUIPS


def prune_events(node, names):
    """递归删除自身条件含指定名称的事件节点；保留局部变量声明。"""
    if not isinstance(node, list):
        return node
    # event node: [0, null, false, null, sid, conds, actions, ?subevents]
    if len(node) >= 6 and node[0] == 0 and isinstance(node[5], list) and isinstance(node[6], list):
        cs = json.dumps(node[5], ensure_ascii=False)
        if any(n in cs for n in names):
            return None
        if len(node) > 7 and isinstance(node[7], list):
            new_children = []
            for ch in node[7]:
                if isinstance(ch, list) and len(ch) >= 6 and ch[0] == 0:
                    kept = prune_events(ch, names)
                    if kept is not None:
                        new_children.append(kept)
                else:
                    new_children.append(ch)
            node[7] = new_children
        return node
    for i, y in enumerate(node):
        if isinstance(y, list):
            node[i] = prune_events(y, names)
    return node


def filter_actions_vars(node):
    """递归删除对已移除全局变量赋值的动作。"""
    if isinstance(node, list):
        if len(node) >= 7 and node[0] == 0 and isinstance(node[6], list):
            acts = []
            for a in node[6]:
                s = json.dumps(a, ensure_ascii=False)
                if any(v in s for v in REMOVED_VARS):
                    continue
                acts.append(a)
            node[6] = acts
        for i, y in enumerate(node):
            if isinstance(y, list):
                filter_actions_vars(y)
    return node


def filter_pool(node, names):
    """递归从字符串数组中删除被移除名称（池子）。"""
    if isinstance(node, list):
        if len(node) > 5 and all(
                isinstance(e, list) and len(e) == 2 and e[0] == 2 and isinstance(e[1], str)
                for e in node):
            node[:] = [e for e in node if e[1] not in names]
            return node
        for y in node:
            if isinstance(y, list):
                filter_pool(y, names)
    return node


def remove_rows(arr, names):
    rows = arr[5][4][0]
    before = len(rows)
    new_rows = [rows[0]]
    for r in rows[1:]:
        if r and r[0] in names:
            continue
        new_rows.append(r)
    assert len(new_rows) == before - len(names), (before, len(new_rows), names)
    cols = arr[5][0]
    arr[5][4][0] = new_rows
    arr[5][1] = len(new_rows)
    arr[5][3] = cols * len(new_rows)


def main():
    P = json.load(open(SRC, encoding='utf-8'))['project']

    # 1. 移除定义表行
    eq_arr = next(a for a in P[5][0][7] if isinstance(a, list) and len(a) > 5 and a[1] == 1485)
    tr_arr = next(a for a in P[5][0][7] if isinstance(a, list) and len(a) > 5 and a[1] == 1535)
    remove_rows(eq_arr, REMOVED_EQUIPS)
    remove_rows(tr_arr, REMOVED_TRAITS)

    # 2. 移除随机池条目（背包系统 sheet87 ev10、星盘奇遇 sheet125 ev2）
    filter_pool(P[6][87][1][10], ALL_NAMES)
    filter_pool(P[6][125][1][2], ALL_NAMES)

    # 3. 移除装备动画与特性表现动画
    equip_objs = {1479: REMOVED_EQUIPS, 1480: REMOVED_EQUIPS,
                  1481: REMOVED_EQUIPS, 1482: REMOVED_EQUIPS,
                  1538: REMOVED_TRAITS}
    for oid, names in equip_objs.items():
        anims = P[3][oid][7]
        P[3][oid][7] = [a for a in anims if not (isinstance(a, list) and a and a[0] in names)]

    # 4. 清理事件：战斗效果、限定校验、鉴定分支
    for shi in (56, 69, 76, 113, 106):
        for ev in P[6][shi][1]:
            prune_events(ev, ALL_NAMES)
    # 5. 清理全局变量及其重置动作
    gv = P[6][129][1]
    before = len(gv)
    gv[:] = [r for r in gv if not (isinstance(r, list) and len(r) > 1 and r[1] in REMOVED_VARS)]
    assert len(gv) == before - len(REMOVED_VARS), (before, len(gv))
    for shi, sh in enumerate(P[6]):
        if isinstance(sh, list) and len(sh) > 1 and isinstance(sh[1], list) and shi != 129:
            for ev in sh[1]:
                filter_actions_vars(ev)

    # 6. 扫描确认无残留名称
    s = json.dumps(P, ensure_ascii=False)
    left = [n for n in sorted(ALL_NAMES) if n in s]
    assert not left, ('仍有残留', left)
    left_vars = [v for v in sorted(REMOVED_VARS) if v in s]
    assert not left_vars, ('仍有变量残留', left_vars)

    with open(DST, 'w', encoding='utf-8') as f:
        json.dump({'project': P}, f, ensure_ascii=False, separators=(',', ':'))
    (SLIM / 'data.json').write_bytes(DST.read_bytes())
    print('eq rows', len(eq_arr[5][4][0]), 'dims', eq_arr[5][:4])
    print('trait rows', len(tr_arr[5][4][0]), 'dims', tr_arr[5][:4])
    print('global vars', len(gv), 'anim counts',
          {oid: len(P[3][oid][7]) for oid in equip_objs})


if __name__ == '__main__':
    main()
