# -*- coding: utf-8 -*-
import json, copy, os, sys
SRC = 'cur826/assets/www/data.json'
DST_DIR = 'cur827/assets/www'
DST = DST_DIR + '/data.json'

D = json.load(open(SRC, encoding='utf-8'))
P = D['project']

# ---------- sid allocator ----------
USED = set()
def collect_sids(x):
    if isinstance(x, list):
        for y in x: collect_sids(y)
    elif isinstance(x, dict):
        for y in x.values(): collect_sids(y)
    elif isinstance(x, int) and not isinstance(x, bool) and x >= 10**15:
        USED.add(x)
collect_sids(D)
NEXT_SID = [1802000000000000]
def new_sid():
    while NEXT_SID[0] in USED:
        NEXT_SID[0] += 1
    s = NEXT_SID[0]
    USED.add(s)
    NEXT_SID[0] += 1
    return s

def fresh(obj):
    """deep copy and remap every sid-like integer >=1e15 to a fresh unique sid"""
    mp = {}
    def rec(x):
        if isinstance(x, list):
            return [rec(y) for y in x]
        if isinstance(x, dict):
            return {k: rec(v) for k, v in x.items()}
        if isinstance(x, int) and not isinstance(x, bool) and x >= 10**15:
            if x not in mp:
                mp[x] = new_sid()
            return mp[x]
        return x
    return rec(obj)

# ---------- helpers ----------
def iter_events_in(evs, anc=None):
    if anc is None: anc=[]
    for x in evs if isinstance(evs, list) else []:
        if isinstance(x, list) and len(x) in (7,8) and isinstance(x[5], list) and isinstance(x[6], list):
            yield x, anc
            if len(x) > 7 and isinstance(x[7], list):
                yield from iter_events_in(x[7], anc+[x])
        elif isinstance(x, list):
            yield from iter_events_in(x, anc)

def all_events():
    for si in range(len(P[6])):
        yield from iter_events_in(P[6][si][1])

def find_sid_event(sid):
    for si in range(len(P[6])):
        for e, anc in iter_events_in(P[6][si][1]):
            if e[4] == sid:
                return si, e, anc
    return None

def find_one_sid(sid):
    r = find_sid_event(sid)
    assert r, 'sid not found %s' % sid
    return r[1]

def replace_exact(obj, old, new):
    """recursively replace exact scalar matches; returns count"""
    cnt = [0]
    def rec(x):
        if isinstance(x, list):
            for i, y in enumerate(x):
                if isinstance(y, (str, int, float)) and not isinstance(y, bool) and type(y) == type(old) and y == old:
                    x[i] = new; cnt[0] += 1
                else:
                    rec(y)
        elif isinstance(x, dict):
            for k in list(x.keys()):
                y = x[k]
                if isinstance(y, (str, int, float)) and not isinstance(y, bool) and type(y) == type(old) and y == old:
                    x[k] = new; cnt[0] += 1
                else:
                    rec(y)
    rec(obj)
    return cnt[0]

def replace_via_mapping(obj, mp):
    """replace exact scalars using dict mapping (keys/values primitive); returns counts"""
    cnt = {}
    def rec(x):
        if isinstance(x, list):
            for i, y in enumerate(x):
                if not isinstance(y, list) and not isinstance(y, dict):
                    for k, v in mp.items():
                        if type(y) == type(k) and y == k:
                            x[i] = v; cnt[k] = cnt.get(k,0)+1; break
                else:
                    rec(y)
        elif isinstance(x, dict):
            for k in list(x.keys()):
                y = x[k]
                if not isinstance(y, list) and not isinstance(y, dict):
                    for kk, vv in mp.items():
                        if type(y) == type(kk) and y == kk:
                            x[k] = vv; cnt[kk] = cnt.get(kk,0)+1; break
                else:
                    rec(y)
    rec(obj)
    return cnt


