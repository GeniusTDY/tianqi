#!/usr/bin/env python3
# -*- coding: utf-8 -*-
import json, sys

SRC = '/workspace/work/new790_data.json'
d = json.load(open(SRC, encoding='utf-8'))
p = d['project']
objs = p[3]

def obj_info(i):
    o = objs[i]
    return {'id': i, 'name': o[0], 'plugin': o[1], 'fields': {k: (v if not isinstance(v, (list, dict)) else str(v)[:120]) for k, v in enumerate(o) if k not in (0, 1)}}

for i in [2347, 1275, 1269, 1271, 1268, 1267, 1211, 1210, 1208, 1209, 1509, 934, 935, 1505, 1257]:
    o = objs[i]
    print('=== obj', i, 'name=', o[0], 'plugin=', o[1])
    # print key definition parts: behaviors, instance vars, animations etc
    for k, v in enumerate(o):
        if k in (0, 1):
            continue
        s = json.dumps(v, ensure_ascii=False)
        if len(s) > 1500:
            s = s[:1500] + '...'
        print('  [%d] %s' % (k, s))
