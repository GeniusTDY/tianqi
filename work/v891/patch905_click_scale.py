# -*- coding: utf-8 -*-
"""v3.11.906：给龙魂挑战界面底部 3 个按钮（背包/治疗/远程仓库）打开 xfButton 的按下缩小动画。

机制：引擎 app.js 的 xfButton 插件在 mousedown/touchstart 时调用 initScale()：
仅当实例属性 clickEffect（properties[7]）== "scale" 时，才会把按钮在 110ms 内
缩小到 max(0.9, min(0.965, (width-4)/width))，松手 160ms 恢复 1。
- 基因秘境 3 个按钮（uid 18926/18927/18928）与 天启之塔 治疗按钮（uid 13993）已是 scale；
- 龙魂挑战界面 3 个按钮（uid 4776/4777/4779）目前是 none -> 无按下缩小。
本补丁仅把这三个实例的 clickEffect 改为 "scale"，与基因秘境/天启之塔一致。
"""
import json

SRC = 'data_904.json'
DST = 'data_905.json'

LAYOUT_SIDX = 64
LAYOUT_NAME = '龙魂挑战界面'
LAYER_NAME = '挑战界面'
TARGETS = (4776, 4777, 4779)  # 背包、治疗、远程仓库


def main():
    data = json.load(open(SRC, encoding='utf-8'))
    p = data['project']
    L = p[5][LAYOUT_SIDX]
    assert L[0] == LAYOUT_NAME
    layer = [ly for ly in L[6] if ly[0] == LAYER_NAME][0]
    inst = {ins[2]: ins for ins in layer[14]}
    for uid in TARGETS:
        assert uid in inst, uid
        ins = inst[uid]
        props = ins[5]
        assert len(props) > 7 and props[7] == 'none', (uid, props)
        props[7] = 'scale'
        print('uid', uid, 'obj', ins[1], '-> clickEffect scale, bbox', ins[0][:5])
    json.dump(data, open(DST, 'w', encoding='utf-8'), ensure_ascii=False)
    print('saved', DST)


if __name__ == '__main__':
    main()
