import json, sys

SRC = '/workspace/work/dl/b307/assets/www/data.json'
DST = '/workspace/work/dl/b308/assets/www/data.json'

o = json.load(open(SRC))
p = o['project']

targets = {2482: 0, 2484: 0, 2441: 0}
for si, s in enumerate(p[6]):
    if not isinstance(s[1], list):
        continue
    for ev in s[1]:
        if not isinstance(ev, list) or len(ev) < 7:
            continue
        c = ev[5]
        if not isinstance(c, list) or not c or not isinstance(c[0], list):
            continue
        tgt, typ = c[0][0], c[0][1]
        if tgt in targets and typ == 29:
            acts = ev[6]
            last = max(a[3] for a in acts if isinstance(a, list) and len(a) > 3)
            acts.append([1786, 57, None, last + 1, False])
            targets[tgt] += 1
            print('sheet', si, s[0], 'close', tgt, 'hide backdrop ->', last + 1)

print(targets)
if any(v != 1 for v in targets.values()):
    raise SystemExit('unexpected match count')

json.dump(o, open(DST, 'w'), ensure_ascii=False, separators=(',', ':'))
print('written', DST)
