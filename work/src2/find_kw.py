import json, sys

PATH = sys.argv[1]
KW = sys.argv[2]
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

def has_kw(ev):
    s = json.dumps(ev, ensure_ascii=False)
    return KW in s

def show(ev, depth, path):
    conds = ev[5] if isinstance(ev[5], list) else []
    acts = ev[6] if isinstance(ev[6], list) else []
    print('-' * 60)
    print('PATH', path)
    for c in conds:
        if isinstance(c, list) and len(c) > 2:
            print('  C[%s#%s.%s] %s' % (tname(c[0]), c[0], c[1], dec(c[9]) if len(c) > 9 else ''))
    for a in acts:
        if isinstance(a, list) and len(a) > 2:
            print('  A[%s#%s.%s] %s' % (tname(a[0]), a[0], a[1], dec(a[5]) if len(a) > 5 else ''))

def walk(evs, path):
    for idx, e in enumerate(evs):
        if not isinstance(e, list) or len(e) < 7:
            continue
        p = path + '/%d' % idx
        if has_kw(e):
            show(e, 0, p)
            # 继续深入，便于看清叶子
        subs = e[7] if len(e) > 7 and isinstance(e[7], list) else []
        walk(subs, p)

for i, g in enumerate(P[6]):
    if isinstance(g, list) and len(g) > 1 and isinstance(g[1], list):
        walk(g[1], 'EV%d(%s)' % (i, g[0]))
