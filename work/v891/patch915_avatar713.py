# -*- coding: utf-8 -*-
"""v3.11.915：修复 4 只龙魂亚比在玩家端「亚比小头像」缺失。

问题：
  「亚比小头像」对象（p[3][713]）是按宠物名切动画（SetAnim(1494 列0 的名字)）的
  共用头像对象，只有 112 个老宠动画，没有 4 只新龙魂亚比（龙·冰罗皇/龙·帝卡/
  龙·圣羽凌风/龙·炎王）的动画。
  使用位置：
    1. 「右上小头像刷新」(sheet66) —— 主城 UI 界面右上角当前出战亚比头像；
    2. 「切换亚比界面」的「亚比小头像刷新」(sheet68) —— 战斗内切换亚比列表头像。
  玩家把 4 只龙魂亚比设为出战/在战斗中切换时，SetAnim("龙·帝卡") 找不到动画，
  小头像显示为空/错误（老龙魂宠 龙·斗罗明王 在 713 里是有动画的，说明这是新增
  4 宠时漏补的）。

修复（以 data_914.json 为底）：
  把「龙魂六龙头像」(p[3][2655]) 里已有的 4 宠头像动画（195297063.webp 图集，
  69×69 头像格）克隆进「亚比小头像」(713)，每个动画换新 sid，名字与宠物名一致。
  其余对象/数据不动。
"""
import json, copy

SRC = 'data_914.json'
DST = 'data_915.json'
PETS = ['龙·冰罗皇', '龙·帝卡', '龙·圣羽凌风', '龙·炎王']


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

    o713 = p[3][713]
    o2655 = p[3][2655]
    assert o713[0] == '亚比小头像', o713[0]
    assert o2655[0] == '龙魂六龙头像', o2655[0]

    have713 = {a[0] for a in o713[7]}
    src_by_name = {a[0]: a for a in o2655[7]}
    added = []
    for pet in PETS:
        assert pet not in have713, pet
        assert pet in src_by_name, pet
        a = copy.deepcopy(src_by_name[pet])
        a[0] = pet
        a[6] = fresh()
        o713[7].append(a)
        added.append((pet, a[1], a[7][0][0], a[7][0][2:6]))

    print('713 animations:', len(o713[7]), 'added:', added)
    json.dump(root, open(DST, 'w', encoding='utf-8'), ensure_ascii=False)
    print('saved', DST)


if __name__ == '__main__':
    main()
