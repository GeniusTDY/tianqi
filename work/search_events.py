#!/usr/bin/env python3
# -*- coding: utf-8 -*-
import json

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

def walk(e, sheet, evi, path, hits, targets):
    if not isinstance(e, list) or len(e) < 7:
        return
    conds = e[5] if isinstance(e[5], list) else []
    acts = e[6] if isinstance(e[6], list) else []
    found = False
    for c in conds:
        if isinstance(c, list) and c and c[0] in targets:
            found = True
    for a in acts:
        if isinstance(a, list) and a and a[0] in targets:
            found = True
    if found:
        hits.append((sheet, evi, path))
    ch = e[7] if len(e) > 7 and isinstance(e[7], list) else []
    for i, c in enumerate(ch):
        walk(c, sheet, evi, path + [i], hits, targets)

targets = {2347, 1268, 1267, 1275, 1269, 1271, 1211, 1509, 934, 1208, 1209, 1210, 935, 1505, 1257}
for si, sh in enumerate(p[6]):
    if not isinstance(sh, list) or len(sh) < 2:
        continue
    evs = sh[1]
    if not isinstance(evs, list):
        continue
    hits = []
    for ei, e in enumerate(evs):
        walk(e, si, ei, [ei], hits, targets)
    if hits:
        print('sheet %d %s: %d hits: %s' % (si, sh[0], len(hits), hits[:60]))
