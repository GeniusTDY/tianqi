# -*- coding: utf-8 -*-
"""v3.11.926：龙魂挑战弹窗三个字段的值（当前BOSS名 / BOSS属性图标 / 龙魂Buff名称）
左边距统一为约 10px（按字体笔迹+描边后的可见间距），并与对应字段标签的水平中线对齐。

- 2695 当前BOSS文本：改为左对齐（props[18] 1→0），水平位置调到「当前挑战BOSS：」冒号可见右边 +10px；
  垂直中线沿用 y=209（与标签一致）。
- 2696 龙魂Buff名称：改为左对齐，水平位置调到「携带Buff：」冒号可见右边 +10px；
  垂直位置 y 286→285（与标签中线 285 一致）。
- 12 条按名称创建 BOSS属性 系别图标的动作（事件表 148 组 1772281615930000 的 6 个 Switch 分支）：
  x 670/700→668/698（第一枚图标左边缘与「BOSS属性：」冒号可见右边相距约 10px，两图标间距仍 30），
  y 235→233（图标中心 247 与「BOSS属性：」标签中线一致）。静态占位图标同步调整。
- 2692 挑战背景板1（文字底下的深红底板）因 Buff 文字右移到新位置后会超出原底板右边界，
  保持左边界 501.349 不变，宽度 455.302→501，右边界 956.65→1002.35，让最长 Buff 文案（巨龙魂，340px）
  完整落在底板内。
"""
import json

SRC = 'data_925.json'
DST = 'data_926.json'

# 标签几何（由字体度量实测）
LABEL_RIGHT = {
    '当前挑战BOSS：': 720.9921875,
    'BOSS属性：': 672.9921875,
    '携带Buff：': 655.88671875,
}
# 冒号「：」在 25px 下墨迹右缘相对 text 布局右缘的偏移：advance 25，ink xMax 8.398 → 留白 16.602
# 描边 2px 向两侧外扩；第一字符墨迹左缘偏移：龙/圣(20px)≈1.05，冰/影/巨/翼/火/光(17px)≈0.9
COLON_TRAIL = 16.602
STROKE = 2.0
GAP = 10.0


def box_left_for_value(label_text, size, first_ink_left):
    """返回使值可见左缘与标签冒号可见右缘相距约 GAP 的值文本盒左边界。"""
    label_right = LABEL_RIGHT[label_text]
    colon_visible_right = label_right - COLON_TRAIL + STROKE
    visible_left_target = colon_visible_right + GAP
    box_left = visible_left_target + STROKE - first_ink_left
    return box_left


def main():
    data = json.load(open(SRC, encoding='utf-8'))
    p = data['project']

    lay = p[5][64]
    assert lay[0] == '龙魂挑战界面', lay[0]
    layer = [ly for ly in lay[6] if ly[0] == '挑战界面'][0]
    insts = layer[14]
    by_uid = {it[2]: it for it in insts}

    # 1) 当前BOSS文本(2695, uid 4782)
    v1 = by_uid[4782]
    assert v1[1] == 2695
    w1 = v1[0][3]
    l1 = box_left_for_value('当前挑战BOSS：', 20, 1.05)
    new_x1 = round(l1 + w1 / 2.0, 2)
    assert abs(v1[0][0] - 786) < 1e-6 and abs(v1[0][1] - 209) < 1e-6
    assert v1[5][18] == 1
    v1[5][18] = 0  # LEFT
    v1[0][0] = new_x1
    print('2695: box_left=%.2f x=%.2f y=%s hAlign=0' % (l1, new_x1, v1[0][1]))

    # 2) 龙魂Buff名称(2696, uid 4786)
    v2 = by_uid[4786]
    assert v2[1] == 2696
    w2 = v2[0][3]
    l2 = box_left_for_value('携带Buff：', 17, 0.9)
    new_x2 = round(l2 + w2 / 2.0, 2)
    assert abs(v2[0][0] - 815) < 1e-6 and abs(v2[0][1] - 286) < 1e-6
    assert v2[5][18] == 1
    v2[5][18] = 0  # LEFT
    v2[0][0] = new_x2
    v2[0][1] = 285
    print('2696: box_left=%.2f x=%.2f y=%s hAlign=0' % (l2, new_x2, v2[0][1]))

    # 3) 静态占位系别图标（uid 4783/4784）
    i1 = by_uid[4783]
    i2 = by_uid[4784]
    assert i1[1] == 92 and i2[1] == 101
    assert i1[0][0] == 670 and i1[0][1] == 237 and i2[0][0] == 703 and i2[0][1] == 237
    icon_x1 = 668
    icon_x2 = 698
    icon_y = 233
    i1[0][0], i1[0][1] = icon_x1, icon_y
    i2[0][0], i2[0][1] = icon_x2, icon_y
    print('static icons: (%d,%d) (%d,%d)' % (icon_x1, icon_y, icon_x2, icon_y))

    # 4) 挑战背景板1(2692, uid 4763) 加宽以容纳右移后的 Buff 文案
    bg = by_uid[4763]
    assert bg[1] == 2692
    old_w = bg[0][3]
    old_left = bg[0][0] - old_w / 2.0
    assert abs(old_left - 501.3491848) < 1e-4
    new_w = 501.0
    bg[0][3] = new_w
    bg[0][0] = round(old_left + new_w / 2.0, 7)
    print('bg2692: left=%.4f right=%.4f x=%.4f' % (old_left, old_left + new_w, bg[0][0]))

    # 5) 事件表 148：12 条 CreateObjectByName 图标创建动作
    sh = [s for s in p[6] if isinstance(s, list) and len(s) > 1 and s[0] == '龙魂挑战界面<builtin>'][0]
    grp = [g for g in sh[1] if isinstance(g, list) and len(g) >= 8 and g[4] == 1772281615930000][0]
    # 结构：group[7][1] 为「图层显示时」触发的子事件（Switch 6 个 BOSS 分支在其 [7] 中）
    ev = grp[7][1]
    branches = ev[7]
    assert isinstance(branches, list) and len(branches) == 6, len(branches)
    changed = 0
    for br in branches:
        acts = br[6]
        for act in acts:
            if not (isinstance(act, list) and len(act) >= 6 and act[1] == 118):
                continue
            params = act[5]
            # [[14,[2,name]],[5,[2,"挑战界面"]],[0,[0,x]],[0,[0,y]]]
            if not (len(params) == 4 and params[1] == [5, [2, '挑战界面']]):
                continue
            xp = params[2][1]
            yp = params[3][1]
            assert xp[0] == 0 and xp[1] in (670, 700) and yp == [0, 235], (xp, yp)
            xp[1] = icon_x1 if xp[1] == 670 else icon_x2
            params[3] = [0, [0, icon_y]]
            changed += 1
    assert changed == 12, changed
    print('event creates changed:', changed)

    json.dump(data, open(DST, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print('written', DST)


if __name__ == '__main__':
    main()
