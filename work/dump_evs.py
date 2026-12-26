import sys,json
from insp import *
out=[]
for sid in map(int,sys.argv[2:]):
    r=find_sid(sid)
    out.append('\n'+'='*20+f' {sid} len {len(r)}')
    for si,e,d in r:
        out.append(f'sheet {si} {P[6][si][0]} depth {d} len {len(e)}')
        out.append(json.dumps(e,ensure_ascii=False,indent=1))
open(sys.argv[1],'w').write('\n'.join(out))
print('done',sys.argv[1])
