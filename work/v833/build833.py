import json, hashlib, zipfile, os

d = json.load(open('data.json', encoding='utf-8'))
layer = d['project'][5][11][6][19]
insts = layer[14]

slots = {}
texts = {}
for o in insts:
    if not isinstance(o, list) or len(o) < 3: continue
    if o[1] == 2470 and isinstance(o[3], list) and o[3]:
        slots[o[3][0][0]] = o
    elif o[1] == 2445 and isinstance(o[3], list) and o[3]:
        texts[o[3][0][0]] = o
assert set(texts) == set(range(1, 17)), sorted(texts)
assert len(slots) == 20

# 预期槽位网格（序号1/2 顶部必选；3..9 第一行；10..16 第二行）
def exp_slot(n):
    if n == 1: return (160, 290)
    if n == 2: return (250, 290)
    if 3 <= n <= 9: return (160 + 80*(n-3), 430)
    return (160 + 80*(n-10), 510)

moved = []
for n in range(1, 17):
    s = slots[n]; t = texts[n]
    sx, sy = s[0][0], s[0][1]
    ex, ey = exp_slot(n)
    assert (sx, sy) == (ex, ey), (n, sx, sy, ex, ey)
    nx, ny = sx + 17, sy + 27
    old = (t[0][0], t[0][1], t[5][18])
    t[0][0] = nx; t[0][1] = ny
    t[5][18] = 2   # 水平右对齐：数字右边缘固定贴角，位数变化不往右越界
    moved.append((n, old, (nx, ny, 2)))

out = json.dumps(d, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
open('data.json', 'wb').write(out)
print('written', len(out), hashlib.md5(out).hexdigest())
for m in moved: print(m)