def replace_coord(obj, old, new):
    """replace [0, old] -> [0, new] only (array row/col index constants), avoiding SetXY action type 78"""
    cnt=[0]
    def rec(x):
        if isinstance(x, list):
            if len(x)==2 and x[0]==0 and isinstance(x[1], int) and not isinstance(x[1], bool) and x[1]==old:
                x[1]=new; cnt[0]+=1; return
            for y in x: rec(y)
    rec(obj)
    return cnt[0]

def walk_calls(obj, fn_name, out=None):
    if out is None: out=[]
    if isinstance(obj, list):
        if len(obj) > 5 and obj[0] == 30 and obj[1] == 30 and isinstance(obj[5], list):
            try:
                if obj[5][0][1][1] == fn_name:
                    out.append(obj)
            except Exception:
                pass
        for y in obj:
            walk_calls(y, fn_name, out)
    return out

def reparent_remove(root, target):
    """remove target event object from root tree; returns True if removed"""
    removed = [False]
    def rec(x):
        if isinstance(x, list):
            for i, y in enumerate(list(x)):
                if y is target:
                    del x[i]; removed[0] = True; return
                if isinstance(y, list):
                    rec(y)
    rec(root)
    return removed[0]

def dump_event(e, indent=0):
    print(' '*indent, e[4] if len(e)>4 else None, str(e[5])[:160], str(e[6])[:160])

# ---------- locate key structures ----------
L = P[5][0]
insts = L[7]
def get_arr_inst(tid):
    for o in insts:
        if isinstance(o, list) and len(o)>5 and o[1] == tid:
            return o
    raise Exception('array type %s not found' % tid)

# ---------- 1. add skill rows ----------
skill_rows = [
    # 名, 威力, 系别, PP, 介绍, 类型, 先发, 命中, 暴击, 目标
    ['无懈可击','-1','龙','10','后发，接下来4个回合提升我方全体队员抵抗普通攻击伤害的50%','属性','-2','0','0','M'],
    ['石轮回旋击','60','土','20','连续攻击对方单体5回合，每回合威力加倍，使用技能“元素庇护”后威力再加倍','攻击','0','0','0','O'],
    ['磁场逆转','-1','电','10','必定命中，削弱对方单体防御和特防的等级各2级','属性','0','100','0','O'],
    ['圣灵裂甲','200','圣灵','10','75%概率削弱对方单体防御等级1级','攻击','0','0','0','O'],
    ['狂乱','180','普通','20','给敌方随机1体连续2～3个回合持续打击，自身陷入混乱','攻击','0','0','0','O'],
    ['天启之力','-1','圣灵','5','提升暴击、闪避外全属性1级，下回合造成伤害的100%转化回复自己','属性','0','0','0','M'],
    ['神之道化','150','圣灵','10','先发，命中后吸取对方150点生命值并保护自己属性同时免疫异常状态2回合','攻击','1','0','0','O'],
    ['鸣天一击','300','圣灵','10','伤害的1/3用于回复自身体力值，若伤害低于300则削弱对方全属性1级','攻击','0','0','0','O'],
    ['无限之拳','600','圣灵','10','先发，必中，攻击对方单体下回合停止行动，使用后2回合内提升自己伤害抗性40%','攻击','1','100','0','O'],
]
arr = get_arr_inst(1543)
meta = arr[5]
rows = meta[4][0]
existing = set(r[0] for r in rows[1:])
for r in skill_rows:
    assert len(r)==10
    if r[0] in existing:
        print('WARN skill already exists in 1543:', r[0]); continue
    rows.append(r)
meta[1] = len(rows); meta[3] = meta[0]*meta[1]
print('1543 rows', len(rows), 'meta', meta[:4])

# ---------- 2. 488 / 489 / 483 rows ----------
def append_array_rows(tid, newrows):
    a = get_arr_inst(tid); m = a[5]; rs = m[4][0]
    cur = set(r[0] for r in rs[1:])
    for r in newrows:
        assert r[0] not in cur, (tid, r[0])
        rs.append(r)
    m[1] = len(rs); m[3] = m[0]*m[1]
    print(tid, 'rows', len(rs), 'meta', m[:4])
    return rs

