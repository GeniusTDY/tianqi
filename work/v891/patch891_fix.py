# -*- coding: utf-8 -*-
import json, copy, re, os, shutil

BASE='/workspace/work/v891'
src=os.path.join(BASE,'data_891.json')
bak=os.path.join(BASE,'data_891_before_deepfix.json')
if not os.path.exists(bak):
    shutil.copyfile(src,bak)
root=json.load(open(src,encoding='utf-8'))
p=root['project']

# ---------- sid helpers ----------
used_sids=set()
def collect_sids(o):
    if isinstance(o,list):
        if len(o)>=5 and isinstance(o[4],int) and isinstance(o[0],(int,type(None))) and len(o)>=5 and (o[0] is None or isinstance(o[0],int)):
            used_sids.add(o[4])
        for x in o: collect_sids(x)
    elif isinstance(o,dict):
        for v in o.values(): collect_sids(v)
collect_sids(p[6])
counter=[0]
def new_sid():
    while True:
        counter[0]+=1
        sid=1924000099000000+counter[0]
        if sid not in used_sids:
            used_sids.add(sid); return sid

def find_event(sid):
    res=[]
    def walk(ev):
        if not(isinstance(ev,list) and len(ev)>=5): return
        if ev[4]==sid: res.append(ev)
        for se in (ev[7] if len(ev)>7 and isinstance(ev[7],list) else []):
            if isinstance(se,list): walk(se)
    for sh in p[6]:
        if isinstance(sh,list) and len(sh)>1 and isinstance(sh[1],list):
            for e in sh[1]:
                if isinstance(e,list): walk(e)
    return res[0] if res else None

def remap_sids(ev):
    mp={}
    def walk_remap(o):
        if isinstance(o,list):
            for i,x in enumerate(o):
                if isinstance(x,int) and x in used_sids:
                    if x not in mp: mp[x]=new_sid()
                    o[i]=mp[x]
                else: walk_remap(x)
        elif isinstance(o,dict):
            for v in o.values(): walk_remap(v)
    # only remap structural sid slots to avoid touching data
    def walk_struct(ev):
        if not(isinstance(ev,list) and len(ev)>=5): return
        for idx in (4,):
            if isinstance(ev[idx],int):
                if ev[idx] not in mp: mp[ev[idx]]=new_sid()
                ev[idx]=mp[ev[idx]]
        for c in (ev[5] if isinstance(ev[5],list) else []):
            if isinstance(c,list) and len(c)>7 and isinstance(c[7],int):
                if c[7] not in mp: mp[c[7]]=new_sid()
                c[7]=mp[c[7]]
        for a in (ev[6] if isinstance(ev[6],list) else []):
            if isinstance(a,list) and len(a)>3 and isinstance(a[3],int):
                if a[3] not in mp: mp[a[3]]=new_sid()
                a[3]=mp[a[3]]
        for se in (ev[7] if len(ev)>7 and isinstance(ev[7],list) else []):
            if isinstance(se,list): walk_struct(se)
    walk_struct(ev)
    return ev

# ---------- A. sync 1543 descriptions from official ----------
official=json.load(open(os.path.join(BASE,'official','skills.json'),encoding='utf-8'))
off_desc={}
for pet,rs in official.items():
    for r in rs:
        nm=r[0]; eff=r[6]
        if nm not in off_desc or (not off_desc[nm] and eff):
            off_desc[nm]=eff
rows1543=[it for it in p[5][0][7] if it[1]==1543][0][5][4][0]
desc_changed=[]
for r in rows1543[1:]:
    nm=r[0]
    if nm in off_desc and isinstance(r[4],str) and off_desc[nm] and r[4]!=off_desc[nm]:
        desc_changed.append((nm,r[4],off_desc[nm]))
        r[4]=off_desc[nm]
print('desc changed',len(desc_changed))
for x in desc_changed: print('  ',x[0],'|',x[1],'->',x[2])

