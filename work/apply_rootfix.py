#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""从 data.json 事件表根治「装备页描述+按钮显示并跟随指针」问题。

改动点：
1) 对象 佩戴装备小面板(1486) 设为点击穿透（不再挡住装备图标/按钮的原生命中）。
2) 新增全局变量「装备提示保持」，用于每帧判断指针是否停在弹窗/按钮上（冻结）。
3) 亚比背包系统 e104 事件「提示界面」：
   - 悬停装备图标时：描述跟随指针（每帧 SetPos，名字 Y=Mouse.Y+5，属性 Y=Mouse.Y+35）；
     换装备时更新文字/选中装备变量，并按状态销毁重建弹窗（已鉴定:穿戴+重鉴，未鉴定/奖励:鉴定，佩戴:卸下）。
   - 指针在面板/按钮上时冻结（保持位置与显示）。
   - 不在图标也不在弹窗上时收起：描述移回 (-100,-100)、销毁弹窗、清空悬停 UID。
   - 以上都限定在「装备界面」页签，切页/关背包自动清理。
4) 亚比装备系统 e106：
   - 点击装备图标事件(EV2) 只保留同步选中变量，不再销毁/重建弹窗（弹窗改由悬停维护）。
   - 四个按钮点击事件(EV3~EV6) 结束时把 装备悬停UID 清为 -1，下次悬停重新生成文字与弹窗。