append_array_rows(488, [
    ['无懈可击','0'],
    ['天启之力','0'],
    ['无限之拳','0'],
    ['狂乱','0'],
    ['石轮回旋击','0'],
])
append_array_rows(489, [
    ['天启之力','0'],
    ['无限之拳','0'],
    ['石轮回旋击','0'],
])
append_array_rows(483, [
    ['石轮回旋击_开始回合','0','0','0'],
    ['石轮回旋击_技能槽','0','0','0'],
    ['狂乱_技能槽','0','0','0'],
    ['狂乱_出战列表指针','0','0','0'],
    ['狂乱_混乱已施加','0','0','0'],
    ['狂乱_开始回合','0','0','0'],
])

# sanity indices
assert get_arr_inst(488)[5][4][0][144][0] == '无懈可击'
assert get_arr_inst(488)[5][4][0][145][0] == '天启之力'
assert get_arr_inst(488)[5][4][0][146][0] == '无限之拳'
assert get_arr_inst(488)[5][4][0][147][0] == '狂乱'
assert get_arr_inst(488)[5][4][0][148][0] == '石轮回旋击'
assert get_arr_inst(489)[5][4][0][120][0] == '天启之力'
assert get_arr_inst(489)[5][4][0][121][0] == '无限之拳'
assert get_arr_inst(489)[5][4][0][122][0] == '石轮回旋击'

# ---------- 3. 技能特效触发 switch helpers ----------
SWITCH_SID = 1790341283913452
sw = find_one_sid(SWITCH_SID)
assert sw[4] == SWITCH_SID

def get_case(name):
    for c in sw[7]:
        if len(c) in (7,8) and c[5] and c[5][0][0]==33 and c[5][0][1]==100:
            try: nm = c[5][0][-1][0][1][1]
            except Exception: continue
            if nm == name:
                return c
    raise Exception('case not found: '+name)

def clone_case(template_name, new_name):
    c = fresh(get_case(template_name))
    # replace case name
    nm_old = template_name
    if '★' in nm_old and template_name not in ('★焚心',):
        pass
    # first cond holds name
    c[5][0][-1][0][1][1] = new_name
    # replace any other occurrence of exact template name (e.g., combined names not typical)
    if nm_old != new_name:
        replace_exact(c, nm_old, new_name)
    return c

def add_case(c):
    sw[7].append(c)
    return c

# ---------- 磁场逆转 (clone 龙吟风暴, 属性, settle 0/3) ----------
c = clone_case('龙吟风暴', '磁场逆转')
# 属性降低 args: side, atk,def,spatk,spdef,spd,acc,crit,eva,settle
calls = walk_calls(c, '属性降低')
assert len(calls) == 1, len(calls)
args = calls[0][5][1]
# indices: 0=13,1=side,2=atk,3=def,4=spatk,5=spdef,6=spd,7=acc,8=crit,9=eva,10=settle
args[2] = [7,[0,0]]; args[3] = [7,[0,2]]; args[4] = [7,[0,0]]; args[5] = [7,[0,2]]
args[6] = [7,[0,0]]; args[7] = [7,[0,0]]; args[8] = [7,[0,0]]; args[9] = [7,[0,0]]
add_case(c)
print('added 磁场逆转', c[4])

# ---------- 圣灵裂甲 (clone 冷月, attack, settle 0/1, 75%) ----------
c = clone_case('冷月', '圣灵裂甲')
# random condition: [31,152,...,[[0,[0,50]]]] -> change 50 to 75
cnt = replace_exact(c, 50, 75)
assert cnt >= 1
# 属性降低 args: def=1 already, settle direct settle (0/1) fine
add_case(c)
print('added 圣灵裂甲', c[4])

