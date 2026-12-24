#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.11.788：参考信息卡物品的做法，去掉 refTable.js 自定义动作。

- 悬停装备图标：描述(底框/名字/属性)逐帧跟随指针（Sprite/Text 原生 SetPos，无需 refTable）。
- 点击装备图标：按原游戏 EV2 逻辑在点击处创建 佩戴装备小面板 + 对应按钮（已鉴定:穿戴+重鉴，未鉴定/奖励:鉴定，佩戴:卸下），
  并同步 选中装备/选中装备编号；按钮之后不再移动（信息卡 使用按钮 同款）。
- 指针离开图标：Else + TriggerOnce 收起描述并清空悬停 UID；弹窗保留，直到下一次点击图标/点按钮/切页/关背包。
- 删除 装备提示保持 变量、冻结逻辑与自定义 MoveButton 调用。
"""
import json, copy

PATH787 = '/workspace/work/chk/assets/www/data.json'
PATH786 = '/workspace/work/z786/assets/www/data.json'
OUT = '/workspace/work/new787_data.json'

d = json.load(open(PATH787, encoding='utf-8'))
o = json.load(open(PATH786, encoding='utf-8'))
p = d['project']
po = o['project']
objs = p[3]

# 1) 删除新增的全局变量「装备提示保持」
gvars = p[6][129][1]
gvars[:] = [v for v in gvars if v[1] != '装备提示保持']

# 2) e104 提示界面
sheet104 = p[6][104][1]
EV = sheet104[3]
ch = EV[7]
assert len(ch) >= 7
P0, A, B, C, H = ch[0], ch[1], ch[2], ch[3], ch[4]
rest = ch[5:]

A0 = A[7][0]
A1 = A[7][1]

# A0: 只保留 刷新文字 + 更新悬停 UID
a0acts = A0[6]
assert len(a0acts) == 10
A0[6] = a0acts[:3]
# A0 children: 只保留原来的文字/颜色分支（前3个）
assert len(A0[7]) == 7
A0[7] = A0[7][:3]

# A1: 只保留描述三件套跟随（原生 SetPos）
a1acts = A1[6]
assert len(a1acts) == 9
A1[6] = a1acts[:3]

# H: 参考信息卡 EV5：鼠标不在装备图标上 + 静态UI可见 + TriggerOnce，收起描述并清 UID，不销毁弹窗
old_c6 = po[6][104][1][3][7][3]  # 原道具离开隐藏事件（反向 mouse over + LayerVisible + TriggerOnce）
assert old_c6[5][0][1] == 88 and old_c6[5][0][5] is True
c0 = copy.deepcopy(old_c6[5][0])
c0[9] = [[4, 2348]]
H[5] = [c0, copy.deepcopy(old_c6[5][1]), copy.deepcopy(old_c6[5][2])]
H[6] = copy.deepcopy(po[6][104][1][3][7][1][6])  # 隐藏描述 x3 + UID=-1

# Z: 背包静态 UI 不可见（关闭背包/切出）时清理弹窗
SID = [1800070000000000]
def sid():
    SID[0] += 1
    return SID[0]
def mk_action(obj_id, act_id, params=None):
    a = [obj_id, act_id, None, sid(), False]
    if params is not None: a.append(params)
    return a
def mk_cond(obj_id, cond_id, params=None, inverted=False):
    return [obj_id, cond_id, None, 0, False, inverted, False, sid(), False] + ([params] if params is not None else [])
z_acts = [mk_action(1486, 57), mk_action(1487, 58), mk_action(1488, 58), mk_action(1489, 58), mk_action(1490, 58),
          mk_action(-1, 31, [[3, 0], [11, '装备悬停UID'], [7, [3, [0, 1]]]])]
Z = [0, None, False, None, sid(),
     [mk_cond(-1, 162, [[5, [2, '亚比背包静态UI']]], inverted=True), mk_cond(-1, 89)],
     z_acts, []]

EV[7] = [A, H, Z] + rest

# 3) e106
sheet106 = p[6][106][1]
sheet106[2] = copy.deepcopy(po[6][106][1][2])  # 恢复原点击创建弹窗逻辑
EV2 = sheet106[2]
# 追加 奖励 状态分支（复制未鉴定子事件并改文本）
un_child = None
for c in EV2[7]:
    if '未鉴定' in json.dumps(c[5], ensure_ascii=False):
        un_child = c
        break
assert un_child is not None
rw = copy.deepcopy(un_child)
s = json.dumps(rw, ensure_ascii=False).replace('未鉴定', '奖励')
rw = json.loads(s)
# 重新生成唯一 sid，避免与复制源重复
def resids(x):
    if isinstance(x, list):
        if len(x) >= 8 and isinstance(x[7], int) and x[7] > 1700000000000000:
            x[7] = sid()
        for v in x: resids(v)
resids(rw)
EV2[7].append(rw)

# EV3~EV6 保留（已含 UID=-1 收尾）

with open(OUT, 'w', encoding='utf-8') as f:
    json.dump(d, f, ensure_ascii=False, separators=(',', ':'))
print('written', OUT)
