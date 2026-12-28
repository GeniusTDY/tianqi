# -*- coding: utf-8 -*-
"""v3.11.924：背包里治疗亚比 / 分配经验后不再强制跳回「道具」页签。

根因：sheet 118「交互界面系统」里 成功界面确定.OnClicked（sid 1766317672983000）与
错误界面确定.OnClicked（sid 1777180475391000）都是无条件 CALL 亚比背包面板设置('道具界面')。
而「成功通用 / 错误通用」弹窗同时被 治疗亚比（sheet 104 未满状态/满状态/晶币不足500）、
获得经验（sheet 109 升级成功/满级）、学习力（sheet 110）复用；玩家在「信息界面」/「综合界面」
等非道具页点治疗或分配经验，点确定后就被硬切到道具页。

修复：
1) 新增全局字符串变量「背包当前页面」（默认 '信息界面'），uid 1796009240000001。
2) sheet 104 函数「亚比背包面板设置」(sid 1765429077813000) 最前面插入
   SetVar 背包当前页面 = 动作组.Param(0)，记录每次切页/刷新时的页面名。
3) 上述两个弹窗确定按钮的 CALL 参数由 '道具界面' 常量改为 var[背包当前页面]，
   点确定后按玩家当前所在页面刷新，不再跳页。
"""
import json

SRC = 'data_923.json'
DST = 'data_924.json'

VAR_NAME = '背包当前页面'
VAR_DEFAULT = '信息界面'
UID_VAR = 1796009240000001
UID_SETVAR = 1796009240000002

FUNC_SID = 1765429077813000
DIALOG_SIDS = (1766317672983000, 1777180475391000)


def main():
    data = json.load(open(SRC, encoding='utf-8'))
    p = data['project']

    # 0) 唯一性检查
    assert not any(v[1] == VAR_NAME for v in p[6][129][1]), 'var exists'
    raw = json.dumps(p, ensure_ascii=False)
    for uid in (UID_VAR, UID_SETVAR):
        assert str(uid) not in raw, uid

    # 1) 新增全局变量（格式与既有字符串变量一致：type 1）
    p[6][129][1].append([1, VAR_NAME, 1, VAR_DEFAULT, False, False, UID_VAR, False, False])

    # 2) 「亚比背包面板设置」开头记录当前页面 = Param(0)
    sh104 = [s for s in p[6] if isinstance(s, list) and len(s) > 1 and s[0] == '亚比背包系统'][0]
    groups = [g for g in sh104[1] if isinstance(g, list) and g[4] == FUNC_SID]
    assert len(groups) == 1
    func = groups[0]
    # 确认函数名
    assert any(isinstance(c, list) and c[0] == 30 and c[1] == 32 for c in func[5])
    setvar = [-1, 31, None, UID_SETVAR, False,
              [[3, 0], [11, VAR_NAME], [7, [20, 30, 52, False, None, [[0, 0]]]]]]
    func[6].insert(0, setvar)

    # 3) 成功/错误界面确定 → 按当前页面刷新
    sh118 = [s for s in p[6] if isinstance(s, list) and len(s) > 1 and s[0] == '交互界面系统'][0]
    patched = {}
    for g in sh118[1]:
        if not (isinstance(g, list) and g[4] in DIALOG_SIDS):
            continue
        hits = []
        for a in g[6]:
            if isinstance(a, list) and a[0] == 30 and a[1] == 30 and isinstance(a[5], list):
                kv = a[5][0]
                if kv == [1, [2, '亚比背包面板设置']] and len(a[5]) >= 2 and a[5][1] == [13, [7, [2, '道具界面']]]:
                    a[5][1] = [13, [7, [23, VAR_NAME]]]
                    hits.append(a)
        assert len(hits) == 1, (g[4], len(hits))
        patched[g[4]] = show_desc(hits[0])
    assert set(patched) == set(DIALOG_SIDS), patched

    with open(DST, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
    print('ok; patched dialog sids:', sorted(patched))
    for sid, d in patched.items():
        print('  ', sid, d)


def show_desc(a):
    return 'CALL 亚比背包面板设置(var[背包当前页面]) uid=%s' % a[3]


if __name__ == '__main__':
    main()
