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
_nid=max_int(p)+1000
def fresh():
    global _nid
    _nid+=1
    return _nid
def clone_event(e):
    e=copy.deepcopy(e)
    def walk(ev):
        if not (isinstance(ev,list) and len(ev)>=5): return
        if isinstance(ev[4],int): ev[4]=fresh()
        for c in (ev[5] if isinstance(ev[5],list) else []):
            if isinstance(c,list) and len(c)>7: c[7]=fresh()
        for a in (ev[6] if isinstance(ev[6],list) else []):
            if isinstance(a,list) and len(a)>3: a[3]=fresh()
        for se in (ev[7] if len(ev)>7 and isinstance(ev[7],list) else []):
            if isinstance(se,list) and len(se)>=5: walk(se)
    walk(e)
    return e
def deep_replace(o,fn):
    if isinstance(o,list):
        r=fn(o)
        if r is not None: return r
        return [deep_replace(x,fn) for x in o]
    return o
def walk_events(ev):
    if not (isinstance(ev,list) and len(ev)>=5): return
    yield ev
    for se in (ev[7] if len(ev)>7 and isinstance(ev[7],list) else []):
        if isinstance(se,list) and len(se)>=5: yield from walk_events(se)
def all_actions(ev):
    out=[]
    for n in walk_events(ev):
        for a in (n[6] if isinstance(n[6],list) else []):
            if isinstance(a,list) and len(a)>5: out.append(a)
    return out
def all_conditions(ev):
    out=[]
    for n in walk_events(ev):
        for c in (n[5] if isinstance(n[5],list) else []):
            if isinstance(c,list) and len(c)>7: out.append(c)
    return out
def is_call(a,name=None):
    if not(isinstance(a,list) and len(a)>5 and a[0]==30 and a[1]==30): return False
    try: return name is None or a[5][0][1][1]==name
    except: return False
def set_arg(a,idx,expr):
    a[5][1][idx+1]=[7,expr]
def mk_cond(pars,obj=-1,ref=41,ref2=0,b4=False): return [obj,ref,None,ref2,b4,False,False,fresh(),False,pars]
def syscmp(left,op,right):
    if isinstance(op,str): op=OPMAP[op]
    return mk_cond([[7,left],[8,op],[7,right]])
def chance(pct): return [31,152,None,0,False,False,False,fresh(),False,[[0,[0,pct]]]]
def cmpxy(obj,xexpr,yexpr,op,val): return [obj,50,None,0,False,False,False,fresh(),False,[[0,xexpr],[0,yexpr],[8,op],[7,val]]]
def mk_event(conds,acts,subs=None): return [0,None,False,None,fresh(),conds,acts,subs or []]
def call(name,*args): return [30,30,None,fresh(),False,[[1,[2,name]],[13,*[[7,a] for a in args]]]]
def setxy(obj,x,y,val): return [obj,78,None,fresh(),False,[[0,x],[0,y],[7,val]]]
def setvar(name,val): return [-1,31,None,fresh(),False,[[3,1],[11,name],[7,val]]]
def var(n): return [23,n]
def N(v): return [0,v]
def S(v): return [2,v]
def EQ(a,b): return [12,a,b]
def COND(c,a,b): return [18,c,a,b]
def AT(obj,x,y):
    if isinstance(x,int): x=[0,x]
    if isinstance(y,int): y=[0,y]
    return [20,obj,42,False,None,[x,y]]
def HEIGHT(obj): return [20,obj,93,False,None]
SELF = COND(EQ(var('效果使用者'),S('玩家')),S('玩家'),S('BOSS'))
TGT  = COND(EQ(var('效果使用者'),S('玩家')),S('BOSS'),S('玩家'))
SELFCOL = COND(EQ(var('效果使用者'),S('玩家')),N(1),N(2))
SETTLE = COND(EQ(var('效果结算方式'),N(0)),N(0),N(1))

def add_guard(ev,side): ev[5].append(syscmp(var('效果使用者'),'=',S(side)))
def map_arg_sides(ev,mapping):
    for a in all_actions(ev):
        if is_call(a):
            wrap=a[5][1]
            for i in range(1,len(wrap)):
                arg=wrap[i]
                if not(isinstance(arg,list) and len(arg)==2): continue
                v=arg[1]
                side=None
                if v in ('玩家','BOSS'): side=v
                elif isinstance(v,list) and len(v)==2 and v[0]==2 and v[1] in ('玩家','BOSS'): side=v[1]
                if side and side in mapping: wrap[i]=[7,mapping[side]]

