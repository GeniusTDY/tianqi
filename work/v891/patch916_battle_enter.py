# -*- coding: utf-8 -*-
"""v3.11.916：修复 4 只龙魂亚比「对战入场缩放实例变量」缺失导致战斗卡死。

现象（玩家截图）：
  - 我方出战立绘缩成 44×37.9（几乎看不见）；
  - 没有回合倒计时、所有按钮点不动。

根因：
  战斗系统用「我方亚比实例」(family 2329) 的 2 个实例变量
  「入场缩放比例」「缩放阶段」驱动我方亚比的入场缩放 tween（sheet83 亚比出现缩放_1
  + sheet48/56 流程等待 缩放阶段 变成 "正常" 后才算入场完成、开放操作）。
  这两个实例变量的**定义/默认值**（name/default）不是保存在对象定义里，而是保存在
  对象库 layout 的默认实例数据 [3] 中（写法 [[默认值, 变量名], ...]）：
    老宠 _1 的 [3] = [[1, "入场缩放比例"], ["正常", "缩放阶段"]]
    4 只新龙魂宠 _1 的 [3] = []   ← 之前创建对象时漏了这 2 个变量定义
  运行时创建精灵时 instance_vars 被初始化成 [1, 1] / [] 且变量名空，
  CompareCustomInstanceVar 条件（要求 缩放阶段=="入场"/"正常"）永远不命中：
   1) 入场缩放永远停在 0.1×（440→44 × 379→37.9）；
   2) 战斗流程等待入场完成 → 不进入行动阶段 → 无倒计时、按钮不开放。

修复（以 data_915.json 为底）：
  对象库 p[40][6]（图层组_1 的 [14] 实例列表）里 4 只 _1 的默认实例 [3] 补成
  与其它 87 个亚比 _1 完全相同的 [[1,"入场缩放比例"],["正常","缩放阶段"]]。
  其余数据不动。
"""
import json

SRC = 'data_915.json'
DST = 'data_916.json'
VARS = [[1, '入场缩放比例'], ['正常', '缩放阶段']]
PETS = ['龙·冰罗皇_1', '龙·帝卡_1', '龙·圣羽凌风_1', '龙·炎王_1']


def main():
    root = json.load(open(SRC, encoding='utf-8'))
    p = root['project']
    insts = p[40][6][0][14]
    name2id = {}
    for i, o in enumerate(p[3]):
        if isinstance(o, list) and o and isinstance(o[0], str):
            name2id[o[0]] = i
    want = {name2id[n] for n in PETS}
    done = []
    for it in insts:
        if it[1] in want:
            nm = p[3][it[1]][0]
            assert it[3] == [], (nm, it[3])
            it[3] = json.loads(json.dumps(VARS))
            done.append(nm)
    assert sorted(done) == sorted(PETS), done
    print('patched:', done)
    json.dump(root, open(DST, 'w', encoding='utf-8'), ensure_ascii=False)
    print('saved', DST)


if __name__ == '__main__':
    main()
