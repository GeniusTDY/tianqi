import json,sys
P=json.load(open('cur826/assets/www/data.json'))['project']

def walk(evs, fn, depth=0):
    for e in evs:
        if not isinstance(e,list) or len(e) not in (7,8) or not isinstance(e[5],list): continue
        fn(e,depth)
        if len(e)>7 and isinstance(e[7],list):
            walk(e[7],fn,depth+1)

def find_sid(sid, sheets=None):
    res=[]
    idxs = sheets if sheets is not None else range(len(P[6]))
    for si in idxs:
        evs=P[6][si][1]
        def cb(e,d):
            if e[4]==sid: res.append((si,e,d))
        walk(evs,cb)
    return res

def find_name(name, sheets=None):
    res=[]
    idxs = sheets if sheets is not None else range(len(P[6]))
    for si in idxs:
        evs=P[6][si][1]
        def cb(e,d):
            if e[1]==name or (isinstance(e[1],list) and name in str(e[1])): res.append((si,e,d))
        walk(evs,cb)
    return res

def dump(e, depth=0, maxd=5, show_cond=True):
    ind='  '*depth
    print(f"{ind}[{depth}] sid={e[4]} name={e[1]!r} dis={e[2]} ncond={len(e[5])} nact={len(e[6])}")
    if show_cond:
        for c in e[5]: print(f"{ind}  C: {c}")
        for a in e[6]: print(f"{ind}  A: {a}")
    if depth<maxd and len(e)>7 and isinstance(e[7],list):
        for c in e[7]:
            if isinstance(c,list) and len(c) in (7,8) and isinstance(c[5],list): dump(c,depth+1,maxd,show_cond)

def show_event(si, sid_or_idx, maxd=4):
    if isinstance(sid_or_idx,int) and sid_or_idx < len(P[6][si][1]) and P[6][si][1][sid_or_idx][4]==sid_or_idx:
        pass
    r=find_sid(sid_or_idx,[si])
    for si2,e,d in r:
        dump(e,0,maxd)
        return e
    print('not found',sid_or_idx)

if __name__=='__main__':
    mode=sys.argv[1]
    if mode=='sid':
        sid=int(sys.argv[2]); md=int(sys.argv[3]) if len(sys.argv)>3 else 4
        for si,e,d in find_sid(sid):
            print('=== sheet',si,P[6][si][0],'depth',d)
            dump(e,0,md); break
    elif mode=='name':
        nm=sys.argv[2]; md=int(sys.argv[3]) if len(sys.argv)>3 else 3
        for si,e,d in find_name(nm):
            print('=== sheet',si,P[6][si][0],'depth',d,'sid',e[4],e[1])
            dump(e,0,md)
