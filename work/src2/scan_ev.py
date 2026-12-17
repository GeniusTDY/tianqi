import json, sys

PATH = sys.argv[1]
KW = sys.argv[2:]

d = json.load(open(PATH, encoding='utf-8'))
P = d['project']
types = P[3]

def tname(i):
    try:
        t = types[i]
        return t[0] if isinstance(t, list) else '?'
    except Exception:
        return '?'

def flat(p, out):
    if isinstance(p, str):
        out.append(p)
    elif isinstance(p, list):
        for x in p:
            flat(x, out)

def dec(p):
    if not isinstance(p, list) or not p:
        return repr(p)
    k = p[0]
    if k == 2: return '"%s"' % p[1]
    if k == 0: return str(p[1])
    if k == 23: return 'G:' + str(p[1])
    if k == 11: return 'V:' + str(p[1])
    if k == 21:
        return '%s.expr%s' % (tname(p[1]), p[4] if len(p) > 4 else '?')
    if k in (7, 1, 19, 24, 25, 26):
        inner = p[-1] if isinstance(p[-1], list) else None
        if isinstance(inner, list):
            return '(' + ', '.join(dec(x) for x in inner if isinstance(x, list)) + ')'
    return repr(p)[:100]

def hit(ev):
    ss = []
    flat(ev, ss)
    for s in ss:
        if isinstance(s, str):
            for k in KW:
                if k in s:
                    return True
    return False

def walk(evs, path, depth=0):
    for idx, e in enumerate(evs):
        if not isinstance(e, list) or len(e) < 7:
            continue
        conds = e[5] if isinstance(e[5], list) else []
        acts = e[6] if isinstance(e[6], list) else []
        subs = e[7] if len(e) > 7 and isinstance(e[7], list) else []
        if hit(e):
            print('=' * 72)
            print('PATH', path + '/%d' % idx, 'depth', depth)
            for c in conds:
                if isinstance(c, list) and len(c) > 9:
                    print('  C[%s#%s.%s] %s' % (tname(c[0]), c[0], c[1], dec(c[9])))
            for a in acts:
                if isinstance(a, list) and len(a) > 5:
                    print('  A[%s#%s.%s] %s' % (tname(a[0]), a[0], a[1], dec(a[5])))
        walk(subs, path + '/%d' % idx, depth + 1)

for i, g in enumerate(P[6]):
    if isinstance(g, list) and len(g) > 1:
        walk(g[1:], 'EV%d(%s)' % (i, g[0]))
