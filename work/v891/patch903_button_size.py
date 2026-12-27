# -*- coding: utf-8 -*-
"""v3.11.904：龙魂挑战界面底部「背包」「远程仓库」按钮高度对齐「治疗」按钮（保持原比例）。

布局：p[5][64]「龙魂挑战界面」→ 图层「挑战界面」：
- uid 4777 副本治疗按钮(1782) bbox [575, 589, 0, 100, 104]（基准，不动）
- uid 4776 副本背包按钮(1780) bbox [683, 583, 0, 90, 117]  -> [683, 588.75, 0, 76, 100]
- uid 4779 副本仓库按钮(1781) bbox [794, 585, 0, 120, 112] -> [794, 588.48, 0, 106.6, 101.5]

对齐口径：按图片不透明内容（alpha>=128）的可见高度对齐治疗按钮，
并按图片原始宽高比缩放（不变形），同时让可见内容底边与治疗按钮齐平。
- 治疗图 89×93，可见内容高 66px，显示 100×104 -> 可见高 66*104/93 = 73.81
- 背包图 76×100，可见内容高 74px，原始比例 76:100 -> 高 100、宽 76，可见高 74.00
- 仓库图 104×99，可见内容高 72px，原始比例 104:99 -> 高 101.5、宽 106.63，可见高 73.82
"""
import json

SRC = 'data_901.json' if False else 'data_902.json'
DST = 'data_903.json'

LAYOUT_SIDX = 64
LAYOUT_NAME = '龙魂挑战界面'
LAYER_NAME = '挑战界面'
UID_HEAL = 4777
UID_BAG = 4776
UID_WH = 4779

# (x, y, w, h)
NEW_BAG = (683, 588.75, 76, 100)
NEW_WH = (794, 588.48, 106.6, 101.5)


def main():
    data = json.load(open(SRC, encoding='utf-8'))
    L = data['project'][5][LAYOUT_SIDX]
    assert L[0] == LAYOUT_NAME, L[0]
    layer = None
    for ly in L[6]:
        if ly[0] == LAYER_NAME:
            layer = ly
            break
    assert layer is not None
    insts = layer[14]
    idx = {}
    for k, ins in enumerate(insts):
        idx[ins[2]] = k
    assert UID_HEAL in idx and UID_BAG in idx and UID_WH in idx, idx.keys()

    heal = insts[idx[UID_HEAL]]
    bag = insts[idx[UID_BAG]]
    wh = insts[idx[UID_WH]]
    assert heal[1] == 1782 and bag[1] == 1780 and wh[1] == 1781
    assert heal[0][:5] == [575, 589, 0, 100, 104], heal[0][:5]
    assert bag[0][:5] == [683, 583, 0, 90, 117], bag[0][:5]
    assert wh[0][:5] == [794, 585, 0, 120, 112], wh[0][:5]

    for ins, (x, y, w, h) in ((bag, NEW_BAG), (wh, NEW_WH)):
        ins[0][0] = x
        ins[0][1] = y
        ins[0][3] = w
        ins[0][4] = h

    # 校验可见内容高度与底边对齐
    def vis(h_img, bbox_h, solid_top, solid_bot):
        s = bbox_h / h_img
        return (solid_bot - solid_top + 1) * s, (h_img - 1 - solid_bot) * s

    th, tg = vis(93, 104, 8, 73)
    bh, bgap = vis(100, 100, 7, 80)
    whh, wgap = vis(99, 101.5, 8, 79)
    print('visible solid height: heal %.2f bag %.2f wh %.2f' % (th, bh, whh))
    assert abs(bh - th) < 0.5 and abs(whh - th) < 0.5
    heal_bottom = heal[0][1] + heal[0][4] / 2 - tg
    bag_bottom = bag[0][1] + bag[0][4] / 2 - bgap
    wh_bottom = wh[0][1] + wh[0][4] / 2 - wgap
    print('solid bottom y: heal %.2f bag %.2f wh %.2f' % (heal_bottom, bag_bottom, wh_bottom))
    assert abs(bag_bottom - heal_bottom) < 0.2 and abs(wh_bottom - heal_bottom) < 0.2
    # 比例校验（自然宽高比）
    assert abs(bag[0][3] / bag[0][4] - 76 / 100) < 1e-6
    assert abs(wh[0][3] / wh[0][4] - 104 / 99) < 1e-3
    print('bag bbox', bag[0][:5])
    print('wh  bbox', wh[0][:5])

    json.dump(data, open(DST, 'w', encoding='utf-8'), ensure_ascii=False)
    print('saved', DST)


if __name__ == '__main__':
    main()