# ---------- B. object behavior fields ----------
by_name={}
for i,ob in enumerate(p[3]):
    if isinstance(ob,list) and ob and isinstance(ob[0],str):
        by_name.setdefault(ob[0],[]).append(i)
PETS=['龙·冰罗皇','龙·帝卡','龙·炎王','龙·圣羽凌风']
BEH_PLAYER=[1788181833377693,1788181833377694]
BEH_BACKPACK=[1765388272598000,1774624495989000]
for pet in PETS:
    for suf in ('_1','背包展示'):
        ids=by_name.get(pet+suf,[])
        assert len(ids)==1,(pet,suf,ids)
        ob=p[3][ids[0]]
        ob[3]=list(BEH_PLAYER if suf=='_1' else BEH_BACKPACK)
        if suf=='背包展示': ob[12]=True
print('object behaviors fixed')

# ---------- C. 天火噬 hooks 36/39 ----------
def replace_at(o,obj_id):
    if isinstance(o,list):
        if (len(o)>=6 and o[0]==20 and o[1]==obj_id and o[2]==42 and o[3] is False and o[4] is None
                and isinstance(o[5],list) and len(o[5])==2 and o[5][0]==[0,1] and o[5][1]==[0,1]):
            return [0,255]
        return [replace_at(x,obj_id) for x in o]
    return o

bt=p[6][63][1][1][7][16][7]
pt=p[6][63][1][1][7][15][7]
assert len(bt)>36 and len(pt)>39
for node,obj_id,var_idx in ((bt[36],475,0),(pt[39],476,0)):
    a=node[6][0]
    expr=a[5][2][1]
    nexpr=replace_at(expr,obj_id)
    assert nexpr!=expr,'replace failed'
    a[5][2][1]=nexpr
    # remove atk/800 and *0.5 actions
    del node[6][1:]
    assert len(node[6])==1
print('天火噬 hooks fixed')

# ---------- D. BOSS 暴风之翼 condition + 蚀魂之风 kill gating ----------
b38=bt[38]
cond_replaced=False
for i,c in enumerate(b38[5]):
    if '风暴易伤层数' in json.dumps(c,ensure_ascii=False):
        b38[5][i]=[488,50,None,0,False,False,False,new_sid(),False,
                   [[0,[0,1]],[0,[0,149]],[8,4],[7,[0,0]]]]
        cond_replaced=True
assert cond_replaced,'boss storm condition not found'
et=p[6][73][1][5][7][2][7]
assert et[118][4]==1924000000001260 and et[120][4]==1924000000021091
newc=et[118][5][0]
et[118][5].insert(0,[488,50,None,0,False,False,False,new_sid(),False,
                     [[0,[0,1]],[0,[0,150]],[8,4],[7,[0,0]]]])
et[120][5].insert(0,[489,50,None,0,False,False,False,new_sid(),False,
                     [[0,[0,1]],[0,[0,150]],[8,4],[7,[0,0]]]])
print('暴风之翼/蚀魂之风 fixed')

# ---------- E. BOSS 龙流破碎 hook ----------
player_ll=None
for idx,ev in enumerate(pt):
    if '龙流破碎' in json.dumps(ev,ensure_ascii=False):
        player_ll=ev; break
assert player_ll is not None
new_ll=remap_sids(copy.deepcopy(player_ll))
s=json.dumps(new_ll,ensure_ascii=False)
s=s.replace('我方使用技能名','BOSS使用技能名').replace('我方本回合造成伤害','敌方本回合造成伤害')
new_ll=json.loads(s)
# replace Height(459) -> Height(458): expression node [20,459,93,...]
def swap_obj(o,a,b):
    if isinstance(o,list):
        if len(o)>=3 and o[0]==20 and o[1]==a and o[2]==93:
            o[1]=b
        for x in o: swap_obj(x,a,b)
swap_obj(new_ll,459,458)
bt.append(new_ll)
print('BOSS 龙流破碎 hook appended, children',len(bt))

# ---------- F. reset 风暴易伤层数 at battle start ----------
init_ev=find_event(1924000000001535)
assert init_ev is not None
init_ev[6].append([-1,31,None,new_sid(),False,
                   [[3,1],[11,'风暴易伤层数'],[7,[0,0]]]])
