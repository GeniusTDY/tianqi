import json,hashlib,traceback
d=json.load(open('data.json')); p=d[list(d.keys())[0]]
fr1486=p[3][1486][7][0][7][0]
assert [q[0] for q in fr1486[9]]==['绑定点','绑定点_1']
fr1486[9].append(['居中',0.5,0.5])
fr934=p[3][934][7][0][7][0]
assert fr934[9][0][0]=='绑定点'
fr934[9][0][1]=0.5; fr934[9][0][2]=0.5
sheet=p[6][104]
changed=[]
def walk(x):
    if isinstance(x,list):
        if len(x)==6 and x[0]==-1 and x[1]==54 and all(isinstance(y,list) for y in x[5]):
            tgt=None
            for q in x[5]:
                if isinstance(q,list) and len(q)==2 and q[0]==4: tgt=q[1]
            if tgt in (1488,1489):
                n=0
                for q in x[5]:
                    if isinstance(q,list) and len(q)==2 and q[0]==0 and isinstance(q[1],list) and len(q[1])>=6 and q[1][0]==20 and q[1][1]==1486 and q[1][2] in (119,120):
                        assert q[1][5]==[[0,1]]
                        q[1][5]=[[0,3]]; n+=1
                assert n==2, n
                changed.append((tgt,x[3]))
        for y in x:
            if isinstance(y,list): walk(y)
walk(sheet)
print('changed',changed)
assert len(changed)==3
cond=sheet[1][3][7][3][5][2]
print('cond uid',cond[7])
trio=cond[9]
assert trio[1]==[8,3] and trio[2]==[7,[0,0]] and trio[0][0]==7
old_expr=trio[0][1]
assert old_expr[0]==11 and len(old_expr)==3
mousex=[20,2,108,False,None]; mousey=[20,2,109,False,None]
p3x=[20,1486,119,False,None,[[0,3]]]; p3y=[20,1486,120,False,None,[[0,3]]]
trio[0][1]=[10,
    [15,[19,182,[[5,mousex,p3x]]],[0,30]],
    [15,[19,182,[[5,mousey,p3y]]],[0,36]]]
txt=json.dumps(d,ensure_ascii=False,separators=(',',':'))
open('data_new.json','w',encoding='utf-8').write(txt)
print('bytes',len(txt.encode()),'md5',hashlib.md5(txt.encode()).hexdigest())
print('new cond:',json.dumps(cond,ensure_ascii=False))
print('1486 pts:',fr1486[9])
print('934 pts:',fr934[9])
