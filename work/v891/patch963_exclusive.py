#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.11.963：补充官网原系专属内容
- 47 件原系专属金色装备（含同时兼容原系+超系者，穿戴限制统一改为仅原系最终形态）
- 亚历之印（仅原系亚历山大，技能威力+30%）
同步：装备库、图标动画、鉴定分支、随机装备池、特性库、特性池、伤害计算逻辑。"""
import copy
import json
from pathlib import Path

V891 = Path('/workspace/work/v891')
SLIM = Path('/workspace/work/slim/assets/www')
IN = V891 / 'data_962.json'
OUT = V891 / 'data_963.json'
META = json.load(open(V891 / 'official963.json', encoding='utf-8'))

items = META['items']
atlas_path = META['atlas_path']
atlas_size = META['atlas_size']
assert len(items) == 47

d = json.load(open(IN, encoding='utf-8'))
P = d['project']

# ---------- sid 分配 ----------
max_sid = [0]
def scan_max(x):
    if isinstance(x, int):
        if x >= 1000000000000 and x > max_sid[0]:
            max_sid[0] = x
    elif isinstance(x, list):
        for v in x: scan_max(v)
    elif isinstance(x, dict):
        for v in x.values(): scan_max(v)
scan_max(P)
next_sid = [max(max_sid[0], 1924630000000000)]
def new_sid():
    next_sid[0] += 1
    return next_sid[0]
def remap_sids(obj):
    if isinstance(obj, list):
        for i, v in enumerate(obj):
            if isinstance(v, int) and v >= 1000000000000:
                next_sid[0] += 1
                obj[i] = next_sid[0]
            elif isinstance(v, (list, dict)):
                remap_sids(v)
    elif isinstance(obj, dict):
        for k, v in obj.items():
            if isinstance(v, int) and v >= 1000000000000:
                next_sid[0] += 1
                obj[k] = next_sid[0]
            elif isinstance(v, (list, dict)):
                remap_sids(v)

def get_array(aid):
    for x in P[5][0][7]:
        if isinstance(x, list) and len(x) > 5 and x[1] == aid:
            return x
    raise KeyError(aid)

# ---------- 1. 装备库 1485 ----------
eq_arr = get_array(1485)
rows = eq_arr[5][4][0]
assert rows[0][0] == '装备名称' and len(rows) == 96, (rows[0], len(rows))
existing_eq = {r[0] for r in rows[1:]}
for it in items:
    assert it['name'] not in existing_eq, it['name']
    stats = [str(x) for x in it['stats']]
    rows.append([it['name'], '金', *stats, it['part'], it['icon_obj'], it['name'], '金', it['wear']])
eq_arr[5][0] = 13
eq_arr[5][1] = len(rows)
eq_arr[5][3] = 13 * len(rows)
assert eq_arr[5][1] == 143 and eq_arr[5][3] == 1859

# ---------- 2. 装备图标动画 ----------
for it in items:
    obj = P[3][it['oid']]
    assert not any(a[0] == it['name'] for a in obj[7]), it['name']
    anim = copy.deepcopy(obj[7][0])
    anim[0] = it['name']
    anim[6] = new_sid()
    x, y, w, h = it['atlas']
    fr = anim[7][0]
    assert len(fr) == 14 and fr[0].startswith('assets/images/'), fr
    fr[0] = atlas_path
    fr[1] = atlas_size
    fr[2] = x
    fr[3] = y
    fr[4] = w
    fr[5] = h
    fr[13] = [-0.5, -0.5, w, w, h]
    anim[7] = [fr]
    obj[7].append(anim)

# ---------- 3. 鉴定分支（sheet106 event9/10） ----------
bonus_range = {2: (30, 39), 3: (32, 44), 4: (30, 39), 5: (32, 44), 6: (36, 50), 7: (28, 38)}

def clone_branch(template, new_name):
    b = copy.deepcopy(template)
    remap_sids(b)
    def rep(x):
        if isinstance(x, list):
            for i, v in enumerate(x):
                if isinstance(v, str):
                    if v == '传说无双战刃':
                        x[i] = new_name
                elif isinstance(v, (list, dict)):
                    rep(v)
        elif isinstance(x, dict):
            for k, v in x.items():
                if isinstance(v, str) and v == '传说无双战刃':
                    x[k] = new_name
                elif isinstance(v, (list, dict)):
                    rep(v)
    rep(b)
    return b

def make_roll_action(template, col, lo, hi, use_selected_row):
    a = copy.deepcopy(template)
    remap_sids(a)
    a[5][0][1] = [0, col]
    if use_selected_row:
        a[5][1][1] = [23, '选中装备编号']
    val = a[5][2][1]
    assert val[0] == 19 and val[1] == 96 and val[2][0][0] == 19 and val[2][0][1] == 66, val
    val[2][0][2][0] = [0, lo]
    val[2][0][2][1] = [0, hi]
    return a

ev9 = P[6][106][1][9]
br9 = ev9[7][0][7][0][7]
tpl9 = None
for b in br9:
    if isinstance(b, list) and len(b) > 5 and b[5][0][9][0][1][1] == '传说无双战刃':
        tpl9 = b
        break
assert tpl9 is not None
roll_tpl9 = tpl9[7][0][6][0]
for it in items:
    b = clone_branch(tpl9, it['name'])
    rolls = []
    for idx, val in enumerate(it['stats']):
        if val > 0:
            col = idx + 2
            lo, hi = bonus_range[col]
            rolls.append(make_roll_action(roll_tpl9, col, lo, hi, True))
    assert rolls, it['name']
    b[7][0][6] = rolls
    br9.append(b)

ev10 = P[6][106][1][10]
br10 = ev10[7][0][7]
tpl10 = None
for b in br10:
    if isinstance(b, list) and len(b) > 5 and b[5][0][9][0][1][1] == '传说无双战刃':
        tpl10 = b
        break
assert tpl10 is not None
acts10 = tpl10[7][0][6]
assert len(acts10) == 12
roll_tpl10 = acts10[10]
for it in items:
    b = clone_branch(tpl10, it['name'])
    rolls = []
    for idx, val in enumerate(it['stats']):
        if val > 0:
            col = idx + 2
            lo, hi = bonus_range[col]
            rolls.append(make_roll_action(roll_tpl10, col, lo, hi, False))
    b[7][0][6] = b[7][0][6][:10] + rolls
    br10.append(b)

# ---------- 4. 随机池：47 件装备 + 亚历之印 ----------
def find_str_array(root, sample_names):
    res = []
    def rec(x):
        if isinstance(x, list):
            if len(x) >= 4 and all(isinstance(v, list) and len(v) == 2 and v[0] == 2 and isinstance(v[1], str) for v in x):
                names = {v[1] for v in x}
                if any(n in names for n in sample_names):
                    res.append(x)
            for v in x:
                if isinstance(v, list):
                    rec(v)
    rec(root)
    return res

for si, sample in [(87, ['传说无双战刃']), (125, ['普通铁齿战刃'])]:
    arrs = find_str_array(P[6][si], sample)
    assert len(arrs) == 1, (si, len(arrs))
    arr = arrs[0]
    have = {v[1] for v in arr}
    for it in items:
        if it['name'] not in have:
            arr.append([2, it['name']])

# ---------- 5. 特性库 1535：亚历之印 ----------
tr_arr = get_array(1535)
trows = tr_arr[5][4][0]
assert trows[0][0] == '特性名称' and len(trows) == 54, (trows[0], len(trows))
assert not any(r[0] == '亚历之印' for r in trows[1:])
trows.append(['亚历之印', '专属', '亚历山大专用，亚比技能威力+30%。'])
tr_arr[5][0] = 3
tr_arr[5][1] = len(trows)
tr_arr[5][3] = 3 * len(trows)
assert tr_arr[5][1] == 55 and tr_arr[5][3] == 165

for si, sample in [(87, ['狂斗志']), (125, ['怒吼'])]:
    arrs = find_str_array(P[6][si], sample)
    assert len(arrs) == 1, (si, len(arrs))
    arr = arrs[0]
    if '亚历之印' not in {v[1] for v in arr}:
        arr.append([2, '亚历之印'])

# ---------- 6. 亚历之印战斗效果：玩家技能威力 +30% ----------
TRAIT_TEMPLATE = [5, 154, None, 0, False, False, False, 0, False,
                  [[3, 0], [10, 0], [8, 0], [1, [2, '霸体']], [0, [0, 0]], [7, [2, '']]]]
def cond_trait(name):
    c = copy.deepcopy(TRAIT_TEMPLATE)
    c[7] = new_sid()
    c[9][3][1][1] = name
    return c
def cond_var_str(var, s):
    return [-1, 41, None, 0, False, False, False, new_sid(), False,
            [[7, [23, var]], [8, 0], [7, [2, s]]]]
def act_setvar(name, expr):
    return [-1, 31, None, new_sid(), False, [[3, 1], [11, name], [7, expr]]]
def subevent(conds, acts):
    return [0, None, False, None, new_sid(), conds, acts]

def find_event(sheet_i, sid):
    def rec(evs):
        for e in evs:
            if isinstance(e, list) and len(e) > 4 and e[4] == sid:
                return e
            if isinstance(e, list) and len(e) > 7 and isinstance(e[7], list):
                r = rec(e[7])
                if r:
                    return r
        return None
    return rec(P[6][sheet_i][1])

dmg = find_event(69, 1788181833377777)
assert dmg is not None
dsubs = dmg[7]
formula_idx = None
for i, se in enumerate(dsubs):
    if isinstance(se, list) and len(se) > 4 and se[4] == 1788181833377763:
        formula_idx = i
        break
assert formula_idx is not None
alex_event = subevent(
    [cond_var_str('新伤害使用者', '玩家'), cond_trait('亚历之印')],
    [act_setvar('新伤害威力', [6, [23, '新伤害威力'], [1, 1.3]])],
)
dsubs.insert(formula_idx, alex_event)

with open(OUT, 'w', encoding='utf-8') as f:
    json.dump(d, f, ensure_ascii=False, separators=(',', ':'))

print('wrote', OUT, OUT.stat().st_size)
print('eq rows', len(rows), 'br9', len(br9), 'br10', len(br10), 'traits', len(trows))
print('sid end', next_sid[0])
