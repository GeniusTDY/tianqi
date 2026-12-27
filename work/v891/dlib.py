import json,re,os
DATA=os.environ.get('DATA','/workspace/work/v891/data_890.json')
p=json.load(open(DATA))['project']
s=open('/workspace/work/v891/audit890/assets/www/refTable.js').read()
items=re.findall(r'drama\.(?:plugins_|behaviors\.|system_object\.prototype\.)[\w\.]+',s)
names=[re.sub(r'^drama\.|\.prototype','',x) for x in items]
def oname(i):
    if i==-1: return 'SYS'
    try: return p[3][i][0]+f'({i})'
    except: return str(i)
def rname(r):
    try: return names[r]
    except: return f'ref{r}'
def simp(v):
    if isinstance(v,list):
        if len(v)==2 and v[0]==0 and isinstance(v[1],(int,float)): return str(v[1])
        if len(v)==2 and v[0]==2 and isinstance(v[1],str): return json.dumps(v[1],ensure_ascii=False)
        if len(v)>=2 and v[0]==20 and isinstance(v[1],int):
            base=f"{oname(v[1])}.e{v[2]}"
            if len(v)>5 and v[5]:
                args=','.join(simp(a) for a in v[5]) if isinstance(v[5],list) else simp(v[5])
                return f"{base}({args})"
            return base
        if len(v)>=2 and v[0]==23: return f"var<{v[1]}>"
        if len(v)>=2 and v[0]==19:
            return f"val({simp(v[1])} {simp(v[2])})" if len(v)>2 else f"val({simp(v[1])})"
        return '['+', '.join(simp(x) for x in v)+']'
    return json.dumps(v,ensure_ascii=False)
def get(path):
    e=p[6][path[0]][1][path[1]]
    for k in path[2:]:
        e=e[7][k] if len(e)>7 and isinstance(e[7],list) else None
        if e is None: return None
    return e
def dump(e,ind=0,idx='',maxlen=500):
    if not (isinstance(e,list) and len(e)>=5): return
    print(' '*ind+f"EV{idx} sid={e[4]}")
    for c in (e[5] if len(e)>5 and isinstance(e[5],list) else []):
        if isinstance(c,list) and len(c)>1 and isinstance(c[1],int):
            par=c[9:] if len(c)>9 else c[5:]
            print(' '*(ind+2)+f"C {oname(c[0])}.{rname(c[1])} {simp(par)[:maxlen]}")
    for a in (e[6] if len(e)>6 and isinstance(e[6],list) else []):
        if isinstance(a,list) and len(a)>1 and isinstance(a[1],int):
            par=a[5:] if len(a)>5 else []
            print(' '*(ind+2)+f"A {oname(a[0])}.{rname(a[1])} {simp(par)[:maxlen]}")
    if len(e)>7 and isinstance(e[7],list):
        for i,se in enumerate(e[7]):
            if isinstance(se,list) and len(se)>=5: dump(se,ind+2,idx+f'.{i}',maxlen)