def replace_490(ev,oldx,oldy,newxexpr):
    def fn(o):
        if isinstance(o,list) and len(o)==6 and o[0]==20 and o[1]==490 and o[2]==42:
            pars=o[5]
            try:
                x=pars[0]; y=pars[1]
                xv=x[1] if isinstance(x,list) and x and x[0]==0 else x
                yv=y[1] if isinstance(y,list) and y and y[0]==0 else y
            except: return None
            if xv==oldx and yv==oldy:
                return [20,490,42,False,None,[newxexpr,[0,oldy]]]
        return None
    return deep_replace(ev,fn)

sw=p[6][73][1][0][7][0][7][6]
def casename(ev):
    for c in ev[5]:
        if isinstance(c,list) and c[0]==33 and c[1]==100: return c[9][0][1][1]
    return None
def case(name):
    r=[ev for ev in sw[7] if casename(ev)==name]
    assert len(r)==1,(name,len(r))
    return r[0]

# 5.1 self buffs
for nm in ('龙·魂封','龙·魂爆','红莲双击','数据爆发'):
    ev=case(nm)
    ev[:]=replace_490(ev,2,2,SELFCOL)
    map_arg_sides(ev,{'BOSS':SELF})
    for a in all_actions(ev):
        if is_call(a,'属性提升'):
            assert a[5][1][1][1]==SELF, (nm,a[5][1][1])
print('self buffs patched')

# 5.2 436
ev=case('究·牙突')
subs=ev[7]; assert len(subs)==2
for se in subs:
    add_guard(se,'BOSS'); map_arg_sides(se,{'玩家':TGT})
for se in list(subs):
    cl=clone_event(se); add_guard(cl,'玩家')
    for c in all_conditions(cl):
        if c[0]==458: c[0]=459
    cl[:]=replace_490(cl,1,1,N(2))
    for a in all_actions(cl):
        if is_call(a,'属性降低'): set_arg(a,0,TGT)
    ev[7].append(cl)
print('436 done subs',len(ev[7]))

# 5.3 437
ev=case('冰魄·反式'); subs=ev[7]; assert len(subs)==2
for se in subs:
    add_guard(se,'BOSS'); map_arg_sides(se,{'玩家':TGT})
for idx,se in enumerate(list(subs)):
    cl=clone_event(se); add_guard(cl,'玩家')
    if idx==1:
        def fixv(o):
            if isinstance(o,list) and len(o)==2 and o[0]==23 and o[1]=='我方本回合造成伤害':
                return [23,'敌方本回合造成伤害']
            return None
        cl[:]=deep_replace(cl,fixv)
    ev[7].append(cl)
print('437 done subs',len(ev[7]))

# 5.4 438 无限冰龙魂 重写
ev=case('无限冰龙魂')
ev[7]=[]
def immune_loop(obj):
    fc=[-1,97,None,0,True,False,False,fresh(),False,[[1,[2,'龙魂免疫循环']],[0,[0,1]],[0,[0,11]]]]
    body=setxy(obj,[0,1],[19,99,[[2,'龙魂免疫循环']]],[0,3])
    return mk_event([fc],[body])
ev[7].append(mk_event([syscmp(var('效果使用者'),'=',S('玩家'))],[],[immune_loop(486)]))
ev[7].append(mk_event([syscmp(var('效果使用者'),'=',S('BOSS'))],[],[immune_loop(487)]))
maxhp = COND(EQ(var('效果使用者'),S('玩家')),
             AT(478,12,var('当前出战亚比唯一序号')),
             AT(477,12,AT(481,3,var('BOSS出战列表指针'))))
heal=[19,96,[[7,maxhp,[0,4]]]]
ev[7].append(mk_event([chance(40)],[call('回复血量',SELF,heal,SETTLE)]))
print('438 rewritten subs',len(ev[7]))

# 5.5 440 龙之煌炎
ev=case('龙之煌炎'); subs=ev[7]; assert len(subs)==1
orig=subs[0]
cobjs=[c[0] for c in all_conditions(orig) if c[1]==102]
assert cobjs==[458],cobjs
add_guard(orig,'BOSS')
for a in all_actions(orig):
    if is_call(a,'回复血量'): set_arg(a,0,S('BOSS'))
cl=clone_event(orig); add_guard(cl,'玩家')
for c in all_conditions(cl):
    if c[0]==458: c[0]=459
def fix_heal_side(o):
    if isinstance(o,list) and len(o)==6 and o[0]==20 and o[2]==42 and o[1]==477:
        try:
            if o[5][0]==[0,12]: return AT(478,12,var('当前出战亚比唯一序号'))
        except: pass
    if isinstance(o,list) and len(o)==6 and o[0]==20 and o[2]==42 and o[1]==481:
        return var('当前出战亚比唯一序号')
    return None
