#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.11.970 专属特性统一按紫色显示：
1. 对象 1520「亚比背包特性」新增「专属」动画，帧与「紫」完全一致（紫色图标），
   解决 专属 类别找不到同名动画回退到默认第一套「绿」的问题；
2. sheet113 特性系统 ev1（特性背包刷新）/ ev8（特性详情提示）中 专属 名称颜色由金色 0xFFFFD700
   改为紫色 0xFFFF0CE6；
3. sheet117 亚比仓库系统 ev13（仓库佩戴特性展示）补充 专属 文字色分支（紫色）。
"""
import copy
import json
from pathlib import Path

ROOT = Path('/workspace/work')
V891 = ROOT / 'v891'
SLIM = ROOT / 'slim' / 'assets' / 'www'
SRC = V891 / 'data_969.json'
DST = V891 / 'data_970.json'

GOLD = 4294956800   # 0xFFFFD700 专属原文字色
PURPLE = 4294905062  # 0xFFFF0CE6 紫文字色
SID_BASE = 1924660000000000
_sid = SID_BASE


def sid():
    global _sid
    _sid += 1
    return _sid


def alloc_sids(x):
    if isinstance(x, list):
        for i, y in enumerate(x):
            if isinstance(y, int) and y > 10 ** 15:
                x[i] = sid()
            else:
                alloc_sids(y)


def main():
    P = json.load(open(SRC, encoding='utf-8'))['project']

    # 1. 对象 1520 新增「专属」动画（复用紫帧）
    obj = P[3][1520]
    assert obj[0] == '亚比背包特性', obj[0]
    anims = obj[7]
    assert [a[0] for a in anims] == ['绿', '蓝', '紫']
    purple_anim = anims[2]
    assert purple_anim[0] == '紫'
    assert purple_anim[7][0][:5] == ['assets/images/2142364332.webp', 11412, 0, 0, 42]
    new_anim = copy.deepcopy(purple_anim)
    new_anim[0] = '专属'
    new_anim[6] = sid()
    anims.append(new_anim)
    assert [a[0] for a in anims] == ['绿', '蓝', '紫', '专属']
    assert new_anim[7] == purple_anim[7]

    # 2. sheet113 ev1 / ev8 专属文字色改紫
    for ei in (1, 8):
        ev = P[6][113][1][ei]
        s = json.dumps(ev, ensure_ascii=False)
        assert s.count(str(GOLD)) == 1, (ei, s.count(str(GOLD)))
        assert '专属' in s
        # 精确替换动作里的颜色常量
        def recolor(x):
            if isinstance(x, list):
                for i, y in enumerate(x):
                    if y == GOLD:
                        x[i] = PURPLE
                    else:
                        recolor(y)
        recolor(ev)
        assert str(GOLD) not in json.dumps(ev, ensure_ascii=False)
        assert json.dumps(ev, ensure_ascii=False).count(str(PURPLE)) == 2

    # 3. sheet117 ev13 补充 专属→紫色 分支
    ev = P[6][117][1][13]

    def walk_parent(x, target_sid, out):
        if isinstance(x, list):
            for y in x:
                if isinstance(y, list) and len(y) > 4 and y[0] == 0 and y[4] == target_sid:
                    out.append((x, y))
                    return
                walk_parent(y, target_sid, out)

    found = []
    walk_parent(ev, 1776597984444000, found)
    assert len(found) == 1, len(found)
    siblings, purple_node = found[0]
    assert json.dumps(purple_node, ensure_ascii=False).count('"紫"') == 1
    idx = siblings.index(purple_node)
    assert siblings[idx - 1][4] == 1776597946100000  # 蓝
    assert siblings[idx - 2][4] == 1776597971438000  # 绿
    clone = copy.deepcopy(purple_node)
    raw = json.dumps(clone, ensure_ascii=False)
    assert raw.count('"紫"') == 1
    raw = raw.replace('"紫"', '"专属"')
    clone = json.loads(raw)
    alloc_sids(clone)
    assert clone[4] != purple_node[4]
    assert str(PURPLE) in json.dumps(clone, ensure_ascii=False)
    siblings.insert(idx + 1, clone)
    assert [n[0] for n in siblings[idx - 2:idx + 2]] == [0, 0, 0, 0]

    # 4. 校验：无旧金色色值残留（除 106 ev0 装备金色）、sid 全局唯一
    s_all = json.dumps(P, ensure_ascii=False)
    assert s_all.count(str(GOLD)) >= 1  # sheet106 ev0 装备金仍保留
    all_ints = {}


    def collect(x):
        if isinstance(x, list):
            for y in x:
                if isinstance(y, int) and y > 10 ** 15:
                    all_ints[y] = all_ints.get(y, 0) + 1
                else:
                    collect(y)
    collect(P)
    new_sids = [n for n in range(SID_BASE + 1, _sid + 1)]
    assert len(new_sids) == 6, new_sids
    for n in new_sids:
        assert all_ints.get(n) == 1, (n, all_ints.get(n))

    with open(DST, 'w', encoding='utf-8') as f:
        json.dump({'project': P}, f, ensure_ascii=False, separators=(',', ':'))
    (SLIM / 'data.json').write_bytes(DST.read_bytes())
    print('ok sid end', _sid, '1520 anims', [a[0] for a in anims],
          '117 ev13 branches', len(siblings[idx - 2:idx + 2]))


if __name__ == '__main__':
    main()
