# -*- coding: utf-8 -*-
# 二次深度审计修复：4只亚比技能代码问题
# 读取 data_892.json -> 输出 data_893.json
import json, copy, os

BASE = '/workspace/work/v891'
SRC = os.path.join(BASE, 'data_892.json')
OUT = os.path.join(BASE, 'data_893.json')
root = json.load(open(SRC, encoding='utf-8'))
p = root['project']

# ---------------- sid 工具 ----------------
used_ints = set()
def collect_ints(x):
    if isinstance(x, list):
        for v in x:
            collect_ints(v)
    elif isinstance(x, int) and x > 10**12:
        used_ints.add(x)
collect_ints(p[6])
counter = [0]
def new_sid():
    while True:
        counter[0] += 1
        s = 1924000099100000 + counter[0]
        if s not in used_ints:
            used_ints.add(s)
            return s

def find_event(sid):
    res = []
    def w(x):
        if isinstance(x, list):
            if len(x) >= 5 and isinstance(x[4], int) and x[4] == sid:
                res.append(x)
                return True
            for v in x:
                if isinstance(v, list) and w(v):
                    return True
        return False
    w(p[6])
    return res[0] if res else None

def param(n):
    return [20, 30, 52, False, None, [[0, n]]]

def cmp_cond(left, op, right):
    return [-1, 41, None, 0, False, False, False, new_sid(), False,
            [[7, left], [8, op], [7, right]]]

def setvar(name, expr):
    return [-1, 31, None, new_sid(), False, [[3, 1], [11, name], [7, expr]]]

def call_action(name, args):
    return [30, 30, None, new_sid(), False,
            [[1, [2, name]], [13] + [[7, a] for a in args]]]

def call_name(a):
    try:
        if a[0] == 30 and a[1] == 30:
            return a[5][0][1][1]
    except Exception:
        pass
    return None

def mode01():
    return [18, [12, [23, '效果结算方式'], [0, 0]], [0, 0], [0, 1]]

changed = []

# ---------------- 1) 441 红莲双击：多段命中 mode=2 也执行 ----------------
sw = find_event(1790341283913452)
assert sw is not None
case441 = sw[7][441]
gate = None
def find_gate(ev):
    global gate
    if not (isinstance(ev, list) and len(ev) >= 5):
        return
    for c in (ev[5] if isinstance(ev[5], list) else []):
        if isinstance(c, list) and len(c) > 9 and c[1] == 41:
            s = json.dumps(c, ensure_ascii=False)
            if '效果结算方式' in s:
                gate = c
                return
    for se in (ev[7] if len(ev) > 7 and isinstance(ev[7], list) else []):
        if isinstance(se, list):
            find_gate(se)
find_gate(case441)
assert gate is not None
old_expr = gate[9][0][1]
assert '[0, 2]' not in json.dumps(old_expr, ensure_ascii=False)
gate[9][0][1] = [11, old_expr, [12, [23, '效果结算方式'], [0, 2]]]
changed.append(('红莲双击 gate 增加 mode=2', 441))

# ---------------- 2) 移除自定义技能外层 490 守卫（helper 已内部处理） ----------------
for ci in [435, 436, 439, 441, 443, 444, 445, 446, 453, 454, 455, 457, 459, 461, 463, 465, 466, 467]:
    c = sw[7][ci]
    removed = []
    def strip490(ev):
        if not (isinstance(ev, list) and len(ev) >= 5):
            return
        if isinstance(ev[5], list) and ev[5]:
            keep = []
            for cond in ev[5]:
                s = json.dumps(cond, ensure_ascii=False).replace(' ', '')
                if isinstance(cond, list) and (',490,' in s or '[490,' in s):
                    removed.append(ev[4])
                else:
                    keep.append(cond)
            ev[5] = keep
        for se in (ev[7] if len(ev) > 7 and isinstance(ev[7], list) else []):
            if isinstance(se, list):
                strip490(se)
    strip490(c)
    if removed:
        changed.append(('移除外层490守卫 case%d' % ci, removed))

