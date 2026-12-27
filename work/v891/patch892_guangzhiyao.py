# -*- coding: utf-8 -*-
# 光之耀属性按官网区分：冰罗皇/炎王=光明，龙·圣羽凌风=龙
# 1543 保留一条光明系记录；在凌风相关读取点按需覆盖为龙系
import json, copy, shutil, os

BASE = '/workspace/work/v891'
SRC = os.path.join(BASE, 'data_891.json')
OUT = os.path.join(BASE, 'data_892.json')
root = json.load(open(SRC, encoding='utf-8'))
p = root['project']

# 收集全部动作，按 sid 索引
actions = {}
def walk(ev):
    if not (isinstance(ev, list) and len(ev) >= 5):
        return
    for a in (ev[6] if isinstance(ev[6], list) else []):
        if isinstance(a, list) and len(a) > 5:
            actions[a[3]] = a
    for se in (ev[7] if len(ev) > 7 and isinstance(ev[7], list) else []):
        if isinstance(se, list):
            walk(se)
for si, sh in enumerate(p[6]):
    if isinstance(sh, list) and len(sh) > 1 and isinstance(sh[1], list):
        for e in sh[1]:
            if isinstance(e, list):
                walk(e)

def at(obj, col, row):
    return [20, obj, 42, False, None, [[0, col], row]]

def loopvar(name):
    return [19, 99, [[2, name]]]

def wrap(orig, pet_expr, skill_expr):
    cond = [6, [12, pet_expr, [2, '龙·圣羽凌风']], [12, skill_expr, [2, '光之耀']]]
    return [18, cond, [2, '龙'], orig]

changed = []

# 1) 玩家战斗技能导入 1540 系别列写入
a = actions[1771146111076000]
assert a[0] == 1540 and a[1] == 78
old = a[5][2][1]
pet = at(482, 0, loopvar('玩家方技能配置'))
skill = [23, '本次导入技能']
assert old == at(1543, 2, [20, 1543, 77, False, None]), old
a[5][2][1] = wrap(old, pet, skill)
changed.append(('玩家导入1540系别', 1771146111076000))

# 2) BOSS 战斗技能导入 1561 系别列写入
a = actions[1771221252982000]
assert a[0] == 1561 and a[1] == 78
old = a[5][2][1]
pet = at(481, 0, loopvar('敌方技能配置'))
skill = at(1543, 0, [20, 1543, 77, False, None])
assert old == at(1543, 2, [20, 1543, 77, False, None]), old
a[5][2][1] = wrap(old, pet, skill)
changed.append(('BOSS导入1561系别', 1771221252982000))

# 3) 背包技能展示 CreateNamed
a = actions[1767350214176000]
assert a[0] == -1 and a[1] == 118
old = a[5][0][1]
pet = at(1494, 0, [23, '玩家背包亚比唯一性序号'])
skill = at(1543, 0, [23, '背包技能索引行'])
assert old == at(1543, 2, [23, '背包技能索引行']), old
a[5][0][1] = wrap(old, pet, skill)
changed.append(('背包技能系别展示', 1767350214176000))

# 4) 仓库技能展示 CreateNamed（前缀 concat 内的 1543 列）
a = actions[1776596466334000]
assert a[0] == -1 and a[1] == 118
node = a[5][0][1]
assert node[0] == 10
old = node[1]
pet = at(1494, 0, [23, '仓库选中亚比唯一性序号'])
skill = at(1543, 0, [23, '仓库技能索引行'])
assert old == at(1543, 2, [23, '仓库技能索引行']), old
node[1] = wrap(old, pet, skill)
changed.append(('仓库技能系别展示', 1776596466334000))

# 5) 技能替换界面两处 CreateNamed
for sid, var in ((1767282901202000, '技能名指针'), (1767283672710000, '技能名指针1')):
    a = actions[sid]
    assert a[0] == -1 and a[1] == 118
    old = a[5][0][1]
    pet = at(1494, 0, [23, '玩家背包亚比唯一性序号'])
    skill = at(1543, 0, [23, var])
    assert old == at(1543, 2, [23, var]), old
    a[5][0][1] = wrap(old, pet, skill)
    changed.append(('技能替换系别展示 ' + var, sid))

json.dump(root, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False)
print('changed', len(changed))
for c in changed:
    print(' ', c)
print('wrote', OUT, os.path.getsize(OUT))
