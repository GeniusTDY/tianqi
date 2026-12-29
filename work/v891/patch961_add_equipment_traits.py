#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.11.961 阶段1：把 APK 中的 42 件金色装备、30 个缺失特性（21紫+9专属）
写入 H5 数据：装备库/图标动画/鉴定分支/品质颜色，特性库/动画/专属图标。"""
import copy
import json
from pathlib import Path

ROOT = Path('/workspace/work')
V891 = ROOT / 'v891'
BASE = V891 / 'data_960.json'
OUT = V891 / 'data_961.json'
APK = Path('/tmp/qqapk/apk_961.json')

app = json.load(open(APK, encoding='utf-8'))
d = json.load(open(BASE, encoding='utf-8'))
P = d['project']

next_sid = [1924200000000000]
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

def get_array(arr_id):
    for x in P[5][0][7]:
        if isinstance(x, list) and len(x) > 5 and x[1] == arr_id:
            return x
    raise KeyError(arr_id)

# ============ 1. 装备库 1485 + 图标动画 + 鉴定分支 + 金色品质颜色 ============
eq_arr = get_array(1485)
rows = eq_arr[5][4][0]
assert rows[0][0] == '装备名称', rows[0]
existing_eq = {r[0] for r in rows[1:]}
for it in app['gold_items']:
    assert it['name'] not in existing_eq, it['name']
    cat = it['category']
    part = {'武器': '战刃', '护盾': '护盾', '护符': '护符', '护靴': '护靴'}[cat]
    icon_obj = {'战刃': '传说战刃', '护盾': '传说护盾', '护符': '传说护符', '护靴': '传说护靴'}[part]
    stats = [str(x) for x in it['stats']]
    rows.append([it['name'], '金', *stats, part, icon_obj, it['name'], '金', '通用'])
eq_arr[5][0] = 13
eq_arr[5][1] = len(rows)
eq_arr[5][3] = 13 * len(rows)
assert eq_arr[5][1] == 96 and eq_arr[5][3] == 1248

# 装备图标对象 1479 战刃 / 1480 护符 / 1481 护盾 / 1482 护靴
icon_obj_id = {'武器': 1479, '护符': 1480, '护盾': 1481, '护靴': 1482}
atlas_path = app['atlas_path']
atlas_size = app['atlas_size']
for it in app['gold_items']:
    oid = icon_obj_id[it['category']]
    obj = P[3][oid]
    assert not any(a[0] == it['name'] for a in obj[7]), it['name']
    template = obj[7][0]
    anim = copy.deepcopy(template)
    anim[0] = it['name']
    next_sid[0] += 1
    anim[6] = next_sid[0]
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

# 装备品质颜色：sheet106 装备属性文本设置 ev0 中 白/绿/蓝/紫 分支后补 金
ev0 = P[6][106][1][0]
color_list = ev0[7][0][7]
assert len(color_list) == 4
gold_branch = copy.deepcopy(color_list[3])
remap_sids(gold_branch)
gold_branch[5][0][9][1][1][1] = '金'  # 条件参数中的 "紫" -> "金"
gold_branch[6][0][5][4][1] = [0, int('FFFFD700', 16)]
color_list.append(gold_branch)

# 鉴定分支：event9 单件鉴定 / event10 一键鉴定，各补 42 条
bonus_range = {
    2: (30, 39), 3: (32, 44), 4: (30, 39), 5: (32, 44), 6: (36, 50), 7: (28, 38),
}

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
    a[5][0][1] = [0, col]  # param x = 列号
    if use_selected_row:
        a[5][1][1] = [23, '选中装备编号']
    val = a[5][2][1]
    assert val[0] == 19 and val[1] == 96 and val[2][0][0] == 19 and val[2][0][1] == 66, val
    val[2][0][2][0] = [0, lo]
    val[2][0][2][1] = [0, hi]
    return a

# event9
ev9 = P[6][106][1][9]
br9 = ev9[7][0][7][0][7]
tpl9 = None
for b in br9:
    if b[5][0][9][0][1][1] == '传说无双战刃':
        tpl9 = b
        break
assert tpl9 is not None
roll_tpl9 = tpl9[7][0][6][0]
for it in app['gold_items']:
    b = clone_branch(tpl9, it['name'])
    rolls = []
    for idx, val in enumerate(it['stats']):
        if val > 0:
            col = idx + 2
            lo, hi = bonus_range[col]
            rolls.append(make_roll_action(roll_tpl9, col, lo, hi, True))
    assert rolls
    b[7][0][6] = rolls
    br9.append(b)

# event10
ev10 = P[6][106][1][10]
br10 = ev10[7][0][7]
tpl10 = None
for b in br10:
    if b[5][0][9][0][1][1] == '传说无双战刃':
        tpl10 = b
        break
assert tpl10 is not None
acts10 = tpl10[7][0][6]
assert len(acts10) == 12
keep10 = acts10[:10]
roll_tpl10 = acts10[10]
for it in app['gold_items']:
    b = clone_branch(tpl10, it['name'])
    rolls = []
    for idx, val in enumerate(it['stats']):
        if val > 0:
            col = idx + 2
            lo, hi = bonus_range[col]
            rolls.append(make_roll_action(roll_tpl10, col, lo, hi, False))
    b[7][0][6] = b[7][0][6][:10] + rolls
    br10.append(b)

# ============ 2. 特性库 1535 + 特性动画 + 专属图标 ============
tr_arr = get_array(1535)
trows = tr_arr[5][4][0]
assert trows[0][0] == '特性名称' and len(trows) == 19, (trows[0], len(trows))
existing_tr = {r[0] for r in trows[1:]}
for it in app['traits']:
    assert it['name'] not in existing_tr, it['name']
    trows.append([it['name'], it['quality'], it['description']])
tr_arr[5][0] = 3
tr_arr[5][1] = len(trows)
tr_arr[5][3] = 3 * len(trows)
assert tr_arr[5][1] == 49 and tr_arr[5][3] == 147

# 灵锋之噬说明更新为 APK 文本
lf = [r for r in trows[1:] if r[0] == '灵锋之噬'][0]
lf[2] = app['lingfeng_description']

# 特性触发动画：为 9 个会在回合末触发并播放特性的新增特性补动画（克隆灵锋之噬）
triggered_new = {'四吸丸子', '乾坤令', '奇灵之印', '炎王之印', '帝龙之印', '狼王之印', '修罗之印', '阿波罗之印', '宫主之印'}
anim_obj = P[3][1538]
tpl_anim = [a for a in anim_obj[7] if a[0] == '灵锋之噬'][0]
for it in app['traits']:
    if it['name'] not in triggered_new:
        continue
    assert not any(a[0] == it['name'] for a in anim_obj[7]), it['name']
    a = copy.deepcopy(tpl_anim)
    a[0] = it['name']
    next_sid[0] += 1
    a[6] = next_sid[0]
    anim_obj[7].append(a)

# 特性图标新增“专属”品质动画（克隆“紫”）
icon_trait = P[3][5]
assert not any(a[0] == '专属' for a in icon_trait[7])
purple_anim = [a for a in icon_trait[7] if a[0] == '紫'][0]
spec_anim = copy.deepcopy(purple_anim)
spec_anim[0] = '专属'
next_sid[0] += 1
spec_anim[6] = next_sid[0]
icon_trait[7].append(spec_anim)

with open(OUT, 'w', encoding='utf-8') as f:
    json.dump(d, f, ensure_ascii=False, separators=(',', ':'))
print('wrote', OUT, OUT.stat().st_size)
print('eq rows', len(rows), 'traits', len(trows), 'br9', len(br9), 'br10', len(br10))
