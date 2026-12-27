# -*- coding: utf-8 -*-
import json, copy, os
SRC='/workspace/work/v891/data_890.json'
OUT='/workspace/work/v891/data_891.json'
root=json.load(open(SRC,encoding='utf-8'))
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

insts=p[5][0][7]
byid={it[1]:it for it in insts}
tot_it=byid[1493]; tot=tot_it[5][4][0]
assert len(tot)==121 and len(tot[0])==20
new_pets=[
 ['2115','龙·冰罗皇','75','146','100','116','85','111','龙魂觉醒',
  '千年寒冰凝铸了不灭的龙魂，龙·冰罗皇的极冰之力一旦爆发，世界将在一瞬间陷入无尽的冰封之中！',
  '278','215','龙·冰罗皇',None,None,'是','龙','冰','冰晶果','龙魂挑战首杀'],
 ['2116','龙·帝卡','75','138','80','80','124','98','龙魂觉醒',
  '数码与龙之魂交织的守护者，龙·帝卡以凌厉的数据之力斩破次元，守护着星际的秩序！',
  '245','200','龙·帝卡',None,None,'是','龙','数码','数据芯片','龙魂挑战首杀'],
 ['2117','龙·圣羽凌风','70','140','85','92','143','103','龙魂觉醒',
  '龙魂觉醒的凌风成为更强大的守护者，作为源的后继者守卫着自己重要的星际。',
  '252','210','龙·圣羽凌风',None,None,'是','龙','飞行','清风果','龙魂挑战首杀'],
 ['2118','龙·炎王','124','80','96','90','133','110','龙魂觉醒',
  '炎龙之子，火焰之王！龙·炎王身上冒出的烈炎能融化空气，一双霸气的龙之翼可以荡平万顷高山！',
  '260','240','龙·炎王',None,None,'是','龙','火','烈焰果','龙魂挑战首杀'],
]
for r in new_pets:
    assert len(r)==20 and all(x[0]!=r[0] for x in tot[1:])
tot.extend(new_pets)
tot_it[5][1]=len(tot); tot_it[5][3]=len(tot)*20
print('总表',len(tot),tot_it[5][:4])

sk_it=byid[1544]; sk=sk_it[5][4][0]
assert len(sk)==66 and len(sk[0])==18
learn_rows=[
 ['龙·冰罗皇','龙爪','冰之梦镜','霜冻护佑','虚幻冰雪','傲风','狂龙吟','灵冰诀','光之耀','龙牙破击','究·牙突','冰魄·反式','龙·魂封','无限冰龙魂','','','',''],
 ['龙·帝卡','龙爪','木马下载器','龙吟','无序代码','截取字符串','傲风','删除数据','闪灵充能','气冲九霄','龙·魂闪','龙流破碎','数据爆发','破次元斩','','','',''],
 ['龙·炎王','电光石火','虚幻心焰','银光护盾','火舞','圣光照耀','光之铁拳','光之耀','红莲业火','五色光环','红莲双击','天火噬','龙·魂爆','龙之煌炎','','','',''],
 ['龙·圣羽凌风','龙爪','空明斩','劈云羽翼','天神之吼','傲风','狂龙吟','暴风乱舞','光之耀','龙牙破击','暴风之翼','蚀魂之风','龙魂佑','圣·羽','','','',''],
]
for r in learn_rows: assert len(r)==18
sk.extend(learn_rows)
sk_it[5][1]=len(sk); sk_it[5][3]=len(sk)*18
print('技能学习',len(sk),sk_it[5][:4])

skinfo_it=byid[1543]; skinfo=skinfo_it[5][4][0]
assert len(skinfo)==799 and len(skinfo[0])==10
new_skills=[
 ['冰之梦镜','40','冰','5','先发，令对方单体冰冻，10%概率提升自己全属性1级','特攻','1','0','0','O'],
 ['虚幻冰雪','-1','冰','5','令对方全体冰冻，并削弱对方命中和闪避的等级各1级','属性','0','0','0','O'],
 ['狂龙吟','-1','龙','10','提升自己特攻和速度的等级各2级，削弱自己防御等级2级','属性','0','0','0','M'],
 ['龙牙破击','250','龙','6','30%概率发动1.2倍伤害','特攻','0','0','0','O'],
 ['龙闪','-1','龙','5','提升自己闪避等级2级','属性','0','0','0','M'],
 ['截取字符串','170','数码','15','攻击对方单体，提升自己防御和特防的等级各1级','特攻','0','0','0','O'],
 ['删除数据','220','数码','10','攻击对方单体，10%概率附加150点伤害值','特攻','0','0','0','O'],
 ['闪灵充能','-1','数码','6','提升自己闪避和速度等级1级，下回合使用数码系技能威力翻倍','属性','0','0','0','M'],
 ['气冲九霄','260','龙','8','给对方单体造成伤害','特攻','0','0','0','O'],
 ['火舞','160','火','15','攻击对方全体','攻击','0','0','0','O'],
 ['圣光照耀','-1','光明','10','提升我方全体防御、特防和速度等级各1级','属性','0','0','0','M'],
 ['光之铁拳','200','光明','10','削弱对方单体特攻等级1级，10%概率清除对方提升的属性能力等级','攻击','0','0','0','O'],
]
existing_names={r[0] for r in skinfo}
for r in new_skills: assert len(r)==10 and r[0] not in existing_names
skinfo.extend(new_skills)
skinfo_it[5][1]=len(skinfo); skinfo_it[5][3]=len(skinfo)*10
print('通用技能信息',len(skinfo),skinfo_it[5][:4])
for r in skinfo:
    if r[0]=='暴风之翼':
        assert r[8]=='0'; r[8]='25'
