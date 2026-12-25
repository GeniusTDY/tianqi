#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.11.791：亚比背包「道具页」同构根治（纯 data 事件，不依赖 refTable.js）。

与装备页 v789/v790 一致：
- 悬停/切换道具图标（实例 UID 变化）时，统一刷新「道具说明 + 名称/描述 + 使用小面板 934 + 使用按钮 1509」；
- 每帧跟随指针（1275/1269/1271 按原偏移）；
- 离开图标隐藏说明；离开图标且不在小面板/按钮上时销毁弹窗；关背包/切页/使用刷新统一清理；
- 点击道具（e105 EV0）只同步选中变量 + 置失效标记，不再重复创建弹窗；
- 使用按钮（e105 EV2）保留原功能，批量界面分支清理说明与弹窗但不重置 UID，避免批量界面打开时被悬停立即重建。
"""
import json, copy

SRC = '/workspace/work/new790_data.json'
OUT = '/workspace/work/new791_data.json'

d = json.load(open(SRC, encoding='utf-8'))
p = d['project']

SID = [1800090000000000]
def sid():
    SID[0] += 1
    return SID[0]

# 校验 SID 前缀未被占用
used = set()
def scan_sids(x):
    if isinstance(x, list):
        if len(x) > 4 and isinstance(x[4], int) and 1800090000000000 <= x[4] <= 1800099999999999:
            used.add(x[4])
        for y in x:
            scan_sids(y)
scan_sids(p[6])
assert not used, used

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
DYN = '亚比背包动态UI'
TIP = '亚比背包道具描述'

def img_pt(obj_id, axis_expr_id, idx):
    return [20, obj_id, axis_expr_id, False, None, [[0, idx]]]

def on_layer(obj_id, layer_name):
    return mk_cond(obj_id, 122, [[5, [2, layer_name]]])

def create_obj(obj_id, x_expr, y_expr, layer):
    return mk_action(-1, 54, [[4, obj_id], [5, [2, layer]], [0, x_expr], [0, y_expr]])

def destroy(obj_id):
    aid = 57 if obj_id in (1275, 934) else (60 if obj_id in (1269, 1271) else 58)
    return mk_action(obj_id, aid)

def rect_test(px, py, hw, hh):
    dx = [19, 182, [[5, MOUSE_X, px]]]
    dy = [19, 182, [[5, MOUSE_Y, py]]]
    return [10, [15, dx, [0, hw]], [15, dy, [0, hh]]]

# ---------- 1. 新增全局变量 道具悬停UID ----------
gvar_uid = copy.deepcopy(p[6][129][1][244])  # 模板：装备悬停UID
assert gvar_uid[1] == '装备悬停UID' and gvar_uid[2] == 0 and gvar_uid[3] == -1
gvar_uid[1] = '道具悬停UID'
gvar_uid[6] = sid()
p[6][129][1].append(gvar_uid)

# ---------- 2. sheet104 EV3 道具页悬停/清理重构 ----------
sheet104 = p[6][104][1]
EV3 = sheet104[3]
ch = EV3[7]
assert len(ch) == 10
A, H, Z, X = ch[0], ch[1], ch[2], ch[3]
old_hover, old_hide, tail = ch[4], ch[5], ch[6:]
assert len(old_hover[6]) == 3 and len(old_hover[7]) == 1
old_fill = old_hover[7][0]

# 复用原有跟随动作（1275@Mouse, 1269@Mouse+57, 1271@Mouse+10，保持原道具页视觉偏移）
follow_acts = copy.deepcopy(old_hover[6])
assert follow_acts[2][0] == 1271 and follow_acts[2][5][3] == [0, [20, 2, 109, False, None]]
follow_acts[2][5][3][1] = [4, [20, 2, 109, False, None], [0, 10]]

# I：悬停道具图标（每帧）
tab_cond = copy.deepcopy(A[5][2])  # Compare 1257.AnimationName
assert tab_cond[1] == 41 and tab_cond[9][2][1][1] == '装备界面'
tab_cond[7] = sid()
tab_cond[9][2][1][1] = '道具界面'
hover_conds = [copy.deepcopy(old_hover[5][0]), copy.deepcopy(old_hover[5][1]), tab_cond]
hover_conds[0][7] = sid()
hover_conds[1][7] = sid()
# 批量使用弹窗（1505）打开期间不触发悬停重建，避免鼠标回到图标时在弹窗上叠出说明/使用按钮
hover_conds.append(compare([20, 1505, 146, False, None], 0, [0, 0]))

# A0：UID 变化 -> 同步选中 + 重建 说明/名称/描述 + 使用小面板/按钮
uid_cond = copy.deepcopy(A[7][0][5][0])
assert uid_cond[1] == 41 and uid_cond[9][0][1][1] == 2348 and uid_cond[9][2][1][1] == '装备悬停UID'
uid_cond[7] = sid()
uid_cond[9][0][1][1] = 2347
uid_cond[9][2][1][1] = '道具悬停UID'

settext_btn = copy.deepcopy(p[6][105][1][0][7][0][6][2])  # 1509 SetText ""
assert settext_btn[0] == 1509 and settext_btn[1] == 166

a0_acts = [
    set_var('道具悬停UID', [20, 2347, 157, False, None], is_num=True),
    set_var('已选中的道具', [21, 2347, True, None, 0], is_num=False),
    destroy(1275),
    destroy(1269),
    destroy(1271),
    destroy(934),
    destroy(1509),
    create_obj(1275, MOUSE_X, MOUSE_Y, TIP),
    create_obj(1269, MOUSE_X, [4, MOUSE_Y, [0, 57]], TIP),
    create_obj(1271, MOUSE_X, [4, MOUSE_Y, [0, 10]], TIP),
    create_obj(934, MOUSE_X, MOUSE_Y, DYN),
    create_obj(1509, img_pt(934, 119, 1), img_pt(934, 120, 1), DYN),
    settext_btn,
]
a0 = mk_event([uid_cond], a0_acts, [copy.deepcopy(old_fill)])

# H_i：离开图标（但仍在面板/按钮上）-> 收起说明并置失效，不销毁弹窗
hi_conds = [copy.deepcopy(old_hide[5][0]), copy.deepcopy(old_hide[5][1]), mk_cond(-1, 89)]
hi_conds[0][7] = sid()
hi_conds[1][7] = sid()
hi_acts = [destroy(1275), destroy(1269), destroy(1271), set_var('道具悬停UID', [3, [0, 1]])]
hi = mk_event(hi_conds, hi_acts)

# Z_i：关背包（静态UI层隐藏）-> 全清理
# 注意：使用道具小面板 934 与信息卡「背包物品」页共用，必须限定只销毁本页图层上的实例
zi_conds = [mk_cond(-1, 162, [[5, [2, '亚比背包静态UI']]], inverted=True), mk_cond(-1, 89)]
zi_acts = [destroy(1275), destroy(1269), destroy(1271), destroy(1509), set_var('道具悬停UID', [3, [0, 1]])]
zi = mk_event(zi_conds, zi_acts, [mk_event([on_layer(934, DYN)], [destroy(934)])])

# X_i：离开图标且不在小面板/按钮矩形内 -> 全清理
P1X = img_pt(934, 119, 1)
P1Y = img_pt(934, 120, 1)
btn_rect = rect_test(P1X, P1Y, 20, 12)
# 仅在亚比背包道具页生效：避免在信息卡「背包物品」/主界面误销毁共用的 使用道具小面板 934
xi_tab = copy.deepcopy(tab_cond)
xi_tab[7] = sid()
xi_conds = [
    on_layer(934, DYN),
    mk_cond(2, 88, [[4, 2347]], inverted=True),
    mk_cond(2, 88, [[4, 934]], inverted=True),
    compare(btn_rect, 3, [0, 0]),
    mk_cond(-1, 162, [[5, [2, '亚比背包静态UI']]]),
    xi_tab,
    mk_cond(-1, 89),
]
xi_acts = [destroy(1275), destroy(1269), destroy(1271), destroy(934), destroy(1509), set_var('道具悬停UID', [3, [0, 1]])]
xi = mk_event(xi_conds, xi_acts)

# 跟随动作放到无条件子事件（与装备页 A1 结构完全一致）
follow_ev = mk_event([], follow_acts)
I = mk_event(hover_conds, [], [a0, follow_ev])
EV3[7] = [A, H, Z, X, I, hi, zi, xi] + tail

# ---------- 3. sheet104 EV0（面板设置）清理道具侧悬停对象 ----------
EV0_104 = sheet104[0]
EV0_104[6] = EV0_104[6] + [
    destroy(1509),
    destroy(1275),
    destroy(1269),
    destroy(1271),
    set_var('道具悬停UID', [3, [0, 1]]),
]
# 934 与信息卡背包物品页共用：只销毁亚比背包动态UI图层上的实例
EV0_104[7] = EV0_104[7] + [mk_event([on_layer(934, DYN)], [destroy(934)])]

# ---------- 4. sheet105 EV0：点击道具只同步选中 + 置失效，不再重复创建 ----------
sheet105 = p[6][105][1]
EV0_105 = sheet105[0]
old_sub = EV0_105[7][0]
set_sel = copy.deepcopy(old_sub[6][-1])
assert set_sel[0] == -1 and set_sel[1] == 31 and set_sel[5][1][1] == '已选中的道具'
EV0_105[6] = [set_sel, set_var('道具悬停UID', [3, [0, 1]])]
EV0_105[7] = []

# ---------- 5. sheet105 EV2：使用按钮逻辑（2.1 批量分支清理 + 不重置；2.2 重置） ----------
EV2 = sheet105[2]
subs = EV2[7]
assert len(subs) == 3
assert subs[1][6][0][0] == 934 and subs[1][6][1][0] == 1509 and subs[1][6][2][0] == 30
assert subs[1][6][2][5][0][1][1] == '批量使用道具'
# 2.1 批量分支：销毁说明/弹窗，不重置 UID（批量界面打开期间不被悬停立即重建）
subs[1][6] = [
    destroy(934), destroy(1509),
    destroy(1275), destroy(1269), destroy(1271),
] + subs[1][6][2:]

assert subs[2][6][0][0] == 934 and subs[2][6][1][0] == 1509 and subs[2][6][2][0] == 30
assert subs[2][6][2][5][0][1][1] == '使用亚比道具'
# 2.2 普通使用分支：销毁弹窗并重置 UID，下一帧若指针仍在图标上则与说明一起重建
subs[2][6] = subs[2][6] + [set_var('道具悬停UID', [3, [0, 1]])]

with open(OUT, 'w', encoding='utf-8') as f:
    json.dump(d, f, ensure_ascii=False, separators=(',', ':'))
print('written', OUT)
