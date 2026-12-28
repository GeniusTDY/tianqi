# -*- coding: utf-8 -*-
"""v3.11.907：把「元宵节副本入口」图标补到所有主地图的 UI界面 层，并把点击事件挪到公共事件表。

背景：v3.11.879 移植闹元宵时，只在 指挥中心（layout 7）UI界面层放了 元宵节副本入口
(对象 2656, uid 1796000031000)，点击打开「元宵节界面」的事件 1796000030000 也只写在
指挥中心<builtin> 里，所以其它地图看不到入口。

本补丁：
1. 以 指挥中心 的实例为模板克隆，加入其余 38 个主地图（含 地图UI 844 的布局）的 UI界面 层末尾；
   位置默认 (75,190)；三张拥挤地图避让：
   - 18 天启之塔 -> (75,280)（原位置会压到 Buff查看按钮）
   - 19 伏天之城 -> (75,170)（稍上移，避开 NPC 魔神小图）
   - 32 奇灵神树 -> (460,120)（原位置会压到 神照修罗王按钮，改放顶部图标排右侧空位）
2. 指clickEffect：主界面图标（达斯特入侵UI 等）都是 scale（按下缩小），元宵入口原来是
   none，这里统一改成 scale（含 指挥中心 原实例）。
3. 把事件 1796000030000（条件 [2656,29] OnClicked -> 动作 [-1,26] GoToLayout「元宵节界面」）
   从 指挥中心<builtin> 删除，克隆到所有主地图都引用的公共表「主界面UI」(sheet 84) 末尾，
   新 sid 1796000050000/1/2（全局唯一）。
"""
import copy
import json

SRC = 'data_905.json'
DST = 'data_906.json'

# 含 地图UI(844) 的主地图布局
MAP_LAYOUTS = [
    3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25,
    32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47,
]
HOME_LAYOUT = 7
OBJ_ENTRY = 2656
ENTRY_UID = 1796000031000
ENTRY_SID = 1796000030000
SHARED_SHEET = '主界面UI'
UI_LAYER = 'UI界面'
POS_DEFAULT = (75, 190)
POS_OVERRIDE = {
    18: (75, 280),   # 天启之塔
    19: (75, 170),   # 伏天之城
    32: (460, 120),  # 奇灵神树
}
NEW_UIDS_BASE = 1796000031100
NEW_SIDS = (1796000050000, 1796000050001, 1796000050002)


def find_layer(layout, name):
    hits = [ly for ly in layout[6] if isinstance(ly, list) and ly[0] == name]
    assert len(hits) == 1, (layout[0], name, len(hits))
    return hits[0]


def main():
    data = json.load(open(SRC, encoding='utf-8'))
    p = data['project']

    # 模板实例
    home = p[5][HOME_LAYOUT]
    assert home[0] == '指挥中心'
    home_ui = find_layer(home, UI_LAYER)
    tmpl = [ins for ins in home_ui[14] if ins[1] == OBJ_ENTRY]
    assert len(tmpl) == 1 and tmpl[0][2] == ENTRY_UID
    tmpl = tmpl[0]

    # 已存在 uid 集合
    used_uids = set()
    for L in p[5]:
        if not isinstance(L, list) or len(L) < 7 or not isinstance(L[6], list):
            continue
        for ly in L[6]:
            if isinstance(ly, list) and len(ly) > 14 and isinstance(ly[14], list):
                for ins in ly[14]:
                    if isinstance(ins, list) and len(ins) > 2:
                        used_uids.add(ins[2])

    # 1) 原实例 clickEffect -> scale
    assert tmpl[5][7] == 'none'
    tmpl[5][7] = 'scale'
    print('指挥中心 原实例 clickEffect -> scale')

    # 2) 其余 38 张地图加实例
    n = 0
    for li in MAP_LAYOUTS:
        L = p[5][li]
        layer = find_layer(L, UI_LAYER)
        has844 = any(ins[1] == 844 for ins in layer[14])
        assert has844, (li, L[0])
        if any(ins[1] == OBJ_ENTRY for ins in layer[14]):
            assert li == HOME_LAYOUT, (li, L[0])
            continue
        ins = copy.deepcopy(tmpl)
        uid = NEW_UIDS_BASE + n
        while uid in used_uids:
            uid += 1
        used_uids.add(uid)
        cx, cy = POS_OVERRIDE.get(li, POS_DEFAULT)
        ins[2] = uid
        ins[0][0] = cx
        ins[0][1] = cy
        layer[14].append(ins)
        print('  + layout %d %s uid=%d bbox=(%s,%s)' % (li, L[0], uid, cx, cy))
        n += 1
    assert n == len(MAP_LAYOUTS) - 1, n

    # 3) 点击事件：指挥中心<builtin> -> 主界面UI
    sh7 = p[6][HOME_LAYOUT]
    assert sh7[0] == '指挥中心<builtin>'
    matches = [e for e in sh7[1] if isinstance(e, list) and len(e) > 4 and e[0] == 0 and e[4] == ENTRY_SID]
    assert len(matches) == 1
    ev = matches[0]
    assert ev[5][0][0] == OBJ_ENTRY and ev[6][0][1] == 26
    sh7[1].remove(ev)

    sheets84 = [i for i, sh in enumerate(p[6]) if isinstance(sh, list) and sh[0] == SHARED_SHEET]
    assert len(sheets84) == 1
    sh84 = p[6][sheets84[0]]
    # 确认所有目标地图都引用了 主界面UI
    for li in MAP_LAYOUTS:
        L = p[5][li]
        sname = L[4]
        si = [i for i, sh in enumerate(p[6]) if isinstance(sh, list) and sh[0] == sname][0]
        inc = [e[1] for e in p[6][si][1] if isinstance(e, list) and len(e) > 1 and e[0] == 2]
        assert SHARED_SHEET in inc, (li, L[0], sname)
    # 新 sid 撞号检查
    raw6 = json.dumps(p[6], ensure_ascii=False)
    for s in NEW_SIDS:
        assert str(s) not in raw6, s

    ev2 = copy.deepcopy(ev)
    ev2[4] = NEW_SIDS[0]
    ev2[5][0][7] = NEW_SIDS[1]
    ev2[6][0][3] = NEW_SIDS[2]
    sh84[1].append(ev2)
    print('事件已迁移:', json.dumps(ev2, ensure_ascii=False))

    json.dump(data, open(DST, 'w', encoding='utf-8'), ensure_ascii=False)
    print('saved', DST)


if __name__ == '__main__':
    main()
