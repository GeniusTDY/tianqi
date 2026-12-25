#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.11.789：修复首次切换点击时描述与按钮不同步。

改动（仍不依赖 refTable.js）：
- 悬停进入/切换装备图标（UID 变化）时，除了刷新文字，同时按状态重建 佩戴装备小面板+对应按钮（创建在指针处，不逐帧移动）。
- 因此悬停即同时出现描述+按钮；点 装备/重鉴/鉴定/卸下 后（EV3~EV6 会清空悬停 UID），若指针仍在图标上，
  下一帧悬停事件会一并刷新描述与对应新状态按钮。
- 指针离开图标且不在弹窗/按钮上时：描述收起并销毁弹窗；在按钮上则保留弹窗可点。
"""
import json, copy

SRC = '/workspace/work/pkg789/assets/www/data.json'
OUT = '/workspace/work/new789_data.json'

d = json.load(open(SRC, encoding='utf-8'))
p = d['project']
objs = p[3]

SID = [1800080000000000]
def sid():
    SID[0] += 1
    return SID[0]

def mk_action(obj_id, act_id, params=None):
    a = [obj_id, act_id, None, sid(), False]
    if params is not None:
        a.append(params)
    return a

def mk_cond(obj_id, cond_id, params=None, inverted=False):
    return [obj_id, cond_id, None, 0, False, inverted, False, sid(), False] + ([params] if params is not None else [])

def mk_event(conds, acts, children=None):
    return [0, None, False, None, sid(), conds, acts, children or []]

def compare(a_expr, op, b_expr):
    return mk_cond(-1, 41, [[7, a_expr], [8, op], [7, b_expr]])

def set_var(name, expr, is_num=True):
    return mk_action(-1, 31, [[3, 1 if is_num else 0], [11, name], [7, expr]])

MOUSE_X = [20, 2, 108, False, None]
MOUSE_Y = [20, 2, 109, False, None]
IMG = '亚比背包动态UI'

def img_pt(axis_expr_id, idx):
    return [20, 1486, axis_expr_id, False, None, [[0, idx]]]

P1X = img_pt(119, 1)
P1Y = img_pt(120, 1)
P2X = img_pt(119, 2)
P2Y = img_pt(120, 2)

def create_obj(obj_id, x_expr, y_expr):
    return mk_action(-1, 54, [[4, obj_id], [5, [2, IMG]], [0, x_expr], [0, y_expr]])

def create_panel_and_btn(btn_id, point):
    x = img_pt(119, point)
    y = img_pt(120, point)
    return [create_obj(1486, MOUSE_X, MOUSE_Y), create_obj(btn_id, x, y)]

sheet104 = p[6][104][1]
EV3 = sheet104[3]
A = EV3[7][0]
A0 = A[7][0]
H = EV3[7][1]
Z = EV3[7][2]
rest = EV3[7][3:]

# --- A0：刷新文字 + 选中变量 + 重建弹窗（按状态）---
old_a0_acts = A0[6]
assert len(old_a0_acts) == 3
uid_set = old_a0_acts[2]
new_a0_acts = [
    old_a0_acts[0],  # SetText 装备名字
    old_a0_acts[1],  # SetText 装备属性 ""
    uid_set,         # SetVar 装备悬停UID
    set_var('选中装备', [21, 2348, True, None, 0], is_num=False),
    set_var('选中装备编号', [21, 2348, False, None, 7], is_num=True),
    mk_action(1486, 57),
    mk_action(1487, 58),
    mk_action(1488, 58),
    mk_action(1489, 58),
    mk_action(1490, 58),
]
A0[6] = new_a0_acts

STATE_EXPR = [21, 2348, True, None, 8]
def state_is(s):
    return compare(STATE_EXPR, 0, [2, s])

ev_identified = mk_event([state_is('已鉴定')], [create_obj(1486, MOUSE_X, MOUSE_Y), create_obj(1487, P1X, P1Y), create_obj(1490, P2X, P2Y)])
ev_unidentified = mk_event([state_is('未鉴定')], create_panel_and_btn(1489, 1))
ev_reward = mk_event([state_is('奖励')], create_panel_and_btn(1489, 1))
ev_worn = mk_event([state_is('佩戴')], create_panel_and_btn(1488, 1))

# A0 原有 3 个文字/颜色子事件，再追加 4 个创建分支
assert len(A0[7]) == 3
A0[7] = A0[7] + [ev_identified, ev_unidentified, ev_reward, ev_worn]

# --- X：离开图标且不在弹窗/按钮上 -> 收起描述并销毁弹窗 ---
def rect_test(px, py, hw, hh):
    dx = [19, 182, [[5, MOUSE_X, px]]]
    dy = [19, 182, [[5, MOUSE_Y, py]]]
    return [10, [15, dx, [0, hw]], [15, dy, [0, hh]]]

btn_rect = [11, rect_test(P1X, P1Y, 23, 15), rect_test(P2X, P2Y, 23, 15)]
x_conds = [
    mk_cond(2, 88, [[4, 2348]], inverted=True),      # 鼠标不在装备图标上
    mk_cond(2, 88, [[4, 1486]], inverted=True),      # 鼠标不在面板上
    compare(btn_rect, 3, [0, 0]),                    # 不在按钮矩形内（<=0）
    mk_cond(-1, 89),                                 # TriggerOnce
]
x_acts = [
    mk_action(1486, 57),
    mk_action(1487, 58),
    mk_action(1488, 58),
    mk_action(1489, 58),
    mk_action(1490, 58),
    set_var('装备悬停UID', [3, [0, 1]], is_num=True),
]
# 复用 H 的隐藏描述动作（前3个）保持坐标一致
hide_acts = copy.deepcopy(H[6][:3])
X = mk_event(x_conds, x_acts + hide_acts)

EV3[7] = [A, H, Z, X] + rest

with open(OUT, 'w', encoding='utf-8') as f:
    json.dump(d, f, ensure_ascii=False, separators=(',', ':'))
print('written', OUT)
