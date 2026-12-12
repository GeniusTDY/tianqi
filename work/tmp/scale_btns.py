import json, os, shutil

SRC = '/workspace/work/tmp/out/data.json'
# 以 397 的产物为基线（当前 out 就是 397）
# 目标：把背包(1780)、仓库(1781) 等比缩小到与治疗(1782) 的可见图形面积一致
#   可见图形(alpha bbox)：背包 58x79 / 仓库 86x77 / 治疗 63x70
#   面积对齐：k = sqrt(治疗面积 / 该项面积)
SIZE = {
    1780: (74.56, 98.11),   # 76x100 * 0.98105
    1781: (84.86, 80.78),   # 104x99 * 0.81594
}

def is_block(x):
    return isinstance(x, list) and len(x) >= 8 and isinstance(x[0], int) and x[1] is None

def cj(b):
    return json.dumps(b[5], ensure_ascii=False)

def find_block(root, pred):
    if is_block(root):
        if pred(root):
            return root
        for k in root[7]:
            r = find_block(k, pred)
            if r is not None:
                return r
    return None

data = json.load(open(SRC))
P = data['project']
tgt = None
for g in P[6][119][1]:
    tgt = find_block(g, lambda x: '王牌风暴挑战界面' in cj(x))
    if tgt:
        break
assert tgt

acts = tgt[7][0][6]
new_acts = []
ts = 1795000000000000
for act in acts:
    new_acts.append(act)
    if isinstance(act, list) and len(act) > 5 and act[0] == -1 and act[1] == 54:
        oid = None
        for prm in act[5]:
            if prm[0] == 4 and prm[1] in SIZE:
                oid = prm[1]
        if oid:
            w, h = SIZE[oid]
            ts += 1
            new_acts.append([oid, 125, None, ts, False,
                             [[0, [0, 1]], [0, [0, w]], [0, [0, 1]], [0, [0, h]]]])
tgt[7][0][6] = new_acts

shutil.copyfile(SRC, '/workspace/work/tmp/out14_data.json')
with open(SRC, 'w', encoding='utf-8') as f:
    json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
print('actions now')
for a in tgt[7][0][6]:
    if isinstance(a, list) and a[1] in (54, 125):
        print('  obj', a[0], 'act', a[1], json.dumps(a[5], ensure_ascii=False))
