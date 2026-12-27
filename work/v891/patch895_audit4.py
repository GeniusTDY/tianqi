# -*- coding: utf-8 -*-
# 第四轮技能代码深度审计修复
# 读取 data_894.json -> 输出 data_895.json
import json, copy, os

BASE = '/workspace/work/v891'
SRC = os.path.join(BASE, 'data_894.json')
OUT = os.path.join(BASE, 'data_895.json')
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

def find_func(name):
    res = []
    def w(x):
        if isinstance(x, list):
            if len(x) >= 6 and x[0] == 0 and isinstance(x[5], list):
                for c in x[5]:
                    if isinstance(c, list) and len(c) > 9 and c[1] == 32 and isinstance(c[9], list):
                        try:
                            if c[9][0][1][1] == name:
                                res.append(x)
                                return
                        except Exception:
                            pass
            for v in x:
                if isinstance(v, list):
                    w(v)
    w(p[6])
    return res[0] if res else None

def cmp_cond(left, op, right):
    return [-1, 41, None, 0, False, False, False, new_sid(), False,
            [[7, left], [8, op], [7, right]]]

def setvar(name, expr):
    return [-1, 31, None, new_sid(), False, [[3, 1], [11, name], [7, expr]]]

def call_action(name, args):
    return [30, 30, None, new_sid(), False,
            [[1, [2, name]], [13] + [[7, a] for a in args]]]

def mode01():
    return [18, [12, [23, '效果结算方式'], [0, 0]], [0, 0], [0, 1]]

changed = []

# ---------------- 1) 438 无限冰龙魂：改用 免疫异常 helper（保留 -2 永久免疫/更长免疫） ----------------
ev438_root = find_event(1924000000001045)
assert ev438_root is not None
replaced438 = 0
for se in (ev438_root[7] if isinstance(ev438_root[7], list) else []):
    if not (isinstance(se, list) and len(se) > 5 and se[4] in (1924000000006864, 1924000000006869)):
        continue
    side = '玩家' if se[4] == 1924000000006864 else 'BOSS'
    # 原实现：条件 效果使用者==side，子事件 For 循环写 486/487 1..11=3
    old_child = se[7][0] if isinstance(se[7], list) and se[7] else None
    assert old_child is not None and old_child[4] == (1924000000006863 if side == '玩家' else 1924000000006868)
    assert old_child[6][0][0] == (486 if side == '玩家' else 487), old_child[6]
    se[6] = [call_action('免疫异常', [[0, 3], mode01(), [2, side]])]
    se[7] = []
    replaced438 += 1
    changed.append(('无限冰龙魂改用免疫异常 helper', se[4], side))
assert replaced438 == 2, replaced438

# ---------------- 2) 468 烈火强拥：移除多余的 486/487 冻伤免疫重置 ----------------
removed468 = 0
for sid, obj, tgt in ((1924000000012024, 486, '玩家'), (1924000000012026, 487, 'BOSS')):
    ev = find_event(sid)
    assert ev is not None
    before = len(ev[6])
    assert before == 2, (sid, before)
    keep = []
    for a in ev[6]:
        if a[0] == obj and a[1] == 78:
            # 确认为 row2 写 -1 的 SetXY
            assert a[5][0][1] == [0, 1] and a[5][1][1] == [0, 2] and a[5][2][1] == [3, [0, 1]], a
            removed468 += 1
        else:
            keep.append(a)
    assert len(keep) == 1 and keep[0][0] == 30, (sid, keep)
    ev[6] = keep
    changed.append(('烈火强拥移除冻伤免疫重置', sid, tgt))
assert removed468 == 2, removed468

# ---------------- 3) 天火噬/暴风之翼 自定义伤害补全标准通用修正 ----------------
def fix_hook(sid, power_obj, resist_var):
    ev = find_event(sid)
    assert ev is not None
    # 找到本回合造成伤害的 SetVar（value 为 floor 表达式）
    target_act = None
    for a in ev[6]:
        if isinstance(a, list) and len(a) > 5 and a[1] == 31:
            try:
                nm = a[5][1][1]
                expr = a[5][2][1]
            except Exception:
                continue
            if nm in ('我方本回合造成伤害', '敌方本回合造成伤害') and isinstance(expr, list) and expr and expr[0] == 19 and expr[1] == 96:
                target_act = a
    assert target_act is not None, sid
    floor = target_act[5][2][1]
    inner = floor[2][0]
    cnt = [0, 0, 0]

    def rep(e):
        if isinstance(e, list):
            # 威力节点
            if len(e) >= 2 and e[0] == 20 and e[1] == power_obj and len(e) > 2 and e[2] == 42:
                cnt[0] += 1
                return [23, '新伤害威力']
            # 抗性变量
            if e == [23, resist_var]:
                cnt[1] += 1
                return [23, '新伤害抗性']
            for i, v in enumerate(e):
                if isinstance(v, list):
                    e[i] = rep(v)
            return e
        return e

    inner2 = rep(inner)
    assert cnt[0] == 1, (sid, cnt)
    assert cnt[1] == 1, (sid, cnt)
    floor[2][0] = [6, inner2, [23, '新伤害倍率']]
    changed.append(('自定义伤害补全标准修正', sid, tuple(cnt[:2])))

