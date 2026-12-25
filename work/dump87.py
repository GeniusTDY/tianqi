import json,sys
d=json.load(open('/workspace/work/new793_data.json'))
p=d['project']
names={}
for i,o in enumerate(p[3]):
    if isinstance(o,list) and o and isinstance(o[0],str): names[i]=o[0]
# 事件条件/动作名映射（尽量从 data 的对象行为/系统动作里不好取，这里直接打印原始+对象名）
def nm(i): return names.get(i,str(i))
def show(ev, ind=0, label=''):
    pad=' '*ind
    if not isinstance(ev,list): return
    c=ev[5] if len(ev)>5 else []
    a=ev[6] if len(ev)>6 else []
    print(f"{pad}{label}EV sid={ev[4] if len(ev)>4 else '?'} conds={len(c or [])} acts={len(a or [])} children={len(ev[7]) if len(ev)>7 and ev[7] else 0}")
    if len(ev)>1 and ev[1]: print(pad+'  comment:',str(ev[1])[:100])
    for cc in (c or []):
        if isinstance(cc,list) and len(cc)>=2:
            pr=json.dumps(cc[9],ensure_ascii=False) if len(cc)>9 and cc[9] else ''
            print(f"{pad}  C {nm(cc[0]) if isinstance(cc[0],int) and cc[0]>=0 else 'System'}#{cc[1]} inv={cc[5]} trig={cc[3]} {pr[:160]}")
    for aa in (a or []):
        if isinstance(aa,list) and len(aa)>=2:
            pr=json.dumps(aa[5],ensure_ascii=False) if len(aa)>5 and aa[5] is not None else ''
            print(f"{pad}  A {nm(aa[0]) if isinstance(aa[0],int) and aa[0]>=0 else 'System'}#{aa[1]} {pr[:200]}")
    for k,ch in enumerate(ev[7] if len(ev)>7 and ev[7] else []):
        show(ch, ind+4, f'#{k} ')
sheet=int(sys.argv[1]) if len(sys.argv)>1 else 87
for idx,ev in enumerate(p[6][sheet][1]):
    print('='*20,'event idx',idx)
    show(ev,2)
