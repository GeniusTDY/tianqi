#!/usr/bin/env python3
# -*- coding: utf-8 -*-
import json, sys

SRC = '/workspace/work/new790_data.json'
d = json.load(open(SRC, encoding='utf-8'))
p = d['project']
objs = p[3]

def summary(oid):
    if oid == -1:
        return 'Sys'
    if 0 <= oid < len(objs):
        return objs[oid][0]
    return '?%s' % oid

def esc(x):
    return json.dumps(x, ensure_ascii=False)

def show_ev(e, ind=0, targets=None):
    if not isinstance(e, list) or len(e) < 7:
        print('  ' * ind + '(non-event %s)' % esc(e)[:100])
        return
    pre = '  ' * ind
    conds = e[5] if isinstance(e[5], list) else []
    acts = e[6] if isinstance(e[6], list) else []
    ch = e[7] if len(e) > 7 and isinstance(e[7], list) else []
    print(pre + 'EVENT sid=%s flag=%s' % (e[4], e[1]))
    for c in conds:
        if isinstance(c, list):
            print(pre + '  C obj=%s(%s) cid=%s inv=%s params=%s' % (c[0], summary(c[0]), c[1], c[5] if len(c) > 5 else '-', esc(c[9]) if len(c) > 9 else '-'))
    for a in acts:
        if isinstance(a, list):
            print(pre + '  A obj=%s(%s) aid=%s params=%s' % (a[0], summary(a[0]), a[1], esc(a[5]) if len(a) > 5 and a[5] is not None else '-'))
    for c in ch:
        show_ev(c, ind + 1, targets)

sheet = int(sys.argv[1])
ev_ids = [int(x) for x in sys.argv[2:]]
for i in ev_ids:
    print('\n########## sheet%d EV%d' % (sheet, i))
    show_ev(p[6][sheet][1][i], 1)
