# -*- coding: utf-8 -*-
"""v3.11.905：龙魂挑战弹窗底部 3 个按钮（治疗/背包/远程仓库）整体右移，
使三者可见内容组的水平中心与上方「开始挑战」按钮（uid 4801, obj 2642）水平中心对齐。

口径：按图片不透明内容（alpha>=128）计算左右边界取中心。
- 开始挑战 164×63，solid x 9..153，bbox x=746 -> 可见中心 745.0
- 治疗 solid x 8..65 @89（显示 100/89）
- 背包 solid x 7..58 @76（显示 76/76）
- 仓库 solid x 7..86 @104（显示 106.6/104）
当前 3 图标可见组范围 533.99..828.85，中心 681.42 -> 需右移 63.58
"""
import json

SRC = 'data_903.json'
DST = 'data_904.json'

LAYOUT_SIDX = 64
LAYER_NAME = '挑战界面'
UID_START = 4801   # 开始挑战
UID_BAG = 4776
UID_HEAL = 4777
UID_WH = 4779

# (uid, 图片宽, 图片高, solid_x_min, solid_x_max)
BUTTONS = {
    UID_HEAL: (89, 93, 8, 65),
    UID_BAG: (76, 100, 7, 58),
    UID_WH: (104, 99, 7, 86),
}
START_IMG = (164, 63, 9, 153)


def main():
    data = json.load(open(SRC, encoding='utf-8'))
    p = data['project']
    L = p[5][LAYOUT_SIDX]
    assert L[0] == '龙魂挑战界面'
    layer = [ly for ly in L[6] if ly[0] == LAYER_NAME][0]
    inst = {ins[2]: ins for ins in layer[14]}
    assert UID_START in inst and all(u in inst for u in BUTTONS)

    sb = inst[UID_START][0]
    assert sb[:5] == [746, 486, 0, 164, 63], sb[:5]
    sw, sh, sx0, sx1 = START_IMG
    start_left = sb[0] - sb[3] / 2 + sx0 * sb[3] / sw
    start_right = sb[0] - sb[3] / 2 + sx1 * sb[3] / sw
    start_center = (start_left + start_right) / 2
    print('start button visible x %.2f..%.2f center %.2f' % (start_left, start_right, start_center))

    lefts = []
    rights = []
    for uid, (iw, ih, x0, x1) in BUTTONS.items():
        b = inst[uid][0]
        l = b[0] - b[3] / 2 + x0 * b[3] / iw
        r = b[0] - b[3] / 2 + x1 * b[3] / iw
        lefts.append(l)
        rights.append(r)
    group_left = min(lefts)
    group_right = max(rights)
    group_center = (group_left + group_right) / 2
    delta = start_center - group_center
    print('buttons visible x %.2f..%.2f center %.2f -> delta %.2f' % (group_left, group_right, group_center, delta))

    for uid in BUTTONS:
        inst[uid][0][0] = round(inst[uid][0][0] + delta, 2)
        print('uid', uid, 'x ->', inst[uid][0][0])

    # 复核移动后中心
    nl, nr = [], []
    for uid, (iw, ih, x0, x1) in BUTTONS.items():
        b = inst[uid][0]
        nl.append(b[0] - b[3] / 2 + x0 * b[3] / iw)
        nr.append(b[0] - b[3] / 2 + x1 * b[3] / iw)
    new_center = (min(nl) + max(nr)) / 2
    print('after: visible x %.2f..%.2f center %.2f' % (min(nl), max(nr), new_center))
    assert abs(new_center - start_center) < 0.2

    json.dump(data, open(DST, 'w', encoding='utf-8'), ensure_ascii=False)
    print('saved', DST)


if __name__ == '__main__':
    main()
