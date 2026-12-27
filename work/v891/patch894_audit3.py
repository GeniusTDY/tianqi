# -*- coding: utf-8 -*-
# 第三轮技能代码审计修复
# 读取 data_893.json -> 输出 data_894.json
import json, os

BASE = '/workspace/work/v891'
SRC = os.path.join(BASE, 'data_893.json')
OUT = os.path.join(BASE, 'data_894.json')
root = json.load(open(SRC, encoding='utf-8'))
p = root['project']

def find_event(sid):
    res = []
    def w(x):
        if isinstance(x, list):
            if len(x) >= 5 and isinstance(x[4], int) and x[4] == sid:
                res.append(x)
                return True
            for v in x:
                if isinstance(v, list) and w(v):
                    return True
        return False
    w(p[6])
    return res[0] if res else None

def find_parent(target):
    res = []
    def w(x):
        if isinstance(x, list):
            if len(x) > 7 and isinstance(x[7], list):
                for se in x[7]:
                    if isinstance(se, list) and len(se) > 4 and se[4] == target:
                        res.append(x)
            for v in x:
                if isinstance(v, list):
                    w(v)
    w(p[6])
    return res[0] if res else None

changed = []

# 1) 龙流破碎：移除错误的“攻击次数=自身异常状态数”以及 BOSS 多段单次伤害=120 残留
for sid, desc in (
    (1924000000001268, '龙流破碎 错误攻击次数分支'),
    (1924000000001276, '龙流破碎 BOSS多段单次120残留'),
):
    ev = find_event(sid)
    assert ev is not None, sid
    par = find_parent(sid)
    assert par is not None, sid
    before = len(par[7])
    par[7] = [se for se in par[7]
              if not (isinstance(se, list) and len(se) > 4 and se[4] == sid)]
    assert len(par[7]) == before - 1, (sid, before, len(par[7]))
    changed.append((desc, sid, par[4]))

# 2) 红莲双击：属性提升保留效果结算方式=2（多段表现记录）
sw = find_event(1790341283913452)
assert sw is not None
case441 = sw[7][441]
def walk_calls(ev, out, fname):
    if not (isinstance(ev, list) and len(ev) >= 5):
        return
    for a in (ev[6] if isinstance(ev[6], list) else []):
        if isinstance(a, list) and len(a) > 5 and a[0] == 30 and a[1] == 30 and isinstance(a[5], list):
            try:
                if a[5][0][1][1] == fname:
                    out.append(a)
            except Exception:
                pass
    for se in (ev[7] if len(ev) > 7 and isinstance(ev[7], list) else []):
        if isinstance(se, list):
            walk_calls(se, out, fname)
found = []
walk_calls(case441, found, '属性提升')
assert len(found) == 1, len(found)
a = found[0]
args = a[5][1]
assert args[0] == 13 and len(args) == 11, len(args)
# 原最后参数为 mode==0?0:1
assert args[-1][1] == [18, [12, [23, '效果结算方式'], [0, 0]], [0, 0], [0, 1]], args[-1]
mode = [18, [12, [23, '效果结算方式'], [0, 0]], [0, 0],
        [18, [12, [23, '效果结算方式'], [0, 2]], [0, 2], [0, 1]]]
args[-1][1] = mode
changed.append(('红莲双击 属性提升保留mode2', a[3]))

# 3) 木马下载器：BOSS 对玩家时按玩家是否已行动选择最后使用技能
case460 = sw[7][460]
found = []
walk_calls(case460, found, '扣除单项PP值')
assert len(found) == 1, len(found)
a = found[0]
args = a[5][1]
assert args[0] == 13 and len(args) == 5, len(args)
target_expr = [18, [12, [23, '效果使用者'], [2, '玩家']], [2, 'BOSS'], [2, '玩家']]
assert args[3][1] == [18,
                      [12, target_expr, [2, 'BOSS']],
                      [23, 'BOSS本回合技能序号'],
                      [23, '我方上回合技能序号']], args[3]
last_used = [18,
             [6, [12, [23, '我方操作状态'], [2, '已行动']],
              [16, [23, '我方本回合技能序号'], [0, 0]]],
             [23, '我方本回合技能序号'],
             [23, '我方上回合技能序号']]
args[3][1] = [18, [12, target_expr, [2, 'BOSS']], [23, 'BOSS本回合技能序号'], last_used]
changed.append(('木马下载器 最后使用技能选择', a[3]))

json.dump(root, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False)
print('changed:', len(changed))
for x in changed:
    print(' ', x)
print('wrote', OUT, os.path.getsize(OUT))