# ---------- config branch helper (clone 剑芒之歌) ----------
def clone_config_branch(new_name, duration, prop_stats=None, settle_values=(0,3), keep_boss=True):
    c = clone_case('剑芒之歌', new_name)
    # fix settle condition values if needed
    if settle_values != (0,3):
        # locate [12,[23,"效果结算方式"],[0,3]] inside case top conditions and change 3 -> first non-0 val
        found = [0]
        def rec(x):
            if isinstance(x, list):
                if len(x)==3 and x[0]==12 and x[1]==[23,'效果结算方式'] and isinstance(x[2], list) and x[2][0]==0:
                    if x[2][1] == 3:
                        x[2][1] = settle_values[1]; found[0]+=1
                for y in x: rec(y)
        rec(c[5])
        assert found[0] == 1, ('settle fix', found)
    # user switch child is c[7][0]; its subs are branches: player(0), boss(1)
    sw_user = c[7][0]
    assert sw_user[4] != 0 and len(sw_user[7]) == 2
    branches = [b for b in sw_user[7] if len(b) in (7,8)]
    assert len(branches) == 2
    for bi, br in enumerate(branches):
        # find property action event(s) to remove or modify
        prop_events = []
        for sub in (br[7] if len(br)>7 else []):
            if len(sub) in (7,8) and walk_calls(sub, '属性提升'):
                prop_events.append(sub)
        if prop_stats is None:
            for pe in prop_events:
                assert reparent_remove(br, pe), 'remove prop failed'
        else:
            for pe in prop_events:
                calls = walk_calls(pe, '属性提升')
                assert len(calls) == 1
                a = calls[0][5][1]
                # a[0]=13, a[1]=side, a[2..9]=8 stats, a[10]=settle
                for k, v in enumerate(prop_stats):
                    a[2+k] = [7,[0,v]]
        # set duration in ForEach SetXY action(s)
        set_cnt = [0]
        def rec_set(x):
            if isinstance(x, list):
                if len(x)>5 and x[0] in (488,489) and x[1]==78:
                    x[5][2] = [7,[0,duration]]
                    set_cnt[0]+=1
                for y in x: rec_set(y)
        rec_set(br)
        assert set_cnt[0] == 1, ('set duration', new_name, set_cnt[0])
    if not keep_boss:
        boss_branch = branches[1]
        assert reparent_remove(sw_user, boss_branch), 'remove boss failed'
    return c

# 无懈可击: player only, duration 4, no stat boost
c = clone_config_branch('无懈可击', 4, prop_stats=None, keep_boss=False)
add_case(c)
print('added 无懈可击', c[4])

# 天启之力: both sides, duration 2, stats 1,1,1,1,1,1,0,0
c = clone_config_branch('天启之力', 2, prop_stats=[1,1,1,1,1,1,0,0], keep_boss=True)
add_case(c)
print('added 天启之力 config', c[4])

# 无限之拳: both sides, duration 2, no stat boost, settle 0/1 (attack skill)
c = clone_config_branch('无限之拳', 2, prop_stats=None, settle_values=(0,1), keep_boss=True)
add_case(c)
print('added 无限之拳 config', c[4])

# ---------- 无限之拳 stop action (clone ★焚心, settle 0/1) ----------
c = clone_case('★焚心', '无限之拳')
# remove random condition [31,152,...,[[0,[0,20]]]] in c[5]
old_conds = c[5]
new_conds = [cond for cond in old_conds if not (isinstance(cond,list) and cond and cond[0]==31 and cond[1]==152)]
assert len(new_conds) == len(old_conds)-1
c[5] = new_conds
add_case(c)
print('added 无限之拳 stop', c[4])

# ---------- 神之道化 (clone 噬灵圣木, attack settle 0/1, both sides) ----------
c = fresh(get_case('噬灵圣木'))
# rename
c[5][0][-1][0][1][1] = '神之道化'
# conditions: original [name, user==BOSS, settle(0,3)]
# remove user==BOSS condition (index1)
cond_user = c[5][1]
assert cond_user[0]==-1 and cond_user[1]==41
c[5].remove(cond_user)
# settle condition: change (0,3) to (0,1)
settle_cond = c[5][1]
def fix_settle_cond(cond, new_vals):
    # locate [12,[23,"效果结算方式"], [0,x]] and rewrite OR expression
    # rebuild top expression generically
    expr = [12,[23,'效果结算方式'],[0,new_vals[0]]]
    for v in new_vals[1:]:
        expr = [11, expr, [12,[23,'效果结算方式'],[0,v]]]
    cond[-1][0][1] = expr
