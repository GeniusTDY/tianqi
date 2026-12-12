import json, os, shutil, time

SRC = '/workspace/work/tmp/out/data.json'
BASE = '/workspace/work/tmp/out12_data.json'      # v3.11.393 clean baseline
IMG = '/workspace/work/tmp/pack/assets/www/assets/images/144028915.png'
NEW_IMG_PATH = 'assets/images/144028915.png'
OBJ_NAME = '王牌风暴已领取标识'
W, H = 90, 39
POS_X, POS_Y = 1040, 135
ROWS = {'圣光修罗': 1, '暗影凯撒': 2, '苍炎战神': 3, '噬月武神': 4, '君焰狼王': 5, '冥焰夜王': 6}
BTN_X = {1780: 1000, 1781: 1070, 1782: 1150}   # 还原成原版/线上基线的位置

def is_block(x):
    return isinstance(x, list) and len(x) >= 8 and isinstance(x[0], int) and x[1] is None

def cj(b):
    return json.dumps(b[5], ensure_ascii=False)

data = json.load(open(BASE))
P = data['project']
NEW_OBJ_ID = len(P[3])

# ---------- 1. 新标签对象（0.8 原图 90x39） ----------
ts = int(time.time() * 1000000)
img_size = os.path.getsize(IMG)
frame = [[NEW_IMG_PATH, img_size, 0, 0, W, H, 1, 0.5, 0.5, [],
          [-0.5, -0.5, 0.5, -0.5, 0.5, 0.5, -0.5, 0.5], 0, 0,
          [-0.5, -0.5, W, W, H]]]
anim = ['动画_1', 15, True, 1, 0, False, ts, frame]
P[3].append([OBJ_NAME, 5, False, [], 0, 0, None, [anim], [], False, False, ts, False, [],
             None, None, None, True])

# ---------- 2. 定位「王牌风暴挑战界面」case 块 ----------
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
create_container = tgt[7][0]

# 2.1 还原右下角三个按钮的坐标
fixed = []
for act in create_container[6]:
    if isinstance(act, list) and len(act) > 5 and act[0] == -1 and act[1] == 54:
        params = act[5]
        oid = None
        for prm in params:
            if prm[0] == 4 and prm[1] in BTN_X:
                oid = prm[1]
        if oid:
            for q in params:
                if q[0] == 0 and isinstance(q[1], list) and q[1][0] == 0:
                    q[1] = [0, float(BTN_X[oid])]
                    break
            fixed.append((oid, BTN_X[oid]))

switch = create_container[7][0]
cases = switch[7]
assert len(cases) == 6, len(cases)

added = []
for case in cases:
    name = None
    for p in case[5][0][9]:
        if p[0] == 7 and isinstance(p[1], list) and p[1][0] == 2:
            name = p[1][1]
    assert name in ROWS, name
    row = ROWS[name]
    inner = case[7][0]
    assert '-1, 56' in cj(inner)
    t0 = case[4]

    # a) 先销毁上次残留的标签
    destroy_blk = [0, None, False, None, t0 + 10,
                   [[-1, 56, None, 0, False, False, False, t0 + 10, False, [[4, NEW_OBJ_ID]]]],
                   [],
                   [[0, None, False, None, t0 + 11, [],
                     [[NEW_OBJ_ID, 57, None, t0 + 11, False]], []]]]
    # b) 创建标签（和 0.8 一样每次进界面都创建）
    inner[6].append([-1, 54, None, t0 + 12, False,
                     [[4, NEW_OBJ_ID], [5, [2, '功能界面放置']],
                      [0, [0, POS_X]], [0, [0, POS_Y]]]])
    # c) 只有明确「未通过」的 BOSS 才隐藏，避免误显示
    hide_blk = [0, None, False, None, t0 + 20,
                [[1794, 50, None, 0, False, False, False, t0 + 20, False,
                  [[0, [0, 2]], [0, [0, row]], [8, 0], [7, [2, '未通过']]]]],
                [],
                [[0, None, False, None, t0 + 21, [],
                  [[NEW_OBJ_ID, 81, None, t0 + 21, False, [[3, 0]]]], []]]]
    case[7].insert(0, destroy_blk)
    case[7].append(hide_blk)
    added.append((name, row))

# ---------- 3. 关闭挑战界面时销毁标签 ----------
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

shutil.copyfile(SRC, '/workspace/work/tmp/out13_data.json')
with open(SRC, 'w', encoding='utf-8') as f:
    json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
print('btn restored', fixed)
print('tag rows', added, 'obj', NEW_OBJ_ID)
print('size', os.path.getsize(SRC))
