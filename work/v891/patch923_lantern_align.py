# -*- coding: utf-8 -*-
"""v3.11.923：龙魂挑战界面 6 个 BOSS 名与灯笼垂直居中对齐 + 已通过印章放到对应 BOSS 名上。

1) 布局 64（龙魂挑战界面）UI界面层 6 个「灯笼名字说明」实例 x 改为各自灯笼按钮中心 x
   （114 / 284 / 455 / 651 / 836 / 1024），使每个名字与上方灯笼在同一竖线上居中。
2) 事件表 148 龙魂挑战界面 OnLayoutStart（sid 1772607711503000）里 6 个「战胜数组[1][k]=='是'」
   子事件：CreateObject 2724（通关印章）的坐标从原来悬在天上的位置，改为对应 BOSS 名
   「灯笼名字说明」的中心坐标；并在该子事件下新增子事件：Text.CompareText 选中对应名字
   文本 → SetVisible(0) 隐藏印刷名字，让印章直接占据 BOSS 名字的位置。
"""
import json

SRC = 'data_922.json'
DST = 'data_923.json'

# 灯笼按钮中心 x / BOSS 名中心 y（布局 64 UI界面层）
POS = {
    '龙·冰罗皇': (114, 350),
    '龙·帝卡': (284, 401),
    '龙·斗罗明王': (455, 417),
    '龙·圣羽凌风': (651, 440),
    '龙·炎王': (836, 441),
    '圣龙·天伊': (1024, 426),
}
OLD_NAME_X = {
    '龙·冰罗皇': 114,
    '龙·帝卡': 285,
    '龙·斗罗明王': 465,
    '龙·圣羽凌风': 665,
    '龙·炎王': 843,
    '圣龙·天伊': 1038,
}
OLD_STAMP_POS = {
    '龙·冰罗皇': (114, 101),
    '龙·斗罗明王': (452, 163),
    '龙·帝卡': (286, 151),
    '龙·炎王': (844, 186),
    '龙·圣羽凌风': (654, 181),
    '圣龙·天伊': (1025, 164),
}
LAYOUT_SID = '1772607711503000'
UID_BASE = 1796009231000000


def find_name_instances(data):
    p = data['project']
    lay = p[5][64]
    assert lay[0] == '龙魂挑战界面', lay[0]
    ui = [ly for ly in lay[6] if ly[0] == 'UI界面'][0]
    names = {}
    for ins in ui[14]:
        if ins[1] == 2690:  # 灯笼名字说明
            names[ins[5][0]] = ins
    return names


def main():
    data = json.load(open(SRC, encoding='utf-8'))
    p = data['project']

    # 1) 名字 x 对齐到灯笼中心
    names = find_name_instances(data)
    assert set(names.keys()) == set(POS.keys()), names.keys()
    for nm, ins in names.items():
        assert ins[0][0] == OLD_NAME_X[nm], (nm, ins[0][0])
        ins[0][0] = POS[nm][0]

    # 2) 事件表 148 OnLayoutStart 中 6 个印章创建子事件
    sh = [s for s in p[6] if isinstance(s, list) and len(s) > 1 and s[0] == '龙魂挑战界面<builtin>'][0]
    group = [g for g in sh[1] if isinstance(g, list) and len(g) >= 8 and g[4] == 1772607711503000]
    assert len(group) == 1
    subs = group[0][7]
    done = set()
    for sub in subs:
        if not (isinstance(sub, list) and len(sub) >= 8):
            continue
        creates = [a for a in sub[6] if isinstance(a, list) and isinstance(a[5], list)
                   and any(isinstance(x, list) and len(x) == 2 and x[0] == 4 and x[1] == 2724 for x in a[5])]
        if not creates:
            continue
        assert len(creates) == 1
        act = creates[0]
        params = act[5]  # [[4,2724],[5,[2,"UI界面"]],[0,[0,x]],[0,[0,y]]]
        # 从子事件侧找 SetAnim 设定 Boss 名
        boss = None
        for se in sub[7]:
            for a in se[6]:
                if isinstance(a, list) and a[0] == 2724 and a[1] == 86:
                    boss = a[5][0][1][1]
        assert boss in POS, boss
        assert (params[2][1][1], params[3][1][1]) == OLD_STAMP_POS[boss], (boss, params[2], params[3])
        tx, ty = POS[boss]
        params[2][1][1] = tx
        params[3][1][1] = ty

        # 新增隐藏印刷名字的子事件：PickByComparison(灯笼名字说明.Text.X == 目标x) → SetVisible(0)
        # 注：Text.CompareText 在本移植运行时里比对 this.text（实际文本存在 layout.text），会用不了
        # 条件元组 [obj, ref, null, triggerFlag, looping, inverted, isstatic, sid, fasttrigger, params]：
        # triggerFlag(e[3]) 必须为 0，否则运行时把它当触发条件（只会在特定时机触发，OnLayoutStart 里不会评估）
        idx = len(done) + 1
        hide = [0, None, False, None, UID_BASE + 100 + idx,
                [[-1, 159, None, 0, False, False, False, UID_BASE + 300 + idx, False,
                  [[4, 2690], [7, [20, 2690, 223, False, None]], [8, 0], [7, [0, tx]]]]],
                [[2690, 87, None, UID_BASE + 400 + idx, False, [[3, 0]]]]]
        sub[7].append(hide)
        done.add(boss)
    assert done == set(POS.keys()), done

    # UID 唯一性
    raw = json.dumps(p, ensure_ascii=False)
    for k in range(1, 7):
        for off in (100, 300, 400):
            uid = str(UID_BASE + off + k)
            assert raw.count(uid) == 1, (uid, raw.count(uid))

    with open(DST, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
    print('ok, patched bosses:', sorted(done))


if __name__ == '__main__':
    main()