fix_settle_cond(settle_cond, (0,1))
# local var declaration + action event: set 本次吸取体力 = 150, fixed damage 150, add protection/immunity
# find event containing SetVar 本次吸取体力
setvar_events = []
for e,_ in iter_events_in(c[7]):
    for a in e[6]:
        s = json.dumps(a, ensure_ascii=False)
        if '"本次吸取体力"' in s and a[0]==-1 and a[1]==31:
            setvar_events.append((e,a))
assert len(setvar_events)>=1
for e,a in setvar_events:
    a[5][2] = [7,[0,150]]  # SetVar value
# find main action event (with 技能固定附伤 call)
fixed_calls = walk_calls(c, '技能固定附伤')
assert len(fixed_calls)==1
fc = fixed_calls[0]
fargs = fc[5][1]
# args: 13, side, damage, settle
fargs[2] = [7,[0,150]]
# make sure side is target (效果作用目标 already)
# find event containing fc, add 保护属性 and 免疫异常 calls after it
event_with_fc = None
for e,_ in iter_events_in(c[7]):
    if any(a is fc for a in e[6]):
        event_with_fc = e; break
assert event_with_fc is not None
def make_call(fn, args_expr):
    return [30,30,None,new_sid(),False,[[1,[2,fn]],[13]+args_expr]]
mapped_settle = [18,[12,[23,'效果结算方式'],[0,3]],[0,1],[23,'效果结算方式']]
event_with_fc[6].append(make_call('保护属性', [[7,[23,'效果使用者']], [7,[0,2]], [7,mapped_settle]]))
event_with_fc[6].append(make_call('免疫异常', [[7,[0,2]], [7,[23,'效果结算方式']], [7,[23,'效果使用者']]]))
# fix heal subevent call: side "BOSS" -> 效果使用者; mapped settle stays
heal_calls = walk_calls(c, '回复血量')
print('神之道化 heal calls', len(heal_calls))
for hc in heal_calls:
    hargs = hc[5][1]
    hargs[1] = [7,[23,'效果使用者']]
# ensure heal subevent uses mapped settle (already), 4th arg 1 remains
add_case(c)
print('added 神之道化', c[4])

# ---------- 鸣天一击 (settle 0/1, both sides: heal dmg/3, if dmg<300 lower all stats 1) ----------
# construct fresh event modeled on 冷月 conditions / 噬灵雷电 heal / 龙魂连击 debuff
sid = new_sid()
name_cond = [33,100,None,0,False,False,False,new_sid(),False,[[1,[2,'鸣天一击']]]]
settle_cond = [-1,41,None,0,False,False,False,new_sid(),False,[
    [7,[11,[12,[23,'效果结算方式'],[0,0]],[12,[23,'效果结算方式'],[0,1]]]],[8,0],[7,[0,1]]]]
user_cond = [-1,41,None,0,False,False,False,new_sid(),False,[
    [7,[11,[12,[23,'效果使用者'],[2,'玩家']],[12,[23,'效果使用者'],[2,'BOSS']]]],[8,0],[7,[0,1]]]]
dmg_expr = [18,[12,[23,'效果使用者'],[2,'玩家']],[23,'我方本回合造成伤害'],[23,'敌方本回合造成伤害']]
heal_action = make_call('回复血量', [
    [7,[23,'效果使用者']],
    [7,[19,96,[[7,dmg_expr,[0,3]]]]],
    [7,[23,'效果结算方式']]
])
# subevent: if dmg < 300 -> 属性降低(opposite side, all 1, settle)
opp_side = [18,[12,[23,'效果使用者'],[2,'玩家']],[2,'BOSS'],[2,'玩家']]
lower_call = make_call('属性降低', [
    [7,opp_side],
    [7,[0,1]],[7,[0,1]],[7,[0,1]],[7,[0,1]],[7,[0,1]],[7,[0,1]],[7,[0,1]],[7,[0,1]],
    [7,[23,'效果结算方式']]
])
sub_event = [0,None,False,None,new_sid(),
    [[-1,41,None,0,False,False,False,new_sid(),False,[
        [7,dmg_expr],[8,2],[7,[0,300]]]]],
    [lower_call], []]
