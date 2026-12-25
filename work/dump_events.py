#!/usr/bin/env python3
# -*- coding: utf-8 -*-
import json

SRC = '/workspace/work/new790_data.json'
d = json.load(open(SRC, encoding='utf-8'))
p = d['project']
objs = p[3]

def esc(x):
    return json.dumps(x, ensure_ascii=False)

def summary(obj_id):
    if obj_id == -1:
        return 'Sys'
    try:
        return objs[obj_id][0]
    except Exception:
        return '?%s' % obj_id

def show_ev(e, ind=0, maxdepth=20):
    pre = '  ' * ind
    # [0, disabled/group标记, False, None, sid, conditions, actions, children]
    conds = e[5] if len(e) > 5 else []
    acts = e[6] if len(e) > 6 else []
    ch = e[7] if len(e) > 7 else []
    print(pre + 'EVENT sid=%s flag=%s' % (e[4], e[1]))
    for c in conds:
        print(pre + '  C obj=%s(%s) cid=%s inv=%s params=%s' % (c[0], summary(c[0]), c[1], c[5], esc(c[9]) if len(c) > 9 else '-'))
    for a in acts:
        print(pre + '  A obj=%s(%s) aid=%s params=%s' % (a[0], summary(a[0]), a[1], esc(a[5]) if len(a) > 5 and a[5] is not None else '-'))
    for c in ch:
        show_ev(c, ind + 1, maxdepth)

sheet104 = p[6][104][1]
print('##### sheet104 name', p[6][104][0], 'events', len(sheet104))
EV3 = sheet104[3]
print('##### sheet104 EV3 raw children count', len(EV3[7]))
for i, c in enumerate(EV3[7]):
    print('\n########## EV3 child %d' % i)
    show_ev(c, 1)

sheet105 = p[6][105][1]
print('\n##### sheet105 name', p[6][105][0], 'events', len(sheet105))
for i, e in enumerate(sheet105):
    print('\n########## EV%d' % i)
    show_ev(e, 1)