# ---------------- 3) 444 破次元斩：改用原生吸取（第11参传使用者） ----------------
for sid in (1924000000001086, 1924000000006896):
    ev = find_event(sid)
    assert ev is not None
    acts = [a for a in ev[6] if call_name(a) != '属性提升']
    assert len(acts) == 1 and call_name(acts[0]) == '属性降低'
    args = acts[0][5][1]
    assert args[0] == 13 and len(args) == 11, args
    args.append([7, [23, '效果使用者']])
    ev[6] = acts
    changed.append(('破次元斩使用原生吸取', sid))

# ---------------- 4) 225 红莲业火 / 50 光之耀：结算方式归一化 ----------------
for ci, fn in ((225, '添加异常状态'), (50, '清空增益')):
    c = sw[7][ci]
    found = []
    def w(ev):
        if not (isinstance(ev, list) and len(ev) >= 5):
            return
        for a in (ev[6] if isinstance(ev[6], list) else []):
            if call_name(a) == fn:
                found.append(a)
        for se in (ev[7] if len(ev) > 7 and isinstance(ev[7], list) else []):
            if isinstance(se, list):
                w(se)
    w(c)
    assert len(found) == 1, (ci, fn, len(found))
    a = found[0]
    args = a[5][1]
    assert args[-1][1] == [23, '效果结算方式'], args[-1]
    args[-1][1] = mode01()
    changed.append(('结算方式归一化 case%d %s' % (ci, fn), a[3]))

# ---------------- 5) 265 霜冻护佑：BOSS 分支 489 无该行导致保护失效 ----------------
ev265b = find_event(1924000000012034)
assert ev265b is not None
old_actions = [call_name(a) for a in ev265b[6]]
assert '保护属性' in old_actions, old_actions
ev265b[5] = []
ev265b[6] = [call_action('保护属性', [[2, 'BOSS'], [0, 5], mode01()])]
changed.append(('霜冻护佑 BOSS 分支直接保护', 1924000000012034))

# ---------------- 6) 圣·羽：按阵营独立叠层 + 仅对风暴目标 + 非连续重置 ----------------
# 6.1 新增全局变量
gvars = p[6][129][1]
existing_names = {v[1] for v in gvars if isinstance(v, list) and len(v) > 1}
for vn in ('圣羽叠层_玩家', '圣羽叠层_BOSS'):
    if vn not in existing_names:
        gvars.append([1, vn, 0, 0, False, False, new_sid(), False, False])
        changed.append(('新增全局变量', vn))
# 6.2 战斗初始化清零
init_ev = find_event(1924000000001535)
assert init_ev is not None
for vn in ('圣羽叠层_玩家', '圣羽叠层_BOSS'):
    init_ev[6].append(setvar(vn, [0, 0]))
changed.append(('圣羽叠层战斗初始化', 1924000000001535))

# 6.3 case448 叠层逻辑：连续则 +1 封顶4，否则重置为1
for sid, prev_var, stack_var in (
    (1924000000001132, '敌方上回合使用技能名', '圣羽叠层_BOSS'),
    (1924000000006913, '我方上回合使用技能名', '圣羽叠层_玩家'),
):
    ev = find_event(sid)
    assert ev is not None
    ev[5] = []
    cond = [12, [23, prev_var], [2, '圣·羽']]
    inc = [19, 150, [[4, [23, stack_var], [0, 1]], [0, 4]]]  # min(stack+1, 4)
    expr = [18, cond, inc, [0, 1]]
    ev[6] = [setvar(stack_var, expr)]
    changed.append(('圣·羽叠层逻辑', sid))

# 6.4 hooks：仅当目标有风暴；按阵营取层数；非连续按0层
def repl_stack(expr, prev_var, stack_var):
    cnt = [0]
    stack_expr = [18, [12, [23, prev_var], [2, '圣·羽']], [23, stack_var], [0, 0]]
    def r(e):
        if isinstance(e, list):
            for i, v in enumerate(e):
                if v == [23, '风暴易伤层数']:
                    e[i] = copy.deepcopy(stack_expr)
                    cnt[0] += 1
                elif isinstance(v, list):
                    r(v)
    r(expr)
    return cnt[0]