case_mt = [0,None,False,None,sid,[name_cond,settle_cond,user_cond],[heal_action],[sub_event]]
add_case(case_mt)
print('added 鸣天一击', sid)

# ---------- 狂乱 self confusion (settle 0/1, once per sequence guard 483 row88) ----------
c = fresh(get_case('乱舞八重击'))
c[5][0][-1][0][1][1] = '狂乱'
# settle condition rebuild to (0,1)
fix_settle_cond(c[5][1], (0,1))
# add guard condition 483.At(1,88)==0
guard_cond = [-1,41,None,0,False,False,False,new_sid(),False,[
    [7,[20,483,42,False,None,[[0,1],[0,88]]]],[8,0],[7,[0,0]]]]
c[5].append(guard_cond)
# add action set 483 row88=1 after existing 添加异常状态 call
c[6].append([483,78,None,new_sid(),False,[
    [0,[0,1]],[0,[0,88]],[7,[0,1]]]])
add_case(c)
print('added 狂乱 confusion', c[4])

# ---------- 天启之力 healing groups (clone 剑芒之歌 / 剑芒之歌_1) ----------
parent = find_one_sid(1763278533188000)  # 常驻技能效果
for src_sid in [1780819428171000, 1780819605693000]:
    src = find_one_sid(src_sid)
    g = fresh(src)
    # rename all occurrences of 剑芒之歌 -> 天启之力
    cnt = replace_exact(g, '剑芒之歌', '天启之力')
    assert cnt >= 1, (src_sid, cnt)
    if src_sid == 1780819605693000:
        replace_exact(g, '剑芒之歌_1', '天启之力_1')
    # replace factor 0.6 -> 1.0
    cnt2 = replace_exact(g, 0.6, 1.0)
    assert cnt2 >= 1, ('factor', src_sid, cnt2)
    parent[7].append(g)
    print('added 天启之力 healing group from', src_sid, 'sid', g[4], 'renamed', cnt, 'factor', cnt2)

# ---------- 统一基础伤害计算 resistance additions ----------
base = find_one_sid(1788181833377777)
kids = base[7]
# locate child 1792241510527670 (0.5 resistance)
idx = None
for i,x in enumerate(kids):
    if len(x) in (7,8) and x[4] == 1792241510527670:
        idx = i; break
assert idx is not None

# 无限之拳: clone 0.5 child, row 135->146, 111->121, 0.5->0.4
g = fresh(kids[idx])
mp = {135:146, 111:121, 0.5:0.4}
cnts = replace_via_mapping(g, mp)
print('无限之拳 resilience replace', cnts)
assert cnts.get(135)==1 and cnts.get(111)==1 and cnts.get(0.5)==1, cnts

# 无懈可击: build new child
cond1 = [-1,41,None,0,False,False,False,new_sid(),False,[
    [7,[20,488,42,False,None,[[0,1],[0,144]]]],[8,4],[7,[0,0]]]]
cond2 = [-1,41,None,0,False,False,False,new_sid(),False,[
    [7,[23,'新伤害使用者']],[8,0],[7,[2,'BOSS']]]]
cond3 = [-1,41,None,0,False,False,False,new_sid(),False,[
    [7,[23,'新伤害目标']],[8,0],[7,[2,'玩家']]]]
cond4 = [-1,41,None,0,False,False,False,new_sid(),False,[
    [7,[23,'BOSS技能类型']],[8,0],[7,[2,'攻击']]]]
act = [-1,31,None,new_sid(),False,[
    [3,1],[11,'新伤害抗性'],[7,[19,112,[[23,'新伤害抗性'],[1,0.5]]]]]]
