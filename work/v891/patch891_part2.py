# -*- coding: utf-8 -*-
import json, copy, os
OUT='/workspace/work/v891/data_891.json'
root=json.load(open(OUT,encoding='utf-8'))
p=root['project']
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

sheet120=p[6][120]
orig=sheet120[1][0]
assert orig[5][0][1]==32 and orig[5][0][9][0][1][1]=='获得亚比'
cl=clone_event(orig)
cl[5][0][9][0][1][1]='获得亚比直接仓库'
sw=None
for se in cl[7]:
    for c in (se[5] if isinstance(se[5],list) else []):
        if isinstance(c,list) and c[1]==51:
            sw=se
assert sw is not None
sc=sw[5][0]
sc[9]=[[7,[0,7]]]
def mk_cond(pars): return [-1,41,None,0,False,False,False,fresh(),False,pars]
def mk_event(conds,acts): return [0,None,False,None,fresh(),conds,acts,[]]
def cmp_eq(a,b): return mk_cond([[7,a],[8,0],[7,b]])
def setxy(obj,x,y,val): return [obj,78,None,fresh(),False,[[0,x],[0,y],[7,val]]]
def param(i): return [20,30,52,False,None,[[0,i]]]
def height(obj): return [20,obj,93,False,None]
def call(name,*args): return [30,30,None,fresh(),False,[[1,[2,name]],[13,*[[7,a] for a in args]]]]
def var(n): return [23,n]
extra_map={
 '龙·冰罗皇':'寒光缠绕',
 '龙·帝卡':'龙闪',
 '龙·炎王':'烈火强拥',
 '龙·圣羽凌风':'针刺气流',
}
for pet,skill in extra_map.items():
    act=setxy(1541,[0,2],[0,[5,height(1494),[0,1]]],[2,skill])
    cl[7].append(mk_event([cmp_eq(param(0),[2,pet])],[act]))
sheet120[1].append(cl)
print('added 获得亚比直接仓库; top events',len(sheet120[1]))

# 首杀奖励接入
def find_by_sid(sid, sh=81):
    res=[]
    def walk(e,path):
        if not (isinstance(e,list) and len(e)>=5): return
        if e[4]==sid: res.append((path,e))
        for i,se in enumerate(e[7] if len(e)>7 and isinstance(e[7],list) else []):
            if isinstance(se,list) and len(se)>=5: walk(se,path+[i])
    for i,e in enumerate(p[6][sh][1]): walk(e,[i])
    return res
res=find_by_sid(1796000040010,81)
assert len(res)==1
leaf=res[0][1]
for pet in extra_map:
    se=mk_event([mk_cond([[7,var('当前选中BOSS')],[8,0],[7,[2,pet]]])],
                [call('获得亚比直接仓库',[2,pet])])
    assert len(leaf)>7 and isinstance(leaf[7],list)
    leaf[7].append(se)
print('first-kill subevents now',len(leaf[7]))
json.dump(root,open(OUT,'w',encoding='utf-8'),ensure_ascii=False)
print('wrote',os.path.getsize(OUT))
