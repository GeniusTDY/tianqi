# -*- coding: utf-8 -*-
# 第五轮技能代码深度审计修复
# 读取 data_895.json -> 输出 data_896.json
import json, copy, os

BASE = '/workspace/work/v891'
SRC = os.path.join(BASE, 'data_895.json')
OUT = os.path.join(BASE, 'data_896.json')
root = json.load(open(SRC, encoding='utf-8'))
p = root['project']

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
        s = 1924000099200000 + counter[0]
        if s not in used_ints:
            used_ints.add(s)
            return s

def find_event(sid):
    res = []
    def w(x):
        if isinstance(x, list):
            try:
                if len(x) >= 5 and x[4] == sid and x[0] == 0:
                    res.append(x)
                    return True
            except Exception:
                pass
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
            try:
                if len(x) >= 6 and x[0] == 0 and isinstance(x[5], list):
                    for c in x[5]:
                        if isinstance(c, list) and len(c) > 9 and c[1] == 32 and isinstance(c[9], list):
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

def call_action(name, args):
    return [30, 30, None, new_sid(), False,
            [[1, [2, name]], [13] + [[7, a] for a in args]]]

def mode01():
    return [18, [12, [23, '效果结算方式'], [0, 0]], [0, 0], [0, 1]]

changed = []

# ---------------- 1) 烈火强拥：按行名删自身“冻伤”，修复把字符串当数组行号删除的错误 ----------------
for sid, obj, helper_name, side in (
        (1924000000012024, 458, '异常数值_删除_我方局内异常状态', '玩家'),
        (1924000000012026, 459, '异常数值_删除_敌方局内异常状态', 'BOSS')):
    ev = find_event(sid)
    assert ev is not None, sid
    # 原动作：错误地把字符串 '冻伤' 作为 Param0 传给删除 helper
    assert len(ev[6]) == 1 and ev[6][0][0] == 30
    assert ev[6][0][5][0][1][1] == helper_name
    assert ev[6][0][5][1][1][1] == [2, '冻伤']
    # 改为 ArrForEach + CompareCurrent(name=='冻伤') + 按 CurY 行号删除 + 排列图标(1)
    loop_conds = [
        [obj, 75, None, 0, True, False, False, new_sid(), False, [[3, 1]]],
        [obj, 76, None, 0, False, False, False, new_sid(), False, [[8, 0], [7, [2, '冻伤']]]],
    ]
    loop_acts = [
        call_action(helper_name, [[20, obj, 77, False, None], mode01()]),
        call_action('排列图标', [[0, 1]]),
    ]
    loop_ev = [0, None, False, None, new_sid(), loop_conds, loop_acts, []]
    ev[6] = []
    ev[7] = [loop_ev]
    changed.append(('烈火强拥按行删除自身冻伤', sid, side, loop_ev[4]))

# ---------------- 2) 天火噬 / 暴风之翼：复用标准伤害计算，修正暴击/被动/增伤/防御等级比例等漏算 ----------------
fn = find_func('暴击闪避判断')
assert fn is not None
calls = {}
def walk_calls(x):
    if isinstance(x, list):
        try:
            if len(x) > 5 and isinstance(x[0], int) and x[0] == 30 and isinstance(x[3], int) and isinstance(x[5], list):
                if x[5][0][1][1] == '统一基础伤害计算':
                    calls[x[3]] = x[5][1]
        except Exception:
            pass
        for v in x:
            if isinstance(v, list):
                walk_calls(v)
walk_calls(fn)
# 4 个标准调用模板：玩家物理/特攻、BOSS 物理/特攻
TPL = {
    'player_phys': 1788181833377751,
    'player_spec': 1788181833377749,
    'boss_phys': 1788181833377744,
    'boss_spec': 1788181833377743,
}
for k, aid in TPL.items():
    assert aid in calls, (k, aid, sorted(calls.keys()))

def param(tkey, i):
    # calls[aid] = [13, [7,p0], ...]，i 为 0 基参数号
    return copy.deepcopy(calls[TPL[tkey]][i + 1][1])

def build_new_call(tkey, p3, p7):
    args = [param(tkey, i) for i in range(10)]
    args[3] = p3
    args[7] = p7
    return call_action('统一基础伤害计算', args)

# 玩家被动 1.08（灵锋之噬）从标准 P3 = [6, [0,1], PASSIVE] 中提取
p3_pp = param('player_phys', 3)
assert p3_pp[0] == 6 and p3_pp[1] == [0, 1] and len(p3_pp) == 3
passive_expr = copy.deepcopy(p3_pp[2])
crit_player = [18, [12, [23, '玩家状态'], [2, '暴击']], [0, 2], [0, 1]]
p3_player = [6, crit_player, passive_expr]
crit_boss = [18, [12, [23, 'BOSS状态'], [2, '暴击']], [0, 2], [0, 1]]

def replace_hook(sid, tkey, new_call):
    ev = find_event(sid)
    assert ev is not None, sid
    old_actions = ev[6]
    assert isinstance(old_actions, list) and len(old_actions) >= 1
    ev[6] = [new_call]
    changed.append(('重写自定义伤害钩子复用标准计算', sid, tkey, 'old_actions=%d' % len(old_actions)))

# 天火噬：无视对方防御 -> Param7 = 1（除以 255）
replace_hook(1924000000021041, 'player_phys', build_new_call('player_phys', p3_player, [0, 1]))
replace_hook(1924000000001281, 'boss_phys', build_new_call('boss_phys', crit_boss, [0, 1]))
# 暴风之翼：无视风暴目标 60% 特防 -> Param7 = 0.4 * 标准特防项
p7_ps = param('player_spec', 7)
p7_bs = param('boss_spec', 7)
replace_hook(1924000000021049, 'player_spec', build_new_call('player_spec', p3_player, [6, [1, 0.4], p7_ps]))
replace_hook(1924000000001289, 'boss_spec', build_new_call('boss_spec', crit_boss, [6, [1, 0.4], p7_bs]))

# ---------------- 输出 ----------------
json.dump(root, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False)
print('changed groups:', len(changed))
for x in changed:
    print(' ', x)
print('wrote', OUT, os.path.getsize(OUT))
