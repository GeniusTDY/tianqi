#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.11.961 阶段2：30个新增特性的战斗效果 + 灵锋之噬改为 APK 效果"""
import copy
import json
from pathlib import Path

V891 = Path('/workspace/work/v891')
IN = V891 / 'data_961.json'
OUT = V891 / 'data_961.json'

d = json.load(open(IN, encoding='utf-8'))
P = d['project']

next_sid = [1924400000000000]
def new_sid():
    next_sid[0] += 1
    return next_sid[0]

def remap_sids(obj):
    if isinstance(obj, list):
        for i, v in enumerate(obj):
            if isinstance(v, int) and v >= 1000000000000:
                v = new_sid()
                obj[i] = v
            elif isinstance(v, (list, dict)):
                remap_sids(v)
    elif isinstance(obj, dict):
        for k, v in obj.items():
            if isinstance(v, int) and v >= 1000000000000:
                obj[k] = new_sid()
            elif isinstance(v, (list, dict)):
                remap_sids(v)

# ---------- 基础构件 ----------
TRAIT_TEMPLATE = [5, 154, None, 0, False, False, False, 0, False,
                  [[3, 0], [10, 0], [8, 0], [1, [2, '霸体']], [0, [0, 0]], [7, [2, '']]]]

def cond_trait(name):
    c = copy.deepcopy(TRAIT_TEMPLATE)
    c[7] = new_sid()
    c[9][3][1][1] = name
    return c

def cond_cmp(left, right, op=0):
    return [-1, 41, None, 0, False, False, False, new_sid(), False,
            [[7, left], [8, op], [7, right]]]

def cond_var_str(var, s):
    return cond_cmp([23, var], [2, s], 0)

def cond_var_var(var, other):
    return cond_cmp([23, var], [23, other], 0)

def cond_param_cmp(idx, op, val):
    return cond_cmp([20, 30, 52, False, None, [[0, idx]]], [0, val], op)

def cond_chance(pct):
    return [31, 152, None, 0, False, False, False, new_sid(), False, [[0, [0, pct]]]]

def expr_val(x):
    if isinstance(x, list):
        return x
    if isinstance(x, str):
        return [2, x]
    if isinstance(x, bool):
        return [0, 1 if x else 0]
    if isinstance(x, float):
        return [1, x]
    return [0, x]

def act_setvar(name, expr):
    return [-1, 31, None, new_sid(), False, [[3, 1], [11, name], [7, expr]]]

def act_call(fn, args):
    items = []
    for a in args:
        items.append([7, expr_val(a)])
    return [30, 30, None, new_sid(), False, [[1, [2, fn]], [13] + items]]

def subevent(conds, acts, subs=None):
    e = [0, None, False, None, new_sid(), conds, acts]
    if subs:
        e.append(subs)
    return e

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

# ---------- 1. 新增全局变量 + 战斗初始化清零 ----------
varlist = P[6][129][1]
existing_vars = {v[1] for v in varlist if isinstance(v, list) and len(v) > 1}
new_vars = ['炎王威力生效回合', '狼王附伤生效回合', '阿波罗附伤生效回合']
for vn in new_vars:
    assert vn not in existing_vars
    varlist.append([1, vn, 0, 0, False, False, new_sid(), False, False])

init_ev = P[6][48][1][49]
for vn in new_vars:
    init_ev[6].append(act_setvar(vn, [0, 0]))

# ---------- 2. 回合末特性效果 ----------
root56 = find_event(56, 1790341283907511)
assert root56 is not None
subs56 = root56[7]

# 移除旧版灵锋之噬回合末触发（效果改为每段伤害触发）
before = len(subs56)
subs56[:] = [se for se in subs56 if not (isinstance(se, list) and len(se) > 5 and '"灵锋之噬"' in json.dumps(se[5], ensure_ascii=False))]
assert len(subs56) == before - 1, (before, len(subs56))

tpl = None
for se in subs56:
    if isinstance(se, list) and len(se) > 7 and '"霸体"' in json.dumps(se[5], ensure_ascii=False):
        tpl = se
        break
assert tpl is not None

