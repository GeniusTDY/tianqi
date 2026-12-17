import json, sys

PATH = sys.argv[1]
OBJ = int(sys.argv[2])          # 目标对象 uid
MODE = sys.argv[3] if len(sys.argv) > 3 else 'cond'   # cond=按条件对象匹配, act=按动作对象匹配

d = json.load(open(PATH, encoding='utf-8'))
P = d['project']
types = P[3]

def tname(i):
    try:
        t = types[i]
        return t[0] if isinstance(t, list) else '?'
    except Exception:
        return '?'

def dec(p):
    if not isinstance(p, list) or not p:
        return repr(p)
    k = p[0]
    if k == 2: return '"%s"' % p[1]
    if k == 0: return str(p[1])
    if k == 23: return 'G:' + str(p[1])
    if k == 11: return 'V:' + str(p[1])
    if k == 21:
        return '%s.expr%d' % (tname(p[1]), p[4] if len(p) > 4 else -1)
    if k in (7, 1, 19, 24, 25, 26):
        inner = p[-1] if isinstance(p[-1], list) else p[1:]
        if isinstance(inner, list):
            return '(' + ', '.join(dec(x) for x in inner if isinstance(x, list)) + ')'
    return repr(p)[:80]

def walk(evs, depth, path, out):
    for idx, e in enumerate(evs):
        if not isinstance(e, list) or len(e) < 7:
            continue
        ts = e[4]
        conds = e[5] if isinstance(e[5], list) else []
        acts = e[6] if isinstance(e[6], list) else []
        hit = False
        desc = []
        for c in conds:
            if isinstance(c, list) and len(c) > 9 and c[0] == OBJ:
                hit = True
            desc.append('C[%s.%s]%s' % (tname(c[0]) if isinstance(c, list) and c else '?',
                                        c[1] if isinstance(c, list) and len(c) > 1 else '?',
                                        dec(c[9]) if isinstance(c, list) and len(c) > 9 else ''))
        if MODE == 'act':
            for a in acts:
                if isinstance(a, list) and len(a) > 5 and a[0] == OBJ:
                    hit = True
        if hit:
            print('=' * 70)
            print('PATH', path)
            print('BLOCK ts=%s' % ts)
            for x in desc:
                print('  ', x)
            for a in acts:
                if isinstance(a, list) and len(a) > 5:
                    print('  A[%s.%s] %s' % (tname(a[0]), a[1], dec(a[5])))
                elif isinstance(a, list):
                    print('  A?', repr(a)[:60])
            subs = e[7] if len(e) > 7 else []
            walk(subs if isinstance(subs, list) else [], depth + 1, path + '/%d' % idx, out)
        else:
            subs = e[7] if len(e) > 7 else []
            walk(subs if isinstance(subs, list) else [], depth + 1, path + '/%d' % idx, out)

for i, group in enumerate(P[6]):
    if not isinstance(group, list) or len(group) < 2:
        continue
    walk(group[1:], 0, 'EV%d(%s)' % (i, group[0]), None)