wx = [0,None,False,None,new_sid(),[cond1,cond2,cond3,cond4],[act],[]]
# insert after idx: 无懈可击 then 无限之拳
kids.insert(idx+1, wx)
kids.insert(idx+2, g)
print('inserted resistance children at', idx+1, wx[4], g[4])


# ================= multi-turn skills =================
def container_of(target):
    for si in range(len(P[6])):
        def rec(obj):
            if isinstance(obj, list):
                for y in obj:
                    if y is target:
                        return obj
                    if isinstance(y, list):
                        r = rec(y)
                        if r is not None:
                            return r
            return None
        r = rec(P[6][si][1])
        if r is not None:
            return r
    raise Exception('container not found')

def append_sibling(target, clone):
    cont = container_of(target)
    idx = None
    for i, y in enumerate(cont):
        if y is target:
            idx = i; break
    assert idx is not None
    cont.insert(idx+1, clone)
    return clone

# ---------- 石轮回旋击 (clone 召唤雪崩 full mechanics) ----------
# setup
snow_setup = find_one_sid(1792241510529964)
c = fresh(snow_setup)
replace_exact(c, '召唤雪崩', '石轮回旋击')
cnts = {k: replace_coord(c, k, v) for k,v in {141:148,118:122,78:84,79:85}.items()}
print('石轮 setup replace', cnts)
append_sibling(snow_setup, c)
print('added 石轮 setup', c[4])

# player auto-cast
snow_p = find_one_sid(1792241510529975)
c = fresh(snow_p)
replace_exact(c, '召唤雪崩', '石轮回旋击')
cnts = {k: replace_coord(c, k, v) for k,v in {141:148,118:122,79:85}.items()}
print('石轮 player auto replace', cnts)
assert all(cnts[k]>0 for k in (141,118,79)), cnts
append_sibling(snow_p, c)
print('added 石轮 auto player', c[4])

# boss auto-cast
snow_b = find_one_sid(1792241510529980)
c = fresh(snow_b)
replace_exact(c, '召唤雪崩', '石轮回旋击')
cnts = {k: replace_coord(c, k, v) for k,v in {141:148,118:122,79:85}.items()}
print('石轮 boss auto replace', cnts)
append_sibling(snow_b, c)
print('added 石轮 auto boss', c[4])

# damage power formula
snow_pow = find_one_sid(1792241510529951)
c = fresh(snow_pow)
replace_exact(c, '召唤雪崩', '石轮回旋击')
cnts = {k: replace_coord(c, k, v) for k,v in {78:84}.items()}
print('石轮 power replace', cnts)
append_sibling(snow_pow, c)
print('added 石轮 power', c[4])

# ---------- 狂乱 setup (player-only, placed in 战斗流程_准备行动记录) ----------
tian_setup = find_one_sid(1790683333932139)
c = fresh(tian_setup)
# rebuild conditions: arg0=="玩家" AND 我方使用技能名=="狂乱" AND 488.At(1,147) <= 0
arg0_expr = [20,30,52,False,None,[[0,0]]]
c[5] = [
    [-1,41,None,0,False,False,False,new_sid(),False,[
        [7,[12,arg0_expr,[2,'玩家']]],[8,0],[7,[0,1]]]],
    [-1,41,None,0,False,False,False,new_sid(),False,[
        [7,[12,[23,'我方使用技能名'],[2,'狂乱']]],[8,0],[7,[0,1]]]],
    [-1,41,None,0,False,False,False,new_sid(),False,[
        [7,[20,488,42,False,None,[[0,1],[0,147]]]],[8,3],[7,[0,0]]]],
]
# actions: rebuild cleanly
random_expr = [19,96,[[19,66,[[0,2],[0,4]]]]]
acts = [
    [488,78,None,new_sid(),False,[[0,[0,1]],[0,[0,147]],[7,random_expr]]],
    [483,78,None,new_sid(),False,[[0,[0,1]],[0,[0,86]],[7,[23,'我方本回合技能序号']]]],
    [483,78,None,new_sid(),False,[[0,[0,1]],[0,[0,87]],[7,[20,482,42,False,None,[[0,3],[23,'玩家出战列表指针']]]]]],
    [483,78,None,new_sid(),False,[[0,[0,1]],[0,[0,88]],[7,[0,0]]]],
    [483,78,None,new_sid(),False,[[0,[0,1]],[0,[0,89]],[7,[23,'游戏回合数']]]],
]
c[6] = acts
append_sibling(find_one_sid(1792241510529964), c)  # same container 战斗流程_准备行动记录
print('added 狂乱 setup', c[4])

