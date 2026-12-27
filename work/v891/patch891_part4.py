# -*- coding: utf-8 -*-
import json, copy, os
OUT='/workspace/work/v891/data_891.json'
root=json.load(open(OUT,encoding='utf-8'))
p=root['project']
OPMAP={'=':0,'!=':1,'<':2,'<=':3,'>':4,'>=':5}

def max_int(x,m=0):
    if isinstance(x,bool): return m
    if isinstance(x,int): return max(m,x)
    if isinstance(x,list):
        for y in x: m=max_int(y,m)
    return m
_nid=max_int(p)+5000
def fresh():
    global _nid
    _nid+=1
    return _nid

def mk_cond(pars,obj=-1,ref=41,ref2=0,b4=False): return [obj,ref,None,ref2,b4,False,False,fresh(),False,pars]
def syscmp(left,op,right):
    if isinstance(op,str): op=OPMAP[op]
    return mk_cond([[7,left],[8,op],[7,right]])
def chance(pct): return [31,152,None,0,False,False,False,fresh(),False,[[0,[0,pct]]]]
def mk_event(conds,acts,subs=None): return [0,None,False,None,fresh(),conds,acts,subs or []]
def call(name,*args): return [30,30,None,fresh(),False,[[1,[2,name]],[13,*[[7,a] for a in args]]]]
def setxy(obj,x,y,val): return [obj,78,None,fresh(),False,[[0,x],[0,y],[7,val]]]
def var(n): return [23,n]
def N(v): return [0,v]
def S(v): return [2,v]
def EQ(a,b): return [12,a,b]
def COND(c,a,b): return [18,c,a,b]
SELF = COND(EQ(var('效果使用者'),S('玩家')),S('玩家'),S('BOSS'))
TGT  = COND(EQ(var('效果使用者'),S('玩家')),S('BOSS'),S('玩家'))
SETTLE = COND(EQ(var('效果结算方式'),N(0)),N(0),N(1))
RND24 = [19,96,[[19,66,[[0,2],[0,4]]]]]

sw=p[6][73][1][0][7][0][7][6]
def casename(ev):
    for c in ev[5]:
        if isinstance(c,list) and c[0]==33 and c[1]==100: return c[9][0][1][1]
    return None
existing={casename(e) for e in sw[7]}

# 技能类型表（来自 1543）
rows1543=None
for it in p[5][0][7]:
    if it[1]==1543: rows1543=it[5][4][0]
skilltype={r[0]:r[5] for r in rows1543}

def make_case(name, attr, subevents):
    cl=[33,100,None,0,False,False,False,fresh(),False,[[1,[2,name]]]]
    settle_end = 3 if attr else 1
    gate=[-1,41,None,0,False,False,False,fresh(),False,[[7,[11,[12,var('效果结算方式'),N(0)],[12,var('效果结算方式'),N(settle_end)]]],[8,0],[7,N(1)]]]
    return [0,None,False,None,fresh(),[cl,gate],[],subevents]

def buff(vals, side=None): return call('属性提升', side or SELF, *[N(v) for v in vals], SETTLE)
def debuff(vals, side=None): return call('属性降低', side or TGT, *[N(v) for v in vals], SETTLE)
def addstatus(name, turns, side=None): return call('添加异常状态', S(name), turns, side or TGT, SETTLE)

new_cases=[]
def add(name, subevents):
    assert name not in existing,(name,'exists')
    attr = skilltype.get(name)=='属性'
    new_cases.append(make_case(name, attr, subevents))

# 寒光缠绕: 攻全体，削弱速度1级
add('寒光缠绕',[ mk_event([],[debuff([0,0,0,0,1,0,0,0])]) ])

# 冰之梦镜: 先发，令对方单体冰冻，10%概率提升自己全属性1级
add('冰之梦镜',[
    mk_event([],[addstatus('冻伤',RND24)]),
    mk_event([chance(10)],[buff([1,1,1,1,1,1,1,1])]),
])

# 虚幻冰雪: 令对方全体冰冻，削弱命中和闪避各1级
add('虚幻冰雪',[
    mk_event([],[addstatus('冻伤',RND24), debuff([0,0,0,0,0,1,0,1])]),
])

# 傲风: 20%害怕 20%混乱
add('傲风',[
    mk_event([chance(20)],[addstatus('害怕',N(1))]),
    mk_event([chance(20)],[addstatus('混乱',RND24)]),
])

# 狂龙吟: 特攻速度+2, 防御-2
add('狂龙吟',[
    mk_event([],[buff([0,0,2,0,2,0,0,0]), debuff([0,2,0,0,0,0,0,0], SELF)]),
])

# 灵冰诀: 先发，20%冻伤
add('灵冰诀',[ mk_event([chance(20)],[addstatus('冻伤',RND24)]) ])

# 龙闪: 闪避+2
add('龙闪',[ mk_event([],[buff([0,0,0,0,0,0,0,2])]) ])

# 木马下载器: 令目标最后使用技能PP-4
last_idx = COND(EQ(TGT,S('BOSS')), var('BOSS本回合技能序号'), var('我方上回合技能序号'))
add('木马下载器',[ mk_event([],[call('扣除单项PP值', TGT, N(4), last_idx, SETTLE)]) ])

# 龙吟: 攻击特攻速度+1
add('龙吟',[ mk_event([],[buff([1,0,1,0,1,0,0,0])]) ])