for sid, list_obj, prev_var, stack_var, action_idx in (
    (1924000000021046, 489, '我方上回合使用技能名', '圣羽叠层_玩家', 0),
    (1924000000001284, 488, '敌方上回合使用技能名', '圣羽叠层_BOSS', 0),
):
    ev = find_event(sid)
    assert ev is not None
    storm_cond = [list_obj, 50, None, 0, False, False, False, new_sid(), False,
                  [[0, [0, 1]], [0, [0, 149]], [8, 4], [7, [0, 0]]]]
    ev[5].append(storm_cond)
    nm = repl_stack(ev[6][action_idx][5][2][1], prev_var, stack_var)
    assert nm == 1, (sid, nm)
    changed.append(('圣·羽 hook 目标风暴+阵营层数', sid))

# ---------------- 7) 暴风之翼：暴击时 2 倍伤害 ----------------
for sid, crit_var in (
    (1924000000021049, '玩家状态'),
    (1924000000001289, 'BOSS状态'),
):
    ev = find_event(sid)
    assert ev is not None
    cnt = [0]
    def repl_crit(e):
        if isinstance(e, list):
            if (len(e) == 3 and e[0] == 6 and e[2] == [0, 1]
                    and isinstance(e[1], list)
                    and any(k in json.dumps(e[1], ensure_ascii=False) for k in ('[20, 1540, 42', '[20, 1561, 42'))):
                e[2] = [18, [12, [23, crit_var], [2, '暴击']], [0, 2], [0, 1]]
                cnt[0] += 1
                return
            for v in e:
                if isinstance(v, list):
                    repl_crit(v)
    repl_crit(ev[6][1][5][2][1])
    assert cnt[0] == 1, (sid, cnt[0])
    changed.append(('暴风之翼暴击倍率', sid))

# ---------------- 8) 银光护盾：单段受击也抵抗50点 ----------------
def_hit = find_event(1790859096937394)
assert def_hit is not None
subs = def_hit[7]
assert subs[4][4] == 1790859096937348
for side, obj, label in (('玩家', 488, 'defender_player'), ('BOSS', 489, 'defender_boss')):
    conds = [
        cmp_cond(param(1), 0, [2, side]),
        cmp_cond(param(0), 1, param(1)),
        cmp_cond(param(3), 0, [0, 1]),
        cmp_cond([23, '持续防御最终伤害'], 4, [0, 0]),
        [obj, 75, None, 0, True, False, False, new_sid(), False, [[3, 1]]],
        [obj, 76, None, 0, False, False, False, new_sid(), False, [[8, 0], [7, [2, '银光护盾']]]],
        [obj, 50, None, 0, False, False, False, new_sid(), False,
         [[0, [4, [20, obj, 104, False, None], [0, 1]]],
          [0, [20, obj, 77, False, None]], [8, 4], [7, [0, 0]]]],
    ]
    reduced = [19, 112, [[5, [23, '持续防御原伤害'], [0, 50]], [0, 0]]]  # max(原-50,0)
    acts = [
        setvar('持续防御原伤害', reduced),
        setvar('持续防御最终伤害', [23, '持续防御原伤害']),
    ]
    new_ev = [0, None, False, None, new_sid(), conds, acts, []]
    subs.insert(5, new_ev)
    changed.append(('银光护盾单段减伤 ' + label, new_ev[4]))

# ---------------- 9) 蚀魂之风：移除重复处决事件（1252/1086 子路径已覆盖） ----------------
round_end = find_event(1790341283896442)
assert round_end is not None
before = len(round_end[7])
round_end[7] = [se for se in round_end[7]
                if not (isinstance(se, list) and len(se) > 4 and se[4] in (1924000000001260, 1924000000021091))]
assert len(round_end[7]) == before - 2, (before, len(round_end[7]))
changed.append(('蚀魂之风移除重复处决事件', (1924000000001260, 1924000000021091)))

# ---------------- 输出 ----------------
json.dump(root, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False)
print('changed groups:', len(changed))
for x in changed:
    print(' ', x)
print('wrote', OUT, os.path.getsize(OUT))