# ---------- 狂乱 auto-cast (clone player snow auto-cast) ----------
c = fresh(snow_p)
replace_exact(c, '召唤雪崩', '狂乱')
cnts = {k: replace_coord(c, k, v) for k,v in {141:147,79:86}.items()}
print('狂乱 auto replace', cnts)
assert all(cnts[k]>0 for k in (141,79)), cnts
# condition 1 now references 1540.At(483 row86, 玩家出战列表指针) == '狂乱'
# add pointer guard: 483.At(1,87) == 482.At(3, 玩家出战列表指针)
guard = [-1,41,None,0,False,False,False,new_sid(),False,[
    [7,[20,483,42,False,None,[[0,1],[0,87]]]],
    [8,0],
    [7,[20,482,42,False,None,[[0,3],[23,'玩家出战列表指针']]]]]]
c[5].append(guard)
append_sibling(snow_p, c)
print('added 狂乱 auto', c[4])

# ---------- extend PP exemption OR terms (3 events) ----------
def is_snow_term(x):
    if not isinstance(x,list) or len(x)!=3 or x[0]!=6: return False
    # [6, [6, [12, 我方使用技能名, '召唤雪崩'], [16, durExpr, 0]], [14, 483.At(row78), 游戏回合数]]
    try:
        mid = x[1]
        if not (isinstance(mid,list) and len(mid)==3 and mid[0]==6): return False
        eq = mid[1]
        if not (isinstance(eq,list) and len(eq)==3 and eq[0]==12 and eq[1]==[23,'我方使用技能名'] and eq[2]==[2,'召唤雪崩']): return False
        end = x[2]
        if not (isinstance(end,list) and len(end)==3 and end[0]==14): return False
        return True
    except Exception:
        return False

def transform_terms(x, snow_ref):
    if isinstance(x, list):
        if is_snow_term(x):
            snow_ref[0] = copy.deepcopy(x)
            stone = copy.deepcopy(x)
            replace_exact(stone, '召唤雪崩', '石轮回旋击')
            for k,v in {141:148,118:122,78:84}.items(): replace_coord(stone,k,v)
            rage = copy.deepcopy(x)
            replace_exact(rage, '召唤雪崩', '狂乱')
            for k,v in {141:147,78:89}.items(): replace_coord(rage,k,v)
            return [11, x, [11, stone, rage]]
        return [transform_terms(y, snow_ref) for y in x]
    return x

for sid in [1790341283901910, 1790341283901918, 1790341283908790]:
    e = find_one_sid(sid)
    snow_ref = [None]
    new_conds = [transform_terms(c, snow_ref) for c in e[5]]
    assert snow_ref[0] is not None, ('no snow term in', sid)
    before = json.dumps(e[5], ensure_ascii=False)
    e[5] = new_conds
    after = json.dumps(e[5], ensure_ascii=False)
    assert '石轮回旋击' in after and '狂乱' in after
    assert after.count('石轮回旋击') == before.count('召唤雪崩') and after.count('狂乱') == before.count('召唤雪崩')
    print('extended PP OR in', sid, 'snowTerms', before.count('召唤雪崩'))

# ---------- save ----------
os.makedirs(DST_DIR, exist_ok=True)
out = json.dumps(D, ensure_ascii=False, separators=(',', ':'))
with open(DST, 'w', encoding='utf-8') as f:
    f.write(out)
print('saved', DST, 'bytes', len(out.encode('utf-8')))
