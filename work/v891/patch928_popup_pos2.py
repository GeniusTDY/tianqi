# -*- coding: utf-8 -*-
"""v3.11.928：龙魂挑战弹窗底部三个按钮整体再上移 2px；左侧 BOSS 立绘再右移 10px（圣龙·天伊除外）。

- 底部按钮（治疗/背包/远程仓库，uid 4777/4776/4779）y 各再减 2。
- 挑战界面亚比图（2693，uid 4768）静态 x 267→277；在事件表 148 组 1772281615930000 的
  『圣龙·天伊』分支（branch 0）末尾追加 Sprite.SetPos2 动作把立绘设回 (267,368)，
  保证只有圣龙·天伊不跟着右移。
"""
import json

SRC = 'data_927.json'
DST = 'data_928.json'

NEW_ACTION_UID = 1796028000000001


def main():
    data = json.load(open(SRC, encoding='utf-8'))
    p = data['project']

    lay = p[5][64]
    assert lay[0] == '龙魂挑战界面', lay[0]
    layer = [ly for ly in lay[6] if ly[0] == '挑战界面'][0]
    by_uid = {it[2]: it for it in layer[14]}

    # 1) 底部三个按钮再上移 2px
    for uid, old_y in [(4777, 587), (4776, 586.75), (4779, 586.48)]:
        it = by_uid[uid]
        assert abs(it[0][1] - old_y) < 1e-9, (uid, it[0][1])
        it[0][1] = round(old_y - 2, 5)
        print('btn', uid, 'y', old_y, '->', it[0][1])

    # 2) 立绘静态 x 267→277（默认所有 BOSS 再右移 10px）
    boss = by_uid[4768]
    assert boss[1] == 2693 and boss[0][0] == 267 and boss[0][1] == 368
    boss[0][0] = 277
    print('boss 4768: (267,368) -> (277,368)')

    # 3) 6 个 BOSS 分支各自追加 SetPos2：圣龙·天伊保持 x=267，其余 x=277
    #    （弹窗层反复显隐复用同一实例，必须每个分支都显式写回，否则切换 BOSS 会残留上一次的 x）
    sh = [s for s in p[6] if isinstance(s, list) and len(s) > 1 and s[0] == '龙魂挑战界面<builtin>'][0]
    grp = [g for g in sh[1] if isinstance(g, list) and len(g) >= 8 and g[4] == 1772281615930000][0]
    ev = grp[7][1]
    branches = ev[7]
    assert len(branches) == 6
    nothing = json.dumps(branches[0][5], ensure_ascii=False)
    assert '圣龙·天伊' in nothing, nothing
    # 确认 uid 未占用
    assert str(NEW_ACTION_UID) not in json.dumps(p[6], ensure_ascii=False)
    for bi, br in enumerate(branches):
        cond_s = json.dumps(br[5], ensure_ascii=False)
        x = 267 if '圣龙·天伊' in cond_s else 277
        act = [2693, 107, None, NEW_ACTION_UID + bi, False,
               [[0, [0, 1]], [0, [0, x]], [0, [0, 1]], [0, [0, 368]]]]
        br[6].append(act)
        print('branch', bi, 'SetPos2 ->', x)

    json.dump(data, open(DST, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print('written', DST)


if __name__ == '__main__':
    main()
