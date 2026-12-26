import json, hashlib

d = json.load(open('data.json', encoding='utf-8'))
layer = d['project'][5][11][6][19]
assert layer[0] == '天启界主厨房', layer[0]
insts = layer[14]
targets = [(i,o) for i,o in enumerate(insts) if isinstance(o,list) and len(o)>2 and o[1] == 2445]
assert len(targets) == 16, len(targets)
DX, DY = 4, 3
old_new = []
for idx,o in targets:
    old = (o[0][0], o[0][1])
    o[0][0] = round(o[0][0] + DX, 2)
    o[0][1] = round(o[0][1] + DY, 2)
    old_new.append((idx, old, (o[0][0], o[0][1])))
for t in old_new:
    print('inst', t[0], 'type', insts[t[0]][2], t[1], '->', t[2])

out = json.dumps(d, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
open('data.json', 'wb').write(out)
print('written', len(out), hashlib.md5(out).hexdigest())
