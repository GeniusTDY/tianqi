# -*- coding: utf-8 -*-
"""v3.11.927：龙魂挑战弹窗底部三个按钮整体上移 2px；左侧 BOSS 立绘右移 10px、上移 20px。

- 挑战界面图层实例（对象 1780 治疗 / 1782 背包 / 1781 远程仓库，uid 4776/4777/4779）：
  x 不变，y 各减 2。
- 挑战界面亚比图（对象 2693，uid 4768）：
  x 257→267（右移 10），y 388→368（上移 20）。
"""
import json

SRC = 'data_926.json'
DST = 'data_927.json'


def main():
    data = json.load(open(SRC, encoding='utf-8'))
    p = data['project']

    lay = p[5][64]
    assert lay[0] == '龙魂挑战界面', lay[0]
    layer = [ly for ly in lay[6] if ly[0] == '挑战界面'][0]
    by_uid = {it[2]: it for it in layer[14]}

    # 1) 底部三个按钮上移 2px
    btns = [(4776, 1780, 588.75), (4777, 1782, 589), (4779, 1781, 588.48)]
    for uid, obj, old_y in btns:
        it = by_uid[uid]
        assert it[1] == obj and abs(it[0][1] - old_y) < 1e-9, (uid, it[1], it[0][1])
        it[0][1] = round(old_y - 2, 5)
        print('btn', uid, 'y', old_y, '->', it[0][1])

    # 2) 左侧 BOSS 立绘右移 10px、上移 20px
    boss = by_uid[4768]
    assert boss[1] == 2693 and boss[0][0] == 257 and boss[0][1] == 388
    boss[0][0] = 267
    boss[0][1] = 368
    print('boss 4768: (257,388) -> (267,368)')

    json.dump(data, open(DST, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print('written', DST)


if __name__ == '__main__':
    main()