cl[:]=deep_replace(cl,fix_heal_side)
for a in all_actions(cl):
    if is_call(a,'回复血量'): set_arg(a,0,S('玩家'))
ev[7].append(cl)
print('440 done subs',len(ev[7]))

# 5.6 442 天火噬
ev=case('天火噬'); subs=ev[7]; assert len(subs)==1
orig=subs[0]; add_guard(orig,'BOSS')
cl=clone_event(orig); add_guard(cl,'玩家')
def swap_dmg(o):
    if isinstance(o,list) and len(o)==2 and o[0]==23 and o[1]=='敌方本回合造成伤害':
        return [23,'我方本回合造成伤害']
    return None
cl[:]=deep_replace(cl,swap_dmg)
for a in all_actions(cl):
    if is_call(a,'添加异常状态'): set_arg(a,2,S('BOSS'))
ev[7].append(cl)
print('442 done subs',len(ev[7]))

# 5.7 444 破次元斩
ev=case('破次元斩'); subs=ev[7]; assert len(subs)==2
for se in subs:
    add_guard(se,'BOSS'); map_arg_sides(se,{'BOSS':SELF,'玩家':TGT})
for se in list(subs):
    cl=clone_event(se); add_guard(cl,'玩家')
    for c in all_conditions(cl):
        if c[0]==458: c[0]=459
    cl[:]=replace_490(cl,2,1,N(1))
    for a in all_actions(cl):
        if is_call(a,'属性提升'): set_arg(a,0,SELF)
        if is_call(a,'属性降低'): set_arg(a,0,TGT)
        if is_call(a,'保护属性'): set_arg(a,0,SELF)
    ev[7].append(cl)
print('444 done subs',len(ev[7]))

# 5.8 445 龙·魂闪
ev=case('龙·魂闪')
map_arg_sides(ev,{'玩家':TGT})
print('445 done')

# 5.9 446 龙魂佑
ev=case('龙魂佑')
ev[:]=replace_490(ev,2,2,SELFCOL)
for a in all_actions(ev):
    if is_call(a,'属性提升'): set_arg(a,0,SELF)
subs=ev[7]
marker=[se for se in subs if '488' in json.dumps(se,ensure_ascii=False) and '[0, 149]' in json.dumps(se,ensure_ascii=False)]
assert len(marker)==1,len(marker)
marker=marker[0]
def swap488(o):
    if isinstance(o,list) and len(o)>=2 and o[0]==488 and isinstance(o[1],int):
        return [489]+o[1:]
    return None
cl=clone_event(marker); cl[:]=deep_replace(cl,swap488)
add_guard(marker,'BOSS'); add_guard(cl,'玩家')
ev[7].append(cl)
print('446 done subs',len(ev[7]))

# 5.10 447 蚀魂之风
ev=case('蚀魂之风'); subs=ev[7]; assert len(subs)==1
orig=subs[0]; assert '488' in json.dumps(orig,ensure_ascii=False)
cl=clone_event(orig); cl[:]=deep_replace(cl,swap488)
add_guard(orig,'BOSS'); add_guard(cl,'玩家')
ev[7].append(cl)
print('447 done subs',len(ev[7]))

# 5.11 448 圣·羽
ev=case('圣·羽'); subs=ev[7]; assert len(subs)==2
st=subs[0]; heal=subs[1]
assert '488' in json.dumps(st,ensure_ascii=False)
cl_st=clone_event(st); cl_st[:]=deep_replace(cl_st,swap488)
add_guard(st,'BOSS'); add_guard(cl_st,'玩家')
ev[7].append(cl_st)
add_guard(heal,'BOSS')
for a in all_actions(heal):
    if is_call(a,'回复血量'): set_arg(a,0,S('BOSS'))
cl_heal=clone_event(heal)
cl_heal[5]=[c for c in cl_heal[5] if not (c and c[0]==-1 and '效果使用者' in json.dumps(c,ensure_ascii=False))]
assert len(cl_heal[5])==0, cl_heal[5]
add_guard(cl_heal,'玩家')
def swap_hpvar(o):
    if isinstance(o,list) and len(o)==2 and o[0]==23 and o[1]=='敌方本回合造成伤害':
        return [23,'我方本回合造成伤害']
    return None
cl_heal[:]=deep_replace(cl_heal,swap_hpvar)
for a in all_actions(cl_heal):
    if is_call(a,'回复血量'): set_arg(a,0,S('玩家'))
ev[7].append(cl_heal)
print('448 done subs',len(ev[7]))

json.dump(root,open(OUT,'w',encoding='utf-8'),ensure_ascii=False)
print('wrote',os.path.getsize(OUT))
