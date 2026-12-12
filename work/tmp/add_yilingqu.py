import json, os, shutil, time

SRC = '/workspace/work/tmp/out/data.json'
IMG = '/workspace/work/tmp/pack/assets/www/assets/images/2761000010.webp'
NEW_IMG_PATH = 'assets/images/2761000010.webp'
OBJ_NAME = '王牌风暴已领取标识'
W, H = 84, 36
POS_X, POS_Y = 1042, 133
ROWS = {'圣光修罗': 1, '暗影凯撒': 2, '苍炎战神': 3, '噬月武神': 4, '君焰狼王': 5, '冥焰夜王': 6}

def is_block(x):
    return isinstance(x, list) and len(x) >= 8 and isinstance(x[0], int) and x[1] is None

def cj(b):
    return json.dumps(b[5], ensure_ascii=False)

data = json.load(open(SRC))
P = data['project']
NEW_OBJ_ID = len(P[3])

# ---------- 1. new sprite object ----------
ts = int(time.time() * 1000000)
img_size = os.path.getsize(IMG)
frame = [[NEW_IMG_PATH, img_size, 0, 0, W, H, 1, 0.5, 0.5, [],
          [-0.5, -0.5, 0.5, -0.5, 0.5, 0.5, -0.5, 0.5], 0, 0,
          [-0.5, -0.5, W, W, H]]]
anim = ['动画_1', 15, True, 1, 0, False, ts, frame]
P[3].append([OBJ_NAME, 5, False, [], 0, 0, None, [anim], [], False, False, ts, False, [],
             None, None, None, True])

# ---------- 2. locate case block in 功能界面创建 ----------
def find_block(root, pred):
    if is_block(root):
        if pred(root):
            return root
        for k in root[7]:
            r = find_block(k, pred)
            if r is not None:
                return r
    return None

tgt = None
for g in P[6][119][1]:
    tgt = find_block(g, lambda x: '王牌风暴挑战界面' in cj(x))
    if tgt:
        break
assert tgt, 'case block missing'
create_container = tgt[7][0]          # holds 6 create actions + switch child
switch = create_container[7][0]       # switch(参数1)
cases = switch[7]
assert len(cases) == 6, 'cases=%d' % len(cases)

added = []
for case in cases:
    name = None
    for p in case[5][0][9]:
        if p[0] == 7 and isinstance(p[1], list) and p[1][0] == 2:
            name = p[1][1]
    assert name in ROWS, name
    row = ROWS[name]
    inner = case[7][0]
    assert '-1, 56' in cj(inner), cj(inner)
    t0 = case[4]
    destroy_blk = [0, None, False, None, t0 + 10,
                   [[-1, 56, None, 0, False, False, False, t0 + 10, False, [[4, NEW_OBJ_ID]]]],
                   [],
                   [[0, None, False, None, t0 + 11, [],
                     [[NEW_OBJ_ID, 57, None, t0 + 11, False]], []]]]
    show_blk = [0, None, False, None, t0 + 20,
                [[1794, 50, None, 0, False, False, False, t0 + 20, False,
                  [[0, [0, 3]], [0, [0, row]], [8, 0], [7, [2, '已获得']]]]],
                [],
                [[0, None, False, None, t0 + 21, [],
                  [[-1, 54, None, t0 + 21, False,
                    [[4, NEW_OBJ_ID], [5, [2, '功能界面放置']],
                     [0, [0, POS_X]], [0, [0, POS_Y]]]]], []]]]
    inner[7].append(destroy_blk)
    inner[7].append(show_blk)
    added.append((name, row))

# ---------- 3. destroy tag when challenge interface closed (王牌风暴 sheet) ----------
close_g = None
for g in P[6][132][1]:
    if is_block(g) and '2442, 29' in cj(g):
        close_g = g
        break
assert close_g, 'close handler missing'
t1 = 1797000200000099
close_g[7].append([0, None, False, None, t1,
                   [[-1, 56, None, 0, False, False, False, t1, False, [[4, NEW_OBJ_ID]]]],
                   [],
                   [[0, None, False, None, t1 + 1, [],
                     [[NEW_OBJ_ID, 57, None, t1 + 1, False]], []]]])

# ---------- 4. preload instance ----------
insts = P[5][27][6][0][14]
idx = None
for i, inst in enumerate(insts):
    if isinstance(inst, list) and len(inst) > 5 and inst[2] == 2456:
        idx = i
        break
assert idx is not None, 'preload pattern not found'
entry = json.loads(json.dumps(insts[idx]))
entry[0][3] = W
entry[0][4] = H
entry[2] = NEW_OBJ_ID
insts.insert(idx + 1, entry)

# ---------- write ----------
shutil.copyfile(SRC, '/workspace/work/tmp/out12_data.json')
with open(SRC, 'w', encoding='utf-8') as f:
    json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
print('new object id', NEW_OBJ_ID, 'cases', added)
print('size', os.path.getsize(SRC))