def add_turn_trait(name, pct, extra_actions):
    se = copy.deepcopy(tpl)
    remap_sids(se)
    # 外层特性条件字符串 霸体 -> name
    se[5][0][9][3][1][1] = name
    child = se[7][0]
    child[5][0][9][0][1] = [0, pct]
    popup = copy.deepcopy(child[6][0])
    popup[3] = new_sid()
    child[6] = [popup] + extra_actions
    subs56.append(se)

# 四吸丸子：35% 吸取对方攻、防、特攻、特防各1级
add_turn_trait('四吸丸子', 35, [
    act_call('属性降低', ['BOSS', 1, 1, 1, 1, 0, 0, 0, 0, 1]),
    act_call('属性提升', ['玩家', 1, 1, 1, 1, 0, 0, 0, 0, 1]),
])
# 乾坤令：8% 全属性+1
add_turn_trait('乾坤令', 8, [
    act_call('属性提升', ['玩家', 1, 1, 1, 1, 1, 1, 1, 1, 1]),
])
# 奇灵之印：35% 保护属性3回合
add_turn_trait('奇灵之印', 35, [
    act_call('保护属性', ['玩家', 3, 1]),
])
# 炎王之印：50% 下回合技能威力+75%
add_turn_trait('炎王之印', 50, [
    act_setvar('炎王威力生效回合', [4, [23, '游戏回合数'], [0, 1]]),
])
# 帝龙之印：35% 免疫异常3回合（两参调用：给玩家全体异常免疫赋3回合）
add_turn_trait('帝龙之印', 35, [
    act_call('免疫异常', [3, 1]),
])
# 狼王之印：60% 下回合攻击附加300固伤
add_turn_trait('狼王之印', 60, [
    act_setvar('狼王附伤生效回合', [4, [23, '游戏回合数'], [0, 1]]),
])
# 修罗之印：60% 回复500体力
add_turn_trait('修罗之印', 60, [
    act_call('回复血量', ['玩家', 500, 1]),
])
# 阿波罗之印：35% 下回合每次攻击附加75固伤
add_turn_trait('阿波罗之印', 35, [
    act_setvar('阿波罗附伤生效回合', [4, [23, '游戏回合数'], [0, 1]]),
])
# 宫主之印：35% 对方全属性2回合不能提升、自身全属性2回合不能下降
add_turn_trait('宫主之印', 35, [
    act_call('不可提升属性', ['BOSS', 2, 1]),
    act_call('保护属性', ['玩家', 2, 1]),
])

# ---------- 3. 统一基础伤害计算中挂载被动/命中效果 ----------
dmg = find_event(69, 1788181833377777)
assert dmg is not None
dsubs = dmg[7]
formula_idx = None
for i, se in enumerate(dsubs):
    if isinstance(se, list) and len(se) > 4 and se[4] == 1788181833377763:
        formula_idx = i
        break
assert formula_idx is not None

pre_events = []
post_events = []

# 19 系别之印：对应系技能威力+15%
seals = [
    ('格斗之印', '格斗'), ('飞行之印', '飞行'), ('爬行之印', '爬行'), ('土之印', '土'),
    ('数码之印', '数码'), ('机械之印', '机械'), ('火之印', '火'), ('水之印', '水'),
    ('木之印', '木'), ('电之印', '电'), ('神秘之印', '神秘'), ('冰之印', '冰'),
    ('上古之印', '上古'), ('暗黑之印', '暗黑'), ('光明之印', '光明'), ('龙之印', '龙'),
    ('圣灵之印', '圣灵'), ('神兵之印', '神兵'), ('王之印', '王'),
]
for tname, elem in seals:
    pre_events.append(subevent(
        [cond_var_str('新伤害使用者', '玩家'), cond_trait(tname), cond_var_str('玩家本回合技能系别', elem)],
        [act_setvar('新伤害倍率', [6, [23, '新伤害倍率'], [1, 1.15]])],
    ))

# 战拳之印：攻击伤害+20%
pre_events.append(subevent(
    [cond_var_str('新伤害使用者', '玩家'), cond_trait('战拳之印')],
    [act_setvar('新伤害倍率', [6, [23, '新伤害倍率'], [1, 1.2]])],
))

