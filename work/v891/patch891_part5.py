# -*- coding: utf-8 -*-
import json, copy, os
OUT='/workspace/work/v891/data_891.json'
root=json.load(open(OUT,encoding='utf-8'))
p=root['project']
OPMAP={'=':0,'!=':1,'<':2,'<=':3,'>':4,'>=':5}

def _fixops(o):
    if isinstance(o,list):
        if len(o)==2 and o[0]==8 and isinstance(o[1],str) and o[1] in OPMAP:
            return [8,OPMAP[o[1]]]
        return [_fixops(x) for x in o]
    return o
p[6]=_fixops(p[6])

def max_int(x,m=0):
    if isinstance(x,bool): return m
    if isinstance(x,int): return max(m,x)
    if isinstance(x,list):
        for y in x: m=max_int(y,m)
    return m
_nid=max_int(p)+9000
def fresh():
    global _nid
    _nid+=1
    return _nid

def clone_event(e):
    e=copy.deepcopy(e)
    mapping={}
    def remap(v):
        if v not in mapping: mapping[v]=fresh()
        return mapping[v]
    def walk(ev):
        if not (isinstance(ev,list) and len(ev)>=5): return
        if isinstance(ev[4],int) and ev[4]>1_000_000_000_000: ev[4]=remap(ev[4])
        for c in (ev[5] if isinstance(ev[5],list) else []):
            if isinstance(c,list) and len(c)>7 and isinstance(c[7],int) and c[7]>1_000_000_000_000: c[7]=remap(c[7])
        for a in (ev[6] if isinstance(ev[6],list) else []):
            if isinstance(a,list) and len(a)>3 and isinstance(a[3],int) and a[3]>1_000_000_000_000: a[3]=remap(a[3])
        for se in (ev[7] if len(ev)>7 and isinstance(ev[7],list) else []):
            if isinstance(se,list) and len(se)>=5: walk(se)
    walk(e)
    return e

def mk_cond(pars,obj=-1,ref=41,ref2=0,b4=False): return [obj,ref,None,ref2,b4,False,False,fresh(),False,pars]
def syscmp(left,op,right):
    if isinstance(op,str): op=OPMAP[op]
    return mk_cond([[7,left],[8,op],[7,right]])
def chance(pct): return [31,152,None,0,False,False,False,fresh(),False,[[0,[0,pct]]]]
def cmpxy(obj,xexpr,yexpr,op,val):
    return [obj,50,None,0,False,False,False,fresh(),False,[[0,xexpr],[0,yexpr],[8,op],[7,val]]]
def mk_event(conds,acts,subs=None): return [0,None,False,None,fresh(),conds,acts,subs or []]
def call(name,*args): return [30,30,None,fresh(),False,[[1,[2,name]],[13,*[[7,a] for a in args]]]]
def setxy(obj,x,y,val): return [obj,78,None,fresh(),False,[[0,x],[0,y],[7,val]]]
def setvar(name,val): return [-1,31,None,fresh(),False,[[3,1],[11,name],[7,val]]]
def var(n): return [23,n]
def N(v): return [0,v]
def F(v): return [1,v]
def S(v): return [2,v]
def EQ(a,b): return [12,a,b]
def COND(c,a,b): return [18,c,a,b]
def MUL(a,b): return [6,a,b]
def DIV(a,b): return [7,a,b]
def ADD(a,b): return [4,a,b]
def SUB(a,b): return [5,a,b]
def AT(obj,x,y): return [20,obj,42,False,None,[x,y]]
def HEIGHT(obj): return [20,obj,93,False,None]

# ---------- 6. sheet63 特殊伤害型技能结算 玩家侧 hooks ----------
eff63=p[6][63][1][1]
boss_tree=eff63[7][16]
player_tree=eff63[7][15]

VAR_MAP={'BOSS使用技能名':'我方使用技能名','敌方本回合造成伤害':'我方本回合造成伤害',
         'BOSS本回合技能序号':'我方本回合技能序号','BOSS出战列表指针':'玩家出战列表指针',
         '敌方伤害能力':'我方伤害能力','BOSS本回合系别克制倍率':'玩家本回合系别克制倍率',
         '我方伤害抗性':'敌方伤害抗性'}

def rename_vars(o):
    if isinstance(o,list):
        if len(o)==2 and o[0] in (23,11) and isinstance(o[1],str) and o[1] in VAR_MAP:
            return [o[0],VAR_MAP[o[1]]]
        return [rename_vars(x) for x in o]
    return o

