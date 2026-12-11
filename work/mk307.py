import json, copy, sys

SRC = '/workspace/work/dl/b306/assets/www/data.json'
DST = sys.argv[1] if len(sys.argv) > 1 else '/workspace/work/dl/b307/assets/www/data.json'

o = json.load(open(SRC))
p = o['project']
els = p[3]
bank = p[40][6][0][14]

# 1) 关闭按钮去掉“按钮”文字占位（与其它正常关闭按钮一致的属性）
for eid in (2482, 2483, 2484):
    hit = 0
    for inst in bank:
        if isinstance(inst, list) and len(inst) > 5 and isinstance(inst[1], int) and inst[1] == eid:
            props = inst[5]
            props[1] = ''
            if len(props) > 7:
                props[7] = 'none'
            hit += 1
    print('bank props fixed', eid, hit)

# 2) 动作构造
def act(target, method, ts, params=None):
    a = [target, method, None, ts, False]
    if params is not None:
        a.append(params)
    return a

SHOP_SPRITES = [959, 962, 974, 975, 981, 1788, 1789, 1790]
SHOP_TEXTS = [2479, 2480, 2481]
SHOP_BUTTONS = [2403]

def shop_close_actions(ts, restore_count=False, start=1):
    acts = []
    n = start
    def add(a):
        nonlocal n
        acts.append(a)
        n += 1
    add(act(2478, 57, ts + n))
    for t in SHOP_TEXTS:
        add(act(t, 60, ts + n))
    for b in SHOP_BUTTONS:
        add(act(b, 58, ts + n))
    add(act(984, 57, ts + n))
    add(act(2483, 58, ts + n))
    for s in SHOP_SPRITES:
        add(act(s, 57, ts + n))
    add(act(2402, 60, ts + n))
    if restore_count:
        # 重新创建挑战之路的勋章数量文本，并把数值写回（新建实例会被后续动作选中）
        add(act(-1, 54, ts + n, [[4, 2402], [5, [2, '功能界面放置']], [0, [0, 1100]], [0, [0, 610]]]))
        add(act(2402, 44, ts + n, [[7, [20, 909, 42, False, None, [[0, 1], [20, 909, 77, False, None]]]]]))
    return acts

changed = 0
for si, s in enumerate(p[6]):
    if not isinstance(s[1], list):
        continue
    for ev in s[1]:
        if not isinstance(ev, list) or len(ev) < 7:
            continue
        cond = ev[5]
        if not isinstance(cond, list) or not cond:
            continue
        c0 = cond[0]
        if not isinstance(c0, list) or len(c0) < 2:
            continue
        target = c0[0]
        if target == 2482 and c0[1] == 29:
            base = ev[4]
            challenge = [
                act(2402, 60, base + 1), act(2401, 58, base + 2),
                act(2395, 58, base + 3), act(2397, 58, base + 4), act(2398, 58, base + 5),
                act(2396, 58, base + 6), act(2399, 58, base + 7), act(2400, 58, base + 8),
                act(2394, 57, base + 9), act(2482, 58, base + 10),
            ]
            shop = shop_close_actions(base, restore_count=False, start=11)
            ev[6] = challenge + shop
            changed += 1
            print('patched 2482 event in sheet', si, s[0], 'acts', len(ev[6]))
        elif target == 2483 and c0[1] == 29:
            base = ev[4]
            ev[6] = shop_close_actions(base, restore_count=True, start=1)
            changed += 1
            print('patched 2483 event in sheet', si, s[0], 'acts', len(ev[6]))

print('changed events', changed)
if changed != 2:
    raise SystemExit('expected 2 events patched, got %d' % changed)

json.dump(o, open(DST, 'w'), ensure_ascii=False, separators=(',', ':'))
print('written', DST)