# 斗战之印：无视系别微弱（p6 系别克制倍率 0<p6<1 时抵消）
p6_expr = [20, 30, 52, False, None, [[0, 6]]]
pre_events.append(subevent(
    [cond_var_str('新伤害使用者', '玩家'), cond_trait('斗战之印'), cond_param_cmp(6, 2, 1), cond_param_cmp(6, 4, 0)],
    [act_setvar('新伤害倍率', [7, [23, '新伤害倍率'], p6_expr])],
))

# 炎王之印：下回合技能威力+75%
pre_events.append(subevent(
    [cond_var_str('新伤害使用者', '玩家'), cond_trait('炎王之印'), cond_var_var('炎王威力生效回合', '游戏回合数')],
    [act_setvar('新伤害威力', [6, [23, '新伤害威力'], [1, 1.75]])],
))

# 狼王之印：下回合攻击附加300固伤
post_events.append(subevent(
    [cond_var_str('新伤害使用者', '玩家'), cond_trait('狼王之印'), cond_var_var('狼王附伤生效回合', '游戏回合数')],
    [act_setvar('基础伤害结果', [4, [23, '基础伤害结果'], [0, 300]])],
))
# 阿波罗之印：下回合每次攻击附加75固伤
post_events.append(subevent(
    [cond_var_str('新伤害使用者', '玩家'), cond_trait('阿波罗之印'), cond_var_var('阿波罗附伤生效回合', '游戏回合数')],
    [act_setvar('基础伤害结果', [4, [23, '基础伤害结果'], [0, 75]])],
))

# 灵锋之噬：每段造成伤害35%概率提升暴击、闪避各1级
post_events.append(subevent(
    [cond_var_str('新伤害使用者', '玩家'), cond_trait('灵锋之噬'), cond_chance(35)],
    [act_call('属性提升', ['玩家', 0, 0, 0, 0, 0, 0, 1, 1, 0])],
))
# 战拳之印：每段伤害5%概率提升特攻、暴击各1级
post_events.append(subevent(
    [cond_var_str('新伤害使用者', '玩家'), cond_trait('战拳之印'), cond_chance(5)],
    [act_call('属性提升', ['玩家', 0, 0, 1, 0, 0, 0, 1, 0, 0])],
))
# 斗战之印：暴击时吸取对方攻、防、特攻各1级
post_events.append(subevent(
    [cond_var_str('新伤害使用者', '玩家'), cond_trait('斗战之印'), cond_param_cmp(3, 4, 1)],
    [act_call('属性降低', ['BOSS', 1, 1, 1, 0, 0, 0, 0, 0, 0]),
     act_call('属性提升', ['玩家', 1, 1, 1, 0, 0, 0, 0, 0, 0])],
))

dsubs[formula_idx:formula_idx] = pre_events
formula_idx += len(pre_events)
dsubs[formula_idx + 1:formula_idx + 1] = post_events

# ---------- 4. 灵锋之噬暴击伤害 1.08 -> 1.12 ----------
replaced = [0]
def replace_108(x):
    if isinstance(x, list):
        for i, v in enumerate(x):
            if isinstance(v, float) and abs(v - 1.08) < 1e-9:
                x[i] = 1.12
                replaced[0] += 1
            elif isinstance(v, (list, dict)):
                replace_108(v)
    elif isinstance(x, dict):
        for k, v in x.items():
            if isinstance(v, float) and abs(v - 1.08) < 1e-9:
                x[k] = 1.12
                replaced[0] += 1
            elif isinstance(v, (list, dict)):
                replace_108(v)
replace_108(P[6])
print('replaced 1.08 -> 1.12:', replaced[0])
assert replaced[0] >= 15

with open(OUT, 'w', encoding='utf-8') as f:
    json.dump(d, f, ensure_ascii=False, separators=(',', ':'))
print('wrote', OUT, OUT.stat().st_size)
print('pre_events', len(pre_events), 'post_events', len(post_events), 'turn traits appended', 9)