def trans_at(o):
    if isinstance(o,list):
        if len(o)>=3 and o[0]==20 and o[2]==42:
            obj=o[1]
            args=copy.deepcopy(o[5]) if len(o)>5 else []
            if obj==481:
                try:
                    if args[0]==[0,2]: return N(100)
                except Exception: pass
            if obj==475: obj=476
            elif obj==476: obj=475
            elif obj==1561:
                obj=1540
                try:
                    a0=args[0]
                    if isinstance(a0,list) and len(a0)==3 and a0[0]==4 and a0[2]==[0,5]:
                        args[0]=[4,a0[1],[0,4]]
                except Exception: pass
            elif obj==474:
                try:
                    y=args[1]
                    if y==[0,1]: args[1]=[0,2]
                    elif y==[0,2]: args[1]=[0,1]
                except Exception: pass
            return [trans_at(x) for x in [20,obj,42,o[3],o[4],args]]
        return [trans_at(x) for x in o]
    return o

def clone_boss_hook(idx, skill_name):
    cl=clone_event(boss_tree[7][idx])
    cl=rename_vars(cl)
    cl=trans_at(cl)
    if skill_name=='暴风之翼':
        newconds=[]
        for c in cl[5]:
            if isinstance(c,list) and c[0]==-1 and '风暴易伤层数' in json.dumps(c,ensure_ascii=False):
                newconds.append(cmpxy(489,N(1),N(149),4,N(0)))
            else:
                newconds.append(c)
        cl[5]=newconds
    return cl

c36=clone_boss_hook(36,'天火噬')
c37=clone_boss_hook(37,'圣·羽')
c38=clone_boss_hook(38,'暴风之翼')
player_tree[7].append(c36)
player_tree[7].append(c37)
player_tree[7].append(c38)

# 6.4 龙流破碎 玩家: 每个负面状态 +120 伤害
cond_lb=[syscmp(var('我方使用技能名'),'=',S('龙流破碎')),
         syscmp(HEIGHT(459),'>',N(1))]
inc=MUL(SUB(HEIGHT(459),N(1)),N(120))
act_lb=setvar('我方本回合造成伤害', ADD(var('我方本回合造成伤害'), inc))
player_tree[7].append(mk_event(cond_lb,[act_lb]))

# 6.5 龙牙破击 玩家: 30% 1.2x
player_tree[7].append(mk_event([syscmp(var('我方使用技能名'),'=',S('龙牙破击')), chance(30)],
    [setvar('我方本回合造成伤害', MUL(var('我方本回合造成伤害'),F(1.2)))]))

# 6.6 闪灵充能 玩家: 数码系伤害翻倍并消耗标记(488 row151)
player_tree[7].append(mk_event([
    syscmp(var('玩家本回合技能系别'),'=',S('数码')),
    cmpxy(488,N(1),N(151),4,N(0)),
],[
    setvar('我方本回合造成伤害', MUL(var('我方本回合造成伤害'),N(2))),
    setxy(488,N(1),N(151),N(0)),
]))

# BOSS 侧补充 龙牙破击 / 闪灵充能 效果
boss_tree[7].append(mk_event([syscmp(var('BOSS使用技能名'),'=',S('龙牙破击')), chance(30)],
    [setvar('敌方本回合造成伤害', MUL(var('敌方本回合造成伤害'),F(1.2)))]))
boss_tree[7].append(mk_event([
    syscmp(var('BOSS本回合技能系别'),'=',S('数码')),
    cmpxy(489,N(1),N(151),4,N(0)),
],[
    setvar('敌方本回合造成伤害', MUL(var('敌方本回合造成伤害'),N(2))),
    setxy(489,N(1),N(151),N(0)),
]))
print('sheet63 hooks: player',len(player_tree[7]),'boss',len(boss_tree[7]))

# ---------- 7. sheet69 红莲双击 玩家攻击次数=2 ----------
root79=p[6][69][1][7][7][1]
br0=root79[7][0]
br1=root79[7][1]
gclist=br1[7][0][7]
hong=[ch for ch in gclist if '"红莲双击"' in json.dumps(ch[5],ensure_ascii=False)]
assert len(hong)==1,len(hong)
cl_hong=clone_event(hong[0])
br0[7][0][7].append(cl_hong)
print('sheet69 player 红莲双击 cloned; children now',len(br0[7][0][7]))

# ---------- 8. 回合末 蚀魂之风/风暴 双向支持 + 阈值改 <400 ----------
endturn=p[6][73][1][5][7][2]
e117=endturn[7][117]; e118=endturn[7][118]
assert e117[4]==1924000000001253 and e118[4]==1924000000001260