# 无序代码: 混乱
add('无序代码',[ mk_event([],[addstatus('混乱',RND24)]) ])

# 截取字符串: 攻单体，防御特防+1
add('截取字符串',[ mk_event([],[buff([0,1,0,1,0,0,0,0])]) ])

# 删除数据: 10%概率附加150伤害 (目标=对方；玩家→BOSS坐标300,370,side1)
xs = COND(EQ(var('效果使用者'),S('玩家')),N(300),N(750))
ys = COND(EQ(var('效果使用者'),S('玩家')),N(370),N(445))
sd = COND(EQ(var('效果使用者'),S('玩家')),N(1),N(0))
add('删除数据',[ mk_event([chance(10)],[call('特殊单次伤害', N(150), xs, ys, sd, SETTLE)]) ])

# 闪灵充能: 闪避速度+1，下回合数码系技能威力翻倍（标记=2，回合末-1→下回合1，用后清零或自然到期）
setflag=setxy(488,N(1),N(151),N(2))
setflag_boss=setxy(489,N(1),N(151),N(2))
add('闪灵充能',[
    mk_event([],[buff([0,0,0,0,1,0,0,1])]),
    mk_event([syscmp(var('效果使用者'),'=',S('玩家'))],[setflag]),
    mk_event([syscmp(var('效果使用者'),'=',S('BOSS'))],[setflag_boss]),
])

# 圣光照耀: 防御特防速度+1
add('圣光照耀',[ mk_event([],[buff([0,1,0,1,1,0,0,0])]) ])

# 光之铁拳: 降特攻1，10%清空对方增益
add('光之铁拳',[
    mk_event([],[debuff([0,0,1,0,0,0,0,0])]),
    mk_event([chance(10)],[call('清空增益', TGT, SETTLE)]),
])

# 烈火强拥: 10%烧伤，解除自身冻伤
del_self_p = call('异常数值_删除_我方局内异常状态', S('冻伤'))
del_self_b = call('异常数值_删除_敌方局内异常状态', S('冻伤'))
add('烈火强拥',[
    mk_event([chance(10)],[addstatus('烧伤',N(3))]),
    mk_event([syscmp(var('效果使用者'),'=',S('玩家'))],[del_self_p]),
    mk_event([syscmp(var('效果使用者'),'=',S('BOSS'))],[del_self_b]),
])

for c in new_cases: sw[7].append(c)
print('new cases added',len(new_cases),[c[5][0][9][0][1][1] for c in new_cases])

# ---------- 霜冻护佑: 补 BOSS 分支 ----------
def find_case(name):
    for ev in sw[7]:
        if casename(ev)==name: return ev
    return None
def fresh_sids(o, mapping=None):
    if mapping is None: mapping={}
    if isinstance(o,list):
        return [fresh_sids(x,mapping) for x in o]
    if isinstance(o,bool): return o
    if isinstance(o,int) and o>1_000_000_000_000:
        if o not in mapping: mapping[o]=fresh()
        return mapping[o]
    return o
def map_obj_488(o):
    # replace object id / At object 488 -> 489
    if isinstance(o,list):
        if len(o)>=3 and o[0]==20 and o[1]==488: return [20,489]+map_obj_488(o[2:])
        if len(o)>=2 and o[0]==488 and isinstance(o[1],int): return [489]+map_obj_488(o[1:])
        return [map_obj_488(x) for x in o]
    return o
frost=find_case('霜冻护佑')
assert frost is not None
switch_node=frost[7][0]
assert json.dumps(switch_node[5],ensure_ascii=False).find('效果使用者')>=0
player_branch=switch_node[7][0]
assert '效果使用者' in json.dumps(player_branch[5],ensure_ascii=False)
boss_branch=copy.deepcopy(player_branch)
boss_branch=fresh_sids(boss_branch)
boss_branch=map_obj_488(boss_branch)
def fix_guard(o):
    # Compare(41): var(效果使用者) = "玩家" -> "BOSS"
    if isinstance(o,list):
        if len(o)>9 and o[0]==-1 and o[1]==41:
            pars=o[9]
            try:
                left=pars[0][1]
                if isinstance(left,list) and left==[23,'效果使用者']:
                    o[9][2]=[7,[2,'BOSS']]
            except Exception: pass
        for i,x in enumerate(o):
            if isinstance(x,list): o[i]=fix_guard(x)
    return o
boss_branch=fix_guard(boss_branch)
def fix_protect_call(o):
    if isinstance(o,list):
        if len(o)>5 and o[0]==30 and o[1]==30:
            try: nm=o[5][0][1][1]
            except Exception: nm=None
            if nm=='保护属性':
                args=o[5][1][1:]
                if args and args[0]==[7,[2,'玩家']]:
                    args[0]=[7,[2,'BOSS']]
        for i,x in enumerate(o):
            if isinstance(x,list): o[i]=fix_protect_call(x)
    return o
boss_branch=fix_protect_call(boss_branch)
switch_node[7].append(boss_branch)
print('霜冻护佑 BOSS branch added; switch children now',len(switch_node[7]))

# 校验所有新增 case 的名称在 1543 中存在且类型匹配
names1543={r[0] for r in rows1543}
for c in new_cases:
    nm=c[5][0][9][0][1][1]
    assert nm in names1543,(nm,'not in 1543')

json.dump(root,open(OUT,'w',encoding='utf-8'),ensure_ascii=False)
print('wrote',os.path.getsize(OUT))
