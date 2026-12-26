import json, hashlib

d = json.load(open('data.json', encoding='utf-8'))
layer = d['project'][5][11][6][19]
assert layer[0] == '天启界主厨房'
insts = layer[14]

# 序号 -> 旧槽位坐标
slot_old = {}
for o in insts:
    if isinstance(o,list) and len(o)>2 and o[1] == 2470 and isinstance(o[3],list) and o[3]:
        n = o[3][0][0]
        if 3 <= n <= 16:
            assert n not in slot_old
            slot_old[n] = (o[0][0], o[0][1])
assert len(slot_old) == 14, slot_old

# 目标：7列×2行（序号3..9 第一行，10..16 第二行）
def target(n):
    if 3 <= n <= 9:
        return (160 + 80*(n-3), 430)
    return (160 + 80*(n-10), 510)

# 图标类型 -> 序号
icon_type = {2417:3, 2425:4, 2424:5, 2419:6, 2420:7, 2418:8, 2423:9, 2422:10,
             2428:11, 2430:12, 2427:13, 2431:14, 2416:15, 2429:16}
# 数量文本实例 -> 序号
text_inst = {23882:3, 23883:11, 23884:4, 23885:12, 23886:5, 23887:13, 23888:6,
             23889:14, 23890:7, 23891:15, 23892:8, 23893:16, 23894:9, 23895:10}

moved = []
cnt = {'slot':0, 'icon':0, 'text':0}
for o in insts:
    if not isinstance(o,list) or len(o)<3: continue
    uid, iid = o[1], o[2]
    n = None; kind = None
    if uid == 2470 and isinstance(o[3],list) and o[3] and 3 <= o[3][0][0] <= 16:
        n = o[3][0][0]; kind = 'slot'
    elif uid in icon_type:
        n = icon_type[uid]; kind = 'icon'
    elif uid == 2445 and iid in text_inst:
        n = text_inst[iid]; kind = 'text'
    if n is None: continue
    old = (o[0][0], o[0][1])
    if kind == 'slot':
        nx, ny = target(n)
    else:
        sx, sy = target(n); ox, oy = slot_old[n]
        nx, ny = old[0] + (sx - ox), old[1] + (sy - oy)
    if (nx, ny) != old:
        o[0][0] = nx; o[0][1] = ny
        moved.append((kind, iid, n, old, (nx, ny)))
    cnt[kind] += 1
assert cnt == {'slot':14, 'icon':14, 'text':14}, cnt
print('moved', len(moved))
for m in moved: print(m)

out = json.dumps(d, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
open('data.json','wb').write(out)
print('written', len(out), hashlib.md5(out).hexdigest())