def trans_obj(o, old, new):
    if isinstance(o,list):
        if len(o)>=3 and o[0]==20 and o[1]==old:
            return [trans_obj(x,old,new) for x in ([20,new]+o[2:])]
        if len(o)>=2 and o[0]==old and isinstance(o[1],int):
            return [new]+[trans_obj(x,old,new) for x in o[1:]]
        return [trans_obj(x,old,new) for x in o]
    return o

def trans478_to477(o):
    if isinstance(o,list):
        if len(o)>=3 and o[0]==20 and o[1]==478 and o[2]==42:
            args=o[5]
            try:
                col=args[0]
                if col in ([0,12],[0,13]):
                    return [20,477,42,False,None,[col,[20,481,42,False,None,[[0,3],[23,'BOSS出战列表指针']]]]]
            except Exception: pass
        return [trans478_to477(x) for x in o]
    return o

def fix_hp_threshold(ev):
    cnt=0
    def walk(e):
        nonlocal cnt
        if not(isinstance(e,list) and len(e)>=5): return
        for c in (e[5] if isinstance(e[5],list) else []):
            if isinstance(c,list) and len(c)>9 and c[0]==-1 and c[1]==41:
                pars=c[9]
                try:
                    left=pars[0][1]
                except Exception: continue
                js=json.dumps(left,ensure_ascii=False)
                if ('478' in js or '477' in js) and pars[1]==[8,3]:
                    pars[1]=[8,2]
                    pars[2]=[7,[0,400]]
                    cnt+=1
        for se in (e[7] if len(e)>7 and isinstance(e[7],list) else []):
            if isinstance(se,list) and len(se)>=5: walk(se)
    walk(ev)
    return cnt

def retarget_special_damage_to_boss(ev):
    cnt=0
    def walk(e):
        nonlocal cnt
        if not(isinstance(e,list) and len(e)>=5): return
        for a in (e[6] if isinstance(e[6],list) else []):
            if isinstance(a,list) and len(a)>5 and a[0]==30 and a[1]==30:
                try: nm=a[5][0][1][1]
                except Exception: nm=None
                if nm=='特殊单次伤害':
                    args=a[5][1][1:]
                    if len(args)>=5:
                        args[1]=[7,[0,300]]
                        args[2]=[7,[0,370]]
                        args[3]=[7,[0,1]]
                        cnt+=1
        for se in (e[7] if len(e)>7 and isinstance(e[7],list) else []):
            if isinstance(se,list) and len(se)>=5: walk(se)
    walk(ev)
    return cnt

def fix_heal_to_boss(ev):
    cnt=0
    def walk(e):
        nonlocal cnt
        if not(isinstance(e,list) and len(e)>=5): return
        for a in (e[6] if isinstance(e[6],list) else []):
            if isinstance(a,list) and len(a)>5 and a[0]==30 and a[1]==30:
                try: nm=a[5][0][1][1]
                except Exception: nm=None
                if nm=='回复血量':
                    args=a[5][1][1:]
                    if args and args[0]==[7,[2,'玩家']]:
                        args[0]=[7,[2,'BOSS']]; cnt+=1
        for se in (e[7] if len(e)>7 and isinstance(e[7],list) else []):
            if isinstance(se,list) and len(se)>=5: walk(se)
    walk(ev)
    return cnt

# 克隆 BOSS 目标版本（玩家使用蚀魂之风/龙魂佑给BOSS挂风暴/蚀魂）
clone117=clone_event(e117)
clone117=trans_obj(clone117,488,489)
clone117=trans478_to477(clone117)
print('clone117 hp fix',fix_hp_threshold(clone117),'damage retarget',retarget_special_damage_to_boss(clone117))
clone118=clone_event(e118)
clone118=trans_obj(clone118,488,489)
clone118=trans478_to477(clone118)
print('clone118 hp fix',fix_hp_threshold(clone118),'damage retarget',retarget_special_damage_to_boss(clone118))
endturn[7].append(clone117)
endturn[7].append(clone118)

# 原事件修正：回复血量 玩家->BOSS；血量阈值 <=max/4 改为 <400
print('e117 heal fixed',fix_heal_to_boss(e117))
print('e117 hp fix',fix_hp_threshold(e117))
print('e118 hp fix',fix_hp_threshold(e118))
print('endturn children now',len(endturn[7]))

json.dump(root,open(OUT,'w',encoding='utf-8'),ensure_ascii=False)
print('wrote',os.path.getsize(OUT))
