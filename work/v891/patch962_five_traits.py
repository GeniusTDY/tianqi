#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.11.962 将新 APK（超纪元1.2.1）独有的 5 个紫色特性内置到 H5：
四灵之印 / 众神之印 / 炎阳之印 / 究极之印 / 星神之眼。
同时补齐特性库、动画、随机池、战斗初始化和对应战斗效果。"""
import copy
import json
from pathlib import Path

V891 = Path('/workspace/work/v891')
IN = V891 / 'data_961.json'
OUT = V891 / 'data_962.json'

d = json.load(open(IN, encoding='utf-8'))
P = d['project']

# ---------- sid 分配：从当前最大 sid 之后递增，避免冲突 ----------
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
next_sid = [max(max_sid[0], 1924610000000000)]
def new_sid():
    next_sid[0] += 1
    return next_sid[0]

def remap_sids(obj):
    if isinstance(obj, list):
        for i, v in enumerate(obj):
            if isinstance(v, int) and v >= 1000000000000:
                obj[i] = new_sid()
            elif isinstance(v, (list, dict)):
                remap_sids(v)
    elif isinstance(obj, dict):
        for k, v in obj.items():
            if isinstance(v, int) and v >= 1000000000000:
                obj[k] = new_sid()
            elif isinstance(v, (list, dict)):
                remap_sids(v)

# ---------- 基础构件（与 v3.11.961 一致） ----------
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

def cond_expr_str(expr, s):
    return cond_cmp(expr, [2, s], 0)

def cond_var_cmp(var, other, op=0):
    return cond_cmp([23, var], [23, other], op)

def cond_var_int(var, val, op=0):
    return cond_cmp([23, var], [0, val], op)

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

def act_setxy(obj, x_expr, y_expr, v_expr):
    return [obj, 78, None, new_sid(), False, [[0, x_expr], [0, y_expr], [7, v_expr]]]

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

def find_parent_event(sheet_i, child_sid):
    def rec(evs):
        for e in evs:
            if isinstance(e, list) and len(e) > 7 and isinstance(e[7], list):
                for c in e[7]:
                    if isinstance(c, list) and len(c) > 4 and c[4] == child_sid:
                        return e
                r = rec(e[7])
                if r:
                    return r
        return None
    return rec(P[6][sheet_i][1])

def get_array(arr_id):
    for x in P[5][0][7]:
        if isinstance(x, list) and len(x) > 5 and x[1] == arr_id:
            return x
    raise KeyError(arr_id)

# ---------- 1. 特性库 1535：追加 5 个紫色特性 ----------
FIVE = [
    ('四灵之印', '紫', '回合末50%概率等概率触发一种灵兽效果，相同效果不叠加。青龙：下次攻击附带麻痹；白虎：下次攻击扣除目标全部技能各5点PP；朱雀：下次攻击25%概率秒杀；玄武：一个战斗回合伤害抗性提升80%。'),
    ('众神之印', '紫', '受到致命伤害时，60%几率触发「众神·神佑」效果，不死且回复体力至20%'),
    ('炎阳之印', '紫', '下回合伤害翻倍'),
    ('究极之印', '紫', '变身时35%概率增加变身回合数3回合'),
    ('星神之眼', '紫', '上古星龙专用，上古星龙技能威力+35%'),
]
tr_arr = get_array(1535)
trows = tr_arr[5][4][0]
assert trows[0][0] == '特性名称' and len(trows) == 49, (trows[0], len(trows))
existing_tr = {r[0] for r in trows[1:]}
for name, quality, desc in FIVE:
    assert name not in existing_tr, name
    trows.append([name, quality, desc])
tr_arr[5][0] = 3
tr_arr[5][1] = len(trows)
tr_arr[5][3] = 3 * len(trows)
assert tr_arr[5][1] == 54 and tr_arr[5][3] == 162

# 特性触发动画 1538：为 5 个特性补动画（克隆灵锋之噬）
anim_obj = P[3][1538]
tpl_anim = [a for a in anim_obj[7] if a[0] == '灵锋之噬'][0]
for name, _, _ in FIVE:
    assert not any(a[0] == name for a in anim_obj[7]), name
    a = copy.deepcopy(tpl_anim)
    a[0] = name
    next_sid[0] += 1
    a[6] = next_sid[0]
    anim_obj[7].append(a)

# ---------- 2. 新全局变量 + 战斗初始化清零 ----------
new_vars = [
    '四灵之印_随机', '四灵之印_青龙', '四灵之印_白虎', '四灵之印_朱雀',
    '四灵之印_玄武生效回合', '炎阳生效回合',
]
varlist = P[6][129][1]
existing_vars = {v[1] for v in varlist if isinstance(v, list) and len(v) > 1}
for vn in new_vars:
    assert vn not in existing_vars, vn
    varlist.append([1, vn, 0, 0, False, False, new_sid(), False, False])

init_ev = P[6][48][1][49]
for vn in new_vars:
    init_ev[6].append(act_setvar(vn, [0, 0]))

# ---------- 3. 回合末特性：四灵之印 / 炎阳之印 ----------
root56 = find_event(56, 1790341283907511)
assert root56 is not None
subs56 = root56[7]

tpl = None
for se in subs56:
    if isinstance(se, list) and len(se) > 7 and '"霸体"' in json.dumps(se[5], ensure_ascii=False):
        tpl = se
        break
assert tpl is not None

def add_turn_trait(name, pct, extra_actions):
    se = copy.deepcopy(tpl)
    remap_sids(se)
    se[5][0][9][3][1][1] = name
    child = se[7][0]
    child[5][0][9][0][1] = [0, pct]
    popup = copy.deepcopy(child[6][0])
    popup[3] = new_sid()
    child[6] = [popup] + extra_actions
    subs56.append(se)

# 四灵之印：50% 触发，等概率四选一；相同效果不叠加
# roll = floor(rand(1,5)) -> 1..4
roll_expr = [19, 96, [[19, 66, [[0, 1], [0, 5]]]]]
si_roll = [23, '四灵之印_随机']
def keep_if_roll(target_var, k, value_expr):
    return [18, [12, si_roll, [0, k]], value_expr, [23, target_var]]

add_turn_trait('四灵之印', 50, [
    act_setvar('四灵之印_随机', roll_expr),
    act_setvar('四灵之印_青龙', keep_if_roll('四灵之印_青龙', 1, [0, 1])),
    act_setvar('四灵之印_白虎', keep_if_roll('四灵之印_白虎', 2, [0, 1])),
    act_setvar('四灵之印_朱雀', keep_if_roll('四灵之印_朱雀', 3, [0, 1])),
    act_setvar('四灵之印_玄武生效回合', keep_if_roll(
        '四灵之印_玄武生效回合', 4, [4, [23, '游戏回合数'], [0, 1]])),
])

# 炎阳之印：每回合末令下回合伤害翻倍
add_turn_trait('炎阳之印', 100, [
    act_setvar('炎阳生效回合', [4, [23, '游戏回合数'], [0, 1]]),
])

# ---------- 4. 统一基础伤害计算：挂载被动 / 触发效果 ----------
dmg = find_event(69, 1788181833377777)
assert dmg is not None
dsubs = dmg[7]
formula_idx = None
for i, se in enumerate(dsubs):
    if isinstance(se, list) and len(se) > 4 and se[4] == 1788181833377763:
        formula_idx = i
        break
assert formula_idx is not None

# 4.1 公式前：星神之眼（玩家技能威力+35%）、四灵玄武（BOSS伤害-80%）
boss_attack_expr = [2, 'BOSS']
pre_events = [
    # 星神之眼：上古星龙技能威力+35%；H5 无上古星龙本体，按特性持有者生效
    subevent(
        [cond_var_str('新伤害使用者', '玩家'), cond_trait('星神之眼')],
        [act_setvar('新伤害威力', [6, [23, '新伤害威力'], [1, 1.35]])],
    ),
    # 四灵之印·玄武：一个战斗回合内受到的伤害抗性提升80%（等价伤害×0.2）
    subevent(
        [cond_var_str('新伤害使用者', 'BOSS'), cond_trait('四灵之印'),
         cond_var_cmp('四灵之印_玄武生效回合', '游戏回合数')],
        [act_setvar('新伤害倍率', [6, [23, '新伤害倍率'], [1, 0.2]])],
    ),
]
dsubs[formula_idx:formula_idx] = pre_events
formula_idx += len(pre_events)

# 4.2 公式后（floor 前）：炎阳之印 ×2、四灵 青龙/白虎/朱雀
floor_idx = None
for i, se in enumerate(dsubs):
    if isinstance(se, list) and len(se) > 4 and se[4] == 1788181833377766:
        floor_idx = i
        break
assert floor_idx is not None

boss_hp_expr = [20, 477, 42, False, None,
                [[0, 13], [20, 481, 42, False, None, [[0, 3], [23, 'BOSS出战列表指针']]]]]

post_events = [
    # 炎阳之印：下回合伤害翻倍
    subevent(
        [cond_var_str('新伤害使用者', '玩家'), cond_trait('炎阳之印'),
         cond_var_cmp('炎阳生效回合', '游戏回合数')],
        [act_setvar('基础伤害结果', [6, [23, '基础伤害结果'], [0, 2]])],
    ),
    # 四灵之印·青龙：下次攻击附带麻痹（触发后消耗）
    subevent(
        [cond_var_str('新伤害使用者', '玩家'), cond_trait('四灵之印'),
         cond_var_int('四灵之印_青龙', 1)],
        [act_call('添加异常状态', ['麻痹', 2, 'BOSS', 1]),
         act_setvar('四灵之印_青龙', [0, 0])],
    ),
    # 四灵之印·白虎：下次攻击扣除目标全部技能各5点PP（触发后消耗）
    subevent(
        [cond_var_str('新伤害使用者', '玩家'), cond_trait('四灵之印'),
         cond_var_int('四灵之印_白虎', 1)],
        [act_call('扣除PP值', ['BOSS', 5, 1]),
         act_setvar('四灵之印_白虎', [0, 0])],
    ),
    # 四灵之印·朱雀：下次攻击25%概率秒杀（以追加目标当前体力实现即死，触发后消耗）
    subevent(
        [cond_var_str('新伤害使用者', '玩家'), cond_trait('四灵之印'),
         cond_var_int('四灵之印_朱雀', 1), cond_chance(25)],
        [act_setvar('基础伤害结果', [4, [23, '基础伤害结果'], boss_hp_expr]),
         act_setvar('四灵之印_朱雀', [0, 0])],
    ),
    # 朱雀未命中概率时也消耗本次“下次攻击”标记
    subevent(
        [cond_var_str('新伤害使用者', '玩家'), cond_trait('四灵之印'),
         cond_var_int('四灵之印_朱雀', 1)],
        [act_setvar('四灵之印_朱雀', [0, 0])],
    ),
]
dsubs[floor_idx:floor_idx] = post_events

# ---------- 5. 众神之印：受致命伤害 60% 不死并回复至 20% 体力 ----------
death_ev = find_event(69, 1790341283906396)
assert death_ev is not None
death_branch_host = find_parent_event(69, 1790341283906415)
assert death_branch_host is not None and isinstance(death_branch_host[7], list)
death_subs = death_branch_host[7]
insert_idx = None
for i, se in enumerate(death_subs):
    if isinstance(se, list) and len(se) > 4 and se[4] == 1790341283906415:
        insert_idx = i
        break
assert insert_idx is not None

state_expr = [20, 2271, 42, False, None, [[0, 10], [0, 0]]]
max_hp_expr = [20, 478, 42, False, None,
               [[0, 12], [23, '行动记录_受击ID']]]
heal20_expr = [19, 96, [[6, max_hp_expr, [1, 0.2]]]]
zhongshen = subevent(
    [cond_var_str('行动记录_受击方', '玩家'),
     cond_expr_str(state_expr, '待播放阵亡'),
     cond_trait('众神之印'), cond_chance(60)],
    [act_setxy(478, [0, 13], [23, '行动记录_受击ID'], heal20_expr),
     act_setxy(2271, [0, 10], [0, 0], [2, '待播放复活'])],
)
death_subs.insert(insert_idx, zhongshen)

# ---------- 6. 究极之印：变身时 35% 概率增加变身回合数 3 回合 ----------
transform_ev = find_event(56, 1790341283905211)
assert transform_ev is not None
parent = find_parent_event(56, 1790341283905211)
assert parent is not None and isinstance(parent[7], list)
idx = parent[7].index(transform_ev)
juji = subevent(
    [cond_var_str('玩家操作', '究极变身'), cond_trait('究极之印'), cond_chance(35)],
    [act_setxy(484, [0, 2], [23, '玩家出战列表指针'],
               [4, [20, 484, 42, False, None, [[0, 2], [23, '玩家出战列表指针']]], [0, 3]])],
)
parent[7].insert(idx + 1, juji)

# ---------- 7. 加入特性随机池（sheet87 随机特性礼包 / sheet125 星盘奇遇特性） ----------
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

for si, sample in [(87, ['狂斗志']), (125, ['怒吼'])]:
    arrs = find_str_array(P[6][si], sample)
    assert len(arrs) == 1, (si, len(arrs))
    arr = arrs[0]
    have = {v[1] for v in arr}
    for name, _, _ in FIVE:
        if name not in have:
            arr.append([2, name])

with open(OUT, 'w', encoding='utf-8') as f:
    json.dump(d, f, ensure_ascii=False, separators=(',', ':'))

print('wrote', OUT, OUT.stat().st_size)
print('traits', len(trows), 'new_vars', len(new_vars), 'pre', len(pre_events), 'post', len(post_events))
print('sid range end', next_sid[0])
