#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.11.793：把信息卡「背包物品」页(背包系统 e87)迁移为纯 data 事件，与装备页/亚比道具页同构。
从 pkg792 的 data.json 生成 new793_data.json。
"""
import json, copy, sys

SRC = '/workspace/work/pkg792/assets/www/data.json'
OUT = '/workspace/work/new793_data.json'

d = json.load(open(SRC, encoding='utf-8'))
p = d['project']
proj_types = p[3]
events_root = p[6]

# ---------- 基础对象/常量 ----------
ICON = 2339     # 背包道具 family
BG = 921        # 物品说明(Sprite, 217x138, hotspot 1,0)
NAME = 920      # 物品名字(Text)
DESC = 919      # 物品描述(Text)
PANEL = 934     # 使用道具小面板
BTN = 935       # 使用按钮
ARR = 928       # 物品信息数组
BATCH_UI = 1505 # 批量使用界面
LAYER = '信息卡'
GUIDE_UID = '信息卡悬停UID'

SH87 = events_root[87][1]   # 背包系统事件列表

_sid = 1800120000000000
def sid():
    global _sid
    _sid += 1
    return _sid

def mk_cond(obj, cid, params=None, inverted=False, trigger=False):
    c = [obj, cid, None, 1 if trigger else 0, False, bool(inverted), False, sid(), False]
    if params is not None:
        c.append(params)
    return c

def mk_act(obj, act, params=None):
    a = [obj, act, None, sid(), False]
    if params is not None:
        a.append(params)
    return a

def mk_ev(conds, acts, children=None):
    return [0, None, False, None, sid(), conds, acts, children or []]

def cmp_expr(lhs, op, rhs):
    """op: 0= 1=!= 2=< 3=<= 4=> 5=>="""
    return mk_cond(-1, 41, [[7, lhs], [8, op], [7, rhs]])

def mouse_over(obj, inverted=False):
    return mk_cond(2, 88, [[4, obj]], inverted=inverted)

def layer_vis(name, inverted=False):
    return mk_cond(-1, 162, [[5, [2, name]]], inverted=inverted)

def trigger_once():
    return mk_cond(-1, 89)

def on_layer(obj, layer_name):
    return mk_cond(obj, 122, [[5, [2, layer_name]]])

def set_var(name, expr, numeric=True):
    return mk_act(-1, 31, [[3, 1 if numeric else 0], [11, name], [7, expr]])

def minus_one():
    # 与亚比道具页清理事件一致：取负字面量 1（不能直接写字面量 -1，否则表达式参数非法）
    return [3, [0, 1]]

def destroy(obj, kind=57):
    """Sprite=57, xfButton=58, Text=60"""
    return mk_act(obj, kind)

def mouse_x():
    return [20, 2, 108, False, None]

def mouse_y():
    return [20, 2, 109, False, None]

def pos_bg_mouse():
    # 921 物品说明(Sprite#107) @ (Mouse.X, Mouse.Y)
    return mk_act(BG, 107, [[0, [0, 1]], [0, mouse_x()], [0, [0, 1]], [0, mouse_y()]])

def pos_text_mouse(obj, dy):
    # Text#110 SetPos2 @ (Mouse.X, Mouse.Y + dy)
    return mk_act(obj, 110, [[0, [0, 1]], [0, mouse_x()], [0, [0, 1]], [0, [4, mouse_y(), [0, dy]]]])

def hide_tooltip_acts():
    """三段描述移出屏幕 (-100,-100)，与旧事件一致"""
    neg = [3, [0, 100]]
    return [
        mk_act(BG, 107, [[0, [0, 1]], [0, neg], [0, [0, 1]], [0, neg]]),
        mk_act(DESC, 110, [[0, [0, 1]], [0, neg], [0, [0, 1]], [0, neg]]),
        mk_act(NAME, 110, [[0, [0, 1]], [0, neg], [0, [0, 1]], [0, neg]]),
    ]

def arr_at(row_idx, y_expr):
    return [20, ARR, 42, False, None, [[0, row_idx], y_expr]]

def arr_cur_y():
    return [20, ARR, 77, False, None]

# ---------- 1) 新增全局变量：信息卡悬停UID ----------
gv_list = events_root[129][1]
if not any(isinstance(g, list) and len(g) > 1 and g[1] == GUIDE_UID for g in gv_list):
    tmpl = None
    for g in gv_list:
        if isinstance(g, list) and len(g) > 1 and g[1] == '道具悬停UID':
            tmpl = copy.deepcopy(g); break
    assert tmpl is not None
    tmpl[1] = GUIDE_UID
    tmpl[2] = 0          # number
    tmpl[3] = -1
    tmpl[6] = 1800120000000001
    gv_list.append(tmpl)

# ---------- 2) 面板/说明的点击穿透直接写在对象属性里(不再依赖 autoRuntime) ----------
# 934 面板 + 信息卡说明/名字/描述 + 亚比道具页说明/名字/描述（原 autoRuntime cache 代设，现写进数据）
for oid in (PANEL, BG, NAME, DESC, 1275, 1269, 1271):
    proj_types[oid][12] = True

# ---------- 3) 重写背包系统 e87 的悬停/点击/清理事件 ----------
def mouse_cids(ev, cid, obj=None):
    """事件条件中指定 Mouse 条件(cid 88/91)的 inverted 列表；obj 不为空时只算该对象"""
    out = []
    for c in ev[5] or []:
        if not (isinstance(c, list) and len(c) > 7):
            continue
        if c[0] != 2 or c[1] != cid:
            continue
        if obj is not None:
            params = c[9] if len(c) > 9 and c[9] else []
            if not any(isinstance(pr, list) and len(pr) > 1 and pr[0] == 4 and pr[1] == obj for pr in params):
                continue
        out.append(bool(c[5]))
    return out

remove_idx = []
old_hover_idx = None
old_leave_idx = None
for idx, ev in enumerate(SH87):
    if not isinstance(ev, list) or len(ev) < 7:
        continue
    has_info_layer = False
    for c in ev[5] or []:
        if isinstance(c, list) and len(c) > 8 and c[0] == -1 and c[1] == 162 and not c[5]:
            params = c[9] if len(c) > 9 and c[9] else []
            if params == [[5, [2, LAYER]]]:
                has_info_layer = True
    if not has_info_layer:
        continue
    h8 = mouse_cids(ev, 88, ICON)
    h91 = mouse_cids(ev, 91, ICON)
    # 旧悬停 e87/4：Mouse#88(2339, 非反) + LayerVisible 信息卡 + TriggerOnce
    if h8 == [False]:
        old_hover_idx = idx
        continue
    # 旧离开 e87/5：Mouse#88(2339, 反) + LayerVisible 信息卡 + TriggerOnce
    if h8 == [True]:
        old_leave_idx = idx
        continue
    # 旧点击 e87/3 与 e87/9：Mouse#91(2339) + LayerVisible 信息卡
    if h91:
        remove_idx.append(idx)

assert old_hover_idx is not None and old_leave_idx is not None, (old_hover_idx, old_leave_idx)
assert len(remove_idx) == 2, remove_idx
print('old hover idx', old_hover_idx, 'leave idx', old_leave_idx, 'click idx', remove_idx)

# --- 新悬停父事件 ---
hover_parent = mk_ev(
    [mouse_over(ICON), layer_vis(LAYER), cmp_expr([20, BATCH_UI, 146, False, None], 0, [0, 0])],
    [],
    [
        # a0：UID 变化 -> 刷新文本 + 面板/按钮
        mk_ev(
            [cmp_expr([20, ICON, 157, False, None], 1, [23, GUIDE_UID])],
            [
                set_var(GUIDE_UID, [20, ICON, 157, False, None], numeric=True),
                set_var('已选中的道具', [2, ''], numeric=False),
                pos_bg_mouse(),
                pos_text_mouse(DESC, 57),
                pos_text_mouse(NAME, 10),
            ],
            [
                # 只销毁信息卡图层上的本页面板/按钮
                mk_ev([on_layer(PANEL, LAYER)], [destroy(PANEL, 57)]),
                mk_ev([on_layer(BTN, LAYER)], [destroy(BTN, 58)]),
                # 遍历 物品信息数组 找到当前道具行 -> 填名字/描述；可使用则建面板+按钮
                mk_ev(
                    [
                        mk_cond(ARR, 75, [[3, 1]]),
                        mk_cond(ARR, 76, [[8, 0], [7, [21, ICON, True, None, 0]]]),
                    ],
                    [
                        mk_act(NAME, 44, [[7, arr_at(0, arr_cur_y())]]),
                        mk_act(DESC, 44, [[7, arr_at(1, arr_cur_y())]]),
                    ],
                    [
                        mk_ev(
                            [mk_cond(ARR, 50, [[0, [0, 2]], [0, arr_cur_y()], [8, 0], [7, [2, '是']]])],
                            [
                                mk_act(-1, 54, [[4, PANEL], [5, [2, LAYER]], [0, mouse_x()], [0, mouse_y()]]),
                                mk_act(-1, 54, [[4, BTN], [5, [2, LAYER]],
                                                [0, [20, PANEL, 119, False, None, [[0, 1]]]],
                                                [0, [20, PANEL, 120, False, None, [[0, 1]]]]]),
                                mk_act(BTN, 166, [[1, [2, '']]]),
                                set_var('已选中的道具', arr_at(0, arr_cur_y()), numeric=False),
                            ],
                        )
                    ],
                ),
            ],
        ),
        # 每帧跟随指针
        mk_ev([], [pos_bg_mouse(), pos_text_mouse(DESC, 57), pos_text_mouse(NAME, 10)]),
    ],
)

# --- 离开图标：收起说明、清 UID，保留面板/按钮（允许移向按钮） ---
leave_ev = mk_ev(
    [mouse_over(ICON, inverted=True), layer_vis(LAYER), trigger_once()],
    hide_tooltip_acts() + [set_var(GUIDE_UID, minus_one(), numeric=True)],
)

# --- 离开图标且不在面板/按钮矩形内：销毁面板/按钮 ---
btn_rect = [
    10,
    [15, [19, 182, [[5, mouse_x(), [20, PANEL, 119, False, None, [[0, 1]]]]]], [0, 20]],
    [15, [19, 182, [[5, mouse_y(), [20, PANEL, 120, False, None, [[0, 1]]]]]], [0, 12]],
]
clear_ev = mk_ev(
    [
        on_layer(PANEL, LAYER),
        mouse_over(ICON, inverted=True),
        mouse_over(PANEL, inverted=True),
        cmp_expr(btn_rect, 3, [0, 0]),
        layer_vis(LAYER),
        trigger_once(),
    ],
    hide_tooltip_acts() + [
        destroy(PANEL, 57),
        destroy(BTN, 58),
        set_var(GUIDE_UID, minus_one(), numeric=True),
    ],
)

# --- 关闭信息卡页（图层隐藏）：清理本页面板/按钮 + 收起说明 ---
close_ev = mk_ev(
    [layer_vis(LAYER, inverted=True), trigger_once()],
    hide_tooltip_acts() + [set_var(GUIDE_UID, minus_one(), numeric=True)],
    [
        mk_ev([on_layer(PANEL, LAYER)], [destroy(PANEL, 57)]),
        mk_ev([on_layer(BTN, LAYER)], [destroy(BTN, 58)]),
    ],
)

new_events = []
for idx, ev in enumerate(SH87):
    if idx in remove_idx:
        continue
    if idx == old_hover_idx:
        new_events.append(hover_parent)
        continue
    if idx == old_leave_idx:
        new_events.append(leave_ev)
        new_events.append(clear_ev)
        new_events.append(close_ev)
        continue
    new_events.append(ev)

events_root[87][1] = new_events

json.dump(d, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print('written', OUT, 'events now', len(new_events))
