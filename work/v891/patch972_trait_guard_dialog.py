#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.11.972 专属特性限制提示修复：
1. 将 sheet113 ev6 的 11 条专属特性穿戴限制 guard 中的「错误通用」调用改为
   「创建交互界面('装备穿戴限制', 限制文案)」——错误通用是「成功失败通告」预置动画
   选择器，传入任意文本会回退到首帧「晶币不足500」；且其确认按钮会调用
   亚比背包面板设置，重建特性页时不调用佩戴装备显示，导致已装备的装备/当前特性
   显示被清空（数据未丢，切亚比后才恢复）。
2. 创建交互界面('装备穿戴限制', msg) 使用 1753/1754/1755 通知 UI 和文本，
   关闭时仅销毁交互界面，不重建背包面板，保留当前特性背包与已装备显示。
"""
import json
from pathlib import Path

ROOT = Path('/workspace/work')
V891 = ROOT / 'v891'
SLIM = ROOT / 'slim' / 'assets' / 'www'
SRC = V891 / 'data_971.json'
DST = V891 / 'data_972.json'

EXPECTED_MESSAGES = {
    '究极之印只能由究极亚比装备',
    '炎王之印只能由太古炎王装备',
    '阿波罗之印只能由神谕阿波罗装备',
    '宫主之印只能由天尊圣龙装备',
    '奇灵之印只能由创圣天奇灵装备',
    '众神之印只能由神谕阿波罗装备',
    '炎阳之印只能由太古炎王装备',
    '狼王之印只能由赤霄狼王装备',
    '帝龙之印只能由帝皇真龙装备',
    '修罗之印只能由神照修罗王装备',
    '亚历之印只能由亚历山大装备',
}


def is_call(action, name):
    return (isinstance(action, list) and len(action) > 5 and action[0] == 30
            and action[1] == 30 and isinstance(action[5], list) and action[5]
            and isinstance(action[5][0], list) and len(action[5][0]) == 2
            and action[5][0][0] == 1 and isinstance(action[5][0][1], list)
            and action[5][0][1][0] == 2 and action[5][0][1][1] == name)


def main():
    P = json.load(open(SRC, encoding='utf-8'))['project']
    ev6 = P[6][113][1][6]
    assert ev6[4] == 1766554504670000
    guards = ev6[7][:11]
    replaced = []
    for g in guards:
        assert g[4] != 1766554521384000, 'child 11 is equip action'
        hits = [a for a in g[6] if is_call(a, '错误通用')]
        assert len(hits) == 1, (g[4], len(hits))
        act = hits[0]
        assert len(act[5]) == 2, act[5]
        msg = act[5][1][1][1][1]
        assert msg in EXPECTED_MESSAGES, msg
        act[5][0][1][1] = '创建交互界面'
        act[5] = [act[5][0], [13, [7, [2, '装备穿戴限制']], [7, [2, msg]]]]
        replaced.append((g[4], msg))

    assert len(replaced) == 11 and {m for _, m in replaced} == EXPECTED_MESSAGES
    # 复核：全数据不再有我们 guard 对 错误通用 的调用（保留原 104/109/110 调用）
    assert len([a for g in guards for a in g[6] if is_call(a, '错误通用')]) == 0
    assert len([a for g in guards for a in g[6] if is_call(a, '创建交互界面')]) == 11

    with open(DST, 'w', encoding='utf-8') as f:
        json.dump({'project': P}, f, ensure_ascii=False, separators=(',', ':'))
    (SLIM / 'data.json').write_bytes(DST.read_bytes())
    print('ok replaced guards', len(replaced))


if __name__ == '__main__':
    main()