print('暴风之翼 crit=25')

arr488=byid[488]; arr489=byid[489]
def extend_arr(it, target_rows):
    shape=it[5]; data=shape[4][0]
    newh=max(len(data), max(target_rows)+1)
    if len(data)<newh:
        data.extend([['空','0'] for _ in range(newh-len(data))])
    for idx,row in target_rows.items():
        data[idx]=row
    shape[1]=len(data); shape[3]=shape[0]*len(data)
d488=arr488[5][4][0]; d489=arr489[5][4][0]
print('488 before',len(d488),'489 before',len(d489))
assert len(d489)>=130
target488={149:['风暴易伤','0'],150:['蚀魂之风','0'],151:['闪灵充能','0']}
target489={149:['风暴易伤','0'],150:['蚀魂之风','0'],151:['闪灵充能','0']}
extend_arr(arr488,target488); extend_arr(arr489,target489)
for i in range(130,149):
    if d489[i][0]=='空': d489[i]=['占位%d'%i,'0']
print('488 after',len(d488),arr488[5][:4],'489 after',len(d489),arr489[5][:4])

p3=p[3]
def obj_index(name):
    r=[i for i,o in enumerate(p3) if isinstance(o,list) and len(o)>1 and o[0]==name]
    assert len(r)==1,(name,r)
    return r[0]
obj_avatar=obj_index('龙魂六龙头像')
obj_tpl_ball=obj_index('龙·斗罗明王亚比球展示')
fam2329=[f for f in p[4] if isinstance(f,list) and len(f)>0 and f[0]==2329]
assert len(fam2329)==1
fam=fam2329[0]

def assign_obj_sids(o):
    if isinstance(o,list) and len(o)>3 and isinstance(o[3],list):
        o[3]=[fresh() for _ in o[3]]
    if isinstance(o,list) and len(o)>11: o[11]=fresh()
    for a in o[7]:
        a[6]=fresh()
    return o

new_objs={}
for pet in ('龙·冰罗皇','龙·帝卡','龙·圣羽凌风','龙·炎王'):
    src=obj_index(pet+'_2')
    o1=copy.deepcopy(p3[src]); o1[0]=pet+'_1'
    anim_names=[a[0] for a in o1[7]]
    if '攻击' not in anim_names and '特攻' in anim_names:
        a=copy.deepcopy([x for x in o1[7] if x[0]=='特攻'][0]); a[0]='攻击'; a[6]=fresh(); o1[7].append(a)
    if '特攻' not in anim_names and '攻击' in anim_names:
        a=copy.deepcopy([x for x in o1[7] if x[0]=='攻击'][0]); a[0]='特攻'; a[6]=fresh(); o1[7].append(a)
    o2=copy.deepcopy(p3[src]); o2[0]=pet+'背包展示'
    stand=copy.deepcopy([x for x in o2[7] if x[0]=='站立'][0]); stand[6]=fresh()
    o2[7]=[stand]
    o3=copy.deepcopy(p3[obj_tpl_ball]); o3[0]=pet+'亚比球展示'
    av=copy.deepcopy([x for x in p3[obj_avatar][7] if x[0]==pet][0])
    av[0]='动画_1'; av[6]=fresh()
    o3[7]=[av]
    for o in (o1,o2,o3):
        assign_obj_sids(o)
        p3.append(o)
        new_objs[o[0]]=len(p3)-1
    fam.append(new_objs[pet+'_1'])
print('new objs',new_objs,'family members',len(fam))

json.dump(root,open(OUT,'w',encoding='utf-8'),ensure_ascii=False)
print('wrote',OUT,os.path.getsize(OUT))
