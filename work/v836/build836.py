import json, hashlib, zipfile, os

d = json.load(open('data.json', encoding='utf-8'))
lay = d['project'][5][9]
assert lay[0] == '战斗星域', lay[0]
l = lay[6][18]
assert l[0] == '学习力战场', l[0]
insts = [o for o in l[14] if isinstance(o, list) and len(o) > 2]
assert len(insts) == 8, len(insts)
p3 = d['project'][3]
for o in insts:
    old = o[0][1]
    o[0][1] = old - 20
    print('moved', p3[o[1]][0], 'iid', o[2], 'y', old, '->', o[0][1])

out = json.dumps(d, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
open('data.json', 'wb').write(out)
print('written', len(out), hashlib.md5(out).hexdigest())
