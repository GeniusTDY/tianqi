import json, sys

PATH = sys.argv[1]
EVI = int(sys.argv[2])
IDX = int(sys.argv[3])
MAXD = int(sys.argv[4]) if len(sys.argv) > 4 else 99

d = json.load(open(PATH, encoding='utf-8'))
P = d['project']
types = P[3]

def tname(i):
    try:
        t = types[i]
        return t[0] if isinstance(t, list) else '?'
    except Exception:
        return '?[%s]' % i

def dec(p):
    if not isinstance(p, list) or not p:
        return repr(p)[:60]
    k = p[0]
    if k == 2: return '"%s"' % p[1]
    if k == 0: return str(p[1])
    if k == 23: return 'G:' + str(p[1])
    if k == 11: return 'V:' + str(p[1])
    if k == 21:
        return '%s#%s.expr%s' % (tname(p[1]), p[1], p[4] if len(p) > 4 else '?')
    if k in (7, 1, 19, 24, 25, 26):
        inner = p[-1] if isinstance(p[-1], list) else None
        if isinstance(inner, list):
            return '(' + ', '.join(dec(x) for x in inner if isinstance(x, list)) + ')'
    return repr(p)[:100]

def pad(n): return '  ' * n

def dump(ev, depth):
    if not isinstance(ev, list) or len(ev) < 7:
        return
    conds = ev[5] if isinstance(ev[5], list) else []
    acts = ev[6] if isinstance(ev[6], list) else []
    subs = ev[7] if len(ev) > 7 and isinstance(ev[7], list) else []
    if conds:
        print(pad(depth) + 'IF')
        for c in conds:
            if isinstance(c, list) and len(c) > 9:
                print(pad(depth+1) + 'c: %s#%s cond=%s %s' % (tname(c[0]), c[0], c[1], dec(c[9])))
    for a in acts:
        if isinstance(a, list) and len(a) > 5:
            print(pad(depth) + 'a: %s#%s act=%s %s' % (tname(a[0]), a[0], a[1], dec(a[5])))
    if subs and depth < MAXD:
        print(pad(depth) + '{')
        for s in subs:
            dump(s, depth + 1)
        print(pad(depth) + '}')
    elif subs:
        print(pad(depth) + '{%d subevents...}' % len(subs))

g = P[6][EVI]
print('EVENT GROUP', g[0])
dump(g[1][IDX], 0)