print('storm stack reset appended')

# ---------- G. 破次元斩 clone condition 490 col ----------
ev6887=find_event(1924000000006887)
assert ev6887 is not None
done=False
for c in ev6887[5]:
    if isinstance(c,list) and c and c[0]==490 and c[1]==50:
        assert c[9][0]==[0,[0,2]] and c[9][1]==[0,[0,1]]
        c[9][0]=[0,[0,1]]
        done=True
assert done,'6887 490 condition not found'
print('破次元斩 clone guard fixed')

# ---------- H. add 490 guards ----------
SELFCOL=[18,[12,[23,'效果使用者'],[2,'玩家']],[0,1],[0,2]]
TGTCOL=[18,[12,[23,'效果使用者'],[2,'玩家']],[0,2],[0,1]]
def guard_cond(col_expr,row):
    return [-1,41,None,0,False,False,False,new_sid(),False,
            [[7,[20,490,42,False,None,[col_expr,[0,row]]]],[8,0],[7,[0,0]]]]
# sid -> list of (col_expr,row)
guards={
 1924000000011964:[(SELFCOL,2)],              # 龙闪
 1924000000011974:[(SELFCOL,2)],              # 龙吟
 1924000000011984:[(SELFCOL,2)],              # 截取字符串
 1924000000011997:[(SELFCOL,2)],              # 闪灵充能
 1924000000012006:[(SELFCOL,2)],              # 圣光照耀
 1924000000011932:[(SELFCOL,2)],              # 冰之梦镜
 1924000000011953:[(SELFCOL,2),(SELFCOL,1)],  # 狂龙吟 buff + self def down
 1924000000001092:[(TGTCOL,1)],               # 龙·魂闪
 1924000000011924:[(TGTCOL,1)],               # 寒光缠绕
 1924000000011938:[(TGTCOL,1)],               # 虚幻冰雪
 1924000000012011:[(TGTCOL,1)],               # 光之铁拳
 1924000000001086:[(SELFCOL,2),(TGTCOL,1)],   # 破次元斩 BOSS
 1924000000006896:[(SELFCOL,2),(TGTCOL,1)],   # 破次元斩 玩家
}
for sid,gs in guards.items():
    ev=find_event(sid)
    assert ev is not None,sid
    for col,row in gs:
        # skip if equivalent guard already exists
        has=False
        for c in ev[5]:
            cs=json.dumps(c,ensure_ascii=False)
            if '490' in cs and f'[0, {row}]]]]' in cs:
                has=True; break
        if not has:
            ev[5].append(guard_cond(col,row))
print('490 guards added')

# ---------- I. 烈火强拥 clear 486/487 frost row ----------
lm_ev=None
for ev in p[6][73][1][0][7][0][7][6][7]:
    if any(isinstance(c,list) and c[0]==33 and c[1]==100 and c[9][0][1][1]=='烈火强拥' for c in ev[5]):
        lm_ev=ev; break
assert lm_ev is not None
def add_486_reset(ev):
    if not(isinstance(ev,list) and len(ev)>=5): return
    s=json.dumps(ev[6],ensure_ascii=False)
    target=None
    if '异常数值_删除_我方局内异常状态' in s: target=486
    elif '异常数值_删除_敌方局内异常状态' in s: target=487
    if target:
        ev[6].append([target,78,None,new_sid(),False,
                      [[0,[0,1]],[0,[0,2]],[7,[3,[0,1]]]]])
    for se in (ev[7] if len(ev)>7 and isinstance(ev[7],list) else []):
        if isinstance(se,list): add_486_reset(se)
add_486_reset(lm_ev)
print('烈火强拥 486/487 reset added')

# ---------- save ----------
tmp=src+'.tmp'
with open(tmp,'w',encoding='utf-8') as f:
    json.dump(root,f,ensure_ascii=False)
os.replace(tmp,src)
print('wrote',os.path.getsize(src))