"""

import json, copy, sys

PATH = '/workspace/work/full/assets/www/data.json'

SID = [1800050000000000]
def sid():
    SID[0] += 1
    return SID[0]

d = json.load(open(PATH, encoding='utf-8'))
p = d['project']
objs = p[3]
sheets = p[6]

# ---------- 1. 1486 touch_pass ----------
assert objs[1486][0] == '佩戴装备小面板'
objs[1486][12] = True

# ---------- 2. 新增全局变量 ----------
gvars = sheets[129][1]
assert sheets[129][0] == '<globalVariables>'
for v in gvars:
    assert v[1] != '装备提示保持'
gvars.append([1, '装备提示保持', 0, 0, False, False, sid(), False, False])

# ---------- 工具 ----------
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
INFO = 1257

def anim_is_equip():
    return compare([20, INFO, 148, False, None], 0, [2, '装备界面'])

def setpos2(obj_id, x_expr, y_expr):
    act = 110 if obj_id in (1270, 1272) else 107  # Text / Sprite 各自的 SetPos2
    return mk_action(obj_id, act, [[0, [0, 1]], [0, x_expr], [0, [0, 1]], [0, y_expr]])

# 自定义动作（refTable 末尾追加，索引 259）：移动 xfButton
MOVE_BUTTON_ACT = 259
def move_btn(obj_id, x_expr, y_expr):
    return mk_action(obj_id, MOVE_BUTTON_ACT, [[0, x_expr], [0, y_expr]])

def img_pt(axis_expr_id, idx):
    # axis_expr_id: 119=ImagePointX, 120=ImagePointY
    return [20, 1486, axis_expr_id, False, None, [[0, idx]]]

P1X = img_pt(119, 1)
P1Y = img_pt(120, 1)
P2X = img_pt(119, 2)
P2Y = img_pt(120, 2)

def create_obj(obj_id, x_expr, y_expr):
    return mk_action(-1, 54, [[4, obj_id], [5, [2, IMG]], [0, x_expr], [0, y_expr]])

def create_panel_and_buttons(btn_id, point):
    x = img_pt(119, point)
    y = img_pt(120, point)
    acts = [create_obj(1486, MOUSE_X, MOUSE_Y)]
    acts.append(create_obj(btn_id, x, y))
    return acts

# ---------- 3. e104 提示界面 ----------
assert sheets[104][0] == '亚比背包系统'
sheet104 = sheets[104][1]
EV_HINT = sheet104[3]
assert EV_HINT[1] == [True, '提示界面'], EV_HINT[1]
old_c0 = EV_HINT[7][0]   # 悬停装备图标
old_c1 = EV_HINT[7][1]   # Else 隐藏
rest = EV_HINT[7][2:]
assert old_c0[7][0][0] == 0 and len(old_c0[7][0][5]) == 1 and old_c0[7][0][5][0][1] == 41
A = copy.deepcopy(old_c0)
A0 = A[7][0]

# --- A.0：换装备时更新文字/选中/重建弹窗 ---
old_acts = A0[6]
assert len(old_acts) == 6
set_text_name = old_acts[3]
set_text_attr = old_acts[4]
set_uid = old_acts[5]
new_a0_acts = [
    set_text_name,
    set_text_attr,
    set_uid,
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

ev_identified = mk_event([state_is('已鉴定')], [create_obj(1486, MOUSE_X, MOUSE_Y),
                    create_obj(1487, P1X, P1Y),
                    create_obj(1490, P2X, P2Y)])
ev_unidentified = mk_event([state_is('未鉴定')], create_panel_and_buttons(1489, 1))
ev_reward = mk_event([state_is('奖励')], create_panel_and_buttons(1489, 1))
ev_worn = mk_event([state_is('佩戴')], create_panel_and_buttons(1488, 1))

A0[7] = A0[7] + [ev_identified, ev_unidentified, ev_reward, ev_worn]

# --- A.1：每帧跟随 + 标记保持 ---
follow_acts = [
    setpos2(1276, MOUSE_X, MOUSE_Y),
    setpos2(1270, MOUSE_X, [4, MOUSE_Y, [0, 35]]),
    setpos2(1272, MOUSE_X, [4, MOUSE_Y, [0, 5]]),
    setpos2(1486, MOUSE_X, MOUSE_Y),
    move_btn(1487, P1X, P1Y),
    move_btn(1488, P1X, P1Y),
    move_btn(1489, P1X, P1Y),
    move_btn(1490, P2X, P2Y),
    set_var('装备提示保持', [0, 1], is_num=True),
]
A1 = mk_event([], follow_acts)
A[7] = [A0, A1]
# 悬停条件增加「装备界面」页签
A[5] = A[5] + [anim_is_equip()]

# --- P0：每帧先清零保持标记 ---
P0 = mk_event([], [set_var('装备提示保持', [0, 0], is_num=True)])

# --- B：指针在面板上 -> 保持 ---
B = mk_event([anim_is_equip(), mk_cond(2, 88, [[4, 1486]])],
             [set_var('装备提示保持', [0, 1], is_num=True)])

# --- C：指针在按钮矩形内 -> 保持 ---
def rect_test(px, py, hw, hh):
    dx = [19, 182, [[5, MOUSE_X, px]]]   # abs(mouseX - px)
    dy = [19, 182, [[5, MOUSE_Y, py]]]   # abs(mouseY - py)
    return [10, [15, dx, [0, hw]], [15, dy, [0, hh]]]  # dx<=hw and dy<=hh

btn_rect = [11, rect_test(P1X, P1Y, 23, 15), rect_test(P2X, P2Y, 23, 15)]  # 两组按钮矩形取或
uid_ge = compare([23, '装备悬停UID'], 1, [3, [0, 1]])  # != -1
C = mk_event([anim_is_equip(), uid_ge, compare(btn_rect, 4, [0, 0])],
             [set_var('装备提示保持', [0, 1], is_num=True)])

# --- H：离开图标与弹窗 -> 收起 ---
hide_acts = copy.deepcopy(old_c1[6]) + [
    mk_action(1486, 57),
    mk_action(1487, 58),
    mk_action(1488, 58),
    mk_action(1489, 58),
    mk_action(1490, 58),
]
H = mk_event([
    compare([23, '装备提示保持'], 0, [0, 0]),
    mk_cond(-1, 89),  # TriggerOnce
], hide_acts)

EV_HINT[7] = [P0, A, B, C, H] + rest

# ---------- 4. e106 ----------
assert sheets[106][0] == '亚比装备系统'
sheet106 = sheets[106][1]

# EV2 点击装备图标：只保留同步选中变量
EV_CLICK = sheet106[2]
assert EV_CLICK[0] == 0 and EV_CLICK[5][0][0] == 2 and EV_CLICK[5][0][1] == 91
EV_CLICK[6] = EV_CLICK[6][:2]
EV_CLICK[7] = []

# EV3~EV6 按钮点击：追加 装备悬停UID = -1
for idx in (3, 4, 5, 6):
    ev = sheet106[idx]
    ev[6].append(set_var('装备悬停UID', [3, [0, 1]], is_num=True))

with open(PATH, 'w', encoding='utf-8') as f:
    json.dump(d, f, ensure_ascii=False, separators=(',', ':'))

print('done')
