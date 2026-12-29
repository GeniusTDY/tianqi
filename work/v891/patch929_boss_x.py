# -*- coding: utf-8 -*-
"""v3.11.929：左侧 BOSS 立绘再右移 20px（龙·炎王、圣龙·天伊除外）。

- 挑战界面亚比图（2693，uid 4768）静态 x 277→297。
- 事件表 148 组 1772281615930000 的 6 个 BOSS 分支 SetPos2 动作：
  圣龙·天伊保持 x=267，龙·炎王保持 x=277，其余 4 个分支（冰罗皇/斗罗明王/帝卡/圣羽凌风）x 277→297。
"""
import json

SRC = 'data_928.json'
DST = 'data_929.json'

KEEP = {'圣龙·天伊': 267, '龙·炎王': 277}
NEW_X = 297


def main():
    data = json.load(open(SRC, encoding='utf-8'))
    p = data['project']

    lay = p[5][64]
    assert lay[0] == '龙魂挑战界面', lay[0]
    layer = [ly for ly in lay[6] if ly[0] == '挑战界面'][0]
    by_uid = {it[2]: it for it in layer[14]}
    boss = by_uid[4768]
    assert boss[1] == 2693 and boss[0][0] == 277 and boss[0][1] == 368
    boss[0][0] = NEW_X
    print('boss 4768: (277,368) -> (%d,368)' % NEW_X)

    sh = [s for s in p[6] if isinstance(s, list) and len(s) > 1 and s[0] == '龙魂挑战界面<builtin>'][0]
    grp = [g for g in sh[1] if isinstance(g, list) and len(g) >= 8 and g[4] == 1772281615930000][0]
    branches = grp[7][1][7]
    assert len(branches) == 6
    for bi, br in enumerate(branches):
        cond_s = json.dumps(br[5], ensure_ascii=False)
        target = NEW_X
        old_expect = 277
        for name, x in KEEP.items():
            if name in cond_s:
                target = x
                old_expect = x
        # 找到本分支之前追加的 SetPos2 动作（ref 107，对象 2693）
        acts = [a for a in br[6] if isinstance(a, list) and len(a) >= 6 and a[0] == 2693 and a[1] == 107]
        assert len(acts) == 1, (bi, len(acts))
        params = acts[0][5]
        old_x = params[1][1][1]
        assert old_x == old_expect, (bi, old_x, old_expect)
        params[1] = [0, [0, target]]
        print('branch', bi, 'SetPos2 x', old_x, '->', target)

    json.dump(data, open(DST, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print('written', DST)


if __name__ == '__main__':
    main()