fix_hook(1924000000021041, 1540, '敌方伤害抗性')  # 天火噬 玩家
fix_hook(1924000000001281, 1561, '我方伤害抗性')  # 天火噬 BOSS
fix_hook(1924000000021049, 1540, '敌方伤害抗性')  # 暴风之翼 玩家
fix_hook(1924000000001289, 1561, '我方伤害抗性')  # 暴风之翼 BOSS

# ---------------- 4) 属性降低 helper：吸取时按“实际降低值”封顶自身提升 ----------------
low = find_func('属性降低')
assert low is not None
calls_low = []
def collect_calls(ev):
    if not isinstance(ev, list):
        return
    if len(ev) >= 5 and ev[0] == 0:
        for a in (ev[6] if isinstance(ev[6], list) else []):
            if (isinstance(a, list) and len(a) > 5 and a[0] == 30 and a[1] == 30
                    and isinstance(a[5], list) and len(a[5]) > 1 and isinstance(a[5][0], list)):
                try:
                    if a[5][0][1][1] == '属性提升':
                        calls_low.append((a, ev))
                except Exception:
                    pass
        for se in (ev[7] if len(ev) > 7 and isinstance(ev[7], list) else []):
            collect_calls(se)
collect_calls(low)
# 只处理吸取分支的 8 处（带 Param(10) 收益方、带 12 项 args）
steal_calls = [a for a, _ in calls_low
               if isinstance(a[5][1], list) and len(a[5][1]) == 12
               and json.dumps(a[5][1][1], ensure_ascii=False).find('[[0, 10]]') >= 0]
assert len(steal_calls) == 8, len(steal_calls)
fixed_stats = 0
for a in steal_calls:
    args = a[5][1]
    # args[0]=13, args[1]=side(Param10), args[2..9]=stat0..7, args[10]=mode(Param9), args[11]=1
    stat_idx = None
    for k in range(8):
        val = args[2 + k][1]
        # 找非 0 的属性表达式（嵌套 19,150）
        if isinstance(val, list) and len(val) == 3 and val[0] == 19 and val[1] == 150:
            stat_idx = k
            break
    assert stat_idx is not None, a
    old_expr = args[2 + stat_idx][1]
    args[2 + stat_idx][1] = [19, 150, [old_expr, [23, '吸取实降%d' % stat_idx]]]
    fixed_stats += 1
    changed.append(('属性降低吸取按实降封顶 stat%d' % stat_idx, a[3]))
assert fixed_stats == 8, fixed_stats

# ---------------- 5) 圣·羽：目标无风暴时重置对应阵营叠层 ----------------
ev448 = find_event(1924000000001136)
assert ev448 is not None
subs448 = ev448[7]
assert isinstance(subs448, list) and len(subs448) == 4, len(subs448)
for user, obj, stack_var in (('BOSS', 488, '圣羽叠层_BOSS'), ('玩家', 489, '圣羽叠层_玩家')):
    not_storm = [obj, 50, None, 0, False, True, False, new_sid(), False,
                 [[0, [0, 1]], [0, [0, 149]], [8, 4], [7, [0, 0]]]]
    conds = [
        cmp_cond([23, '效果使用者'], 0, [2, user]),
        not_storm,
    ]
    new_ev = [0, None, False, None, new_sid(), conds, [setvar(stack_var, [0, 0])], []]
    subs448.append(new_ev)
    changed.append(('圣·羽无风暴重置叠层', user, new_ev[4]))

# ---------------- 输出 ----------------
json.dump(root, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False)
print('changed groups:', len(changed))
for x in changed:
    print(' ', x)
print('wrote', OUT, os.path.getsize(OUT))
