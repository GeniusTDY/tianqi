# -*- coding: utf-8 -*-
"""v3.11.900 第八轮排查修复：
龙牙破击（玩家 1924000000021062 / BOSS 1924000000021071）的 1.2 倍伤害钩子
原先直接 var*1.2 未取整，基础伤害不能被 5 整除时会产生小数（如 1480.8）：
- 行动记录_提交伤害 / 战斗数值_血量增减 直接沿用小数，血量变小数；
- 单段表现_普通数字 对个位做 `%10`，遇到小数会得到非 0..9 的值导致伤害数字显示异常。
改为 floor(var*1.2)，与全部基础引擎乘法取整惯例（floor）一致。
"""
import json

SRC = 'data_897.json'  # placeholder, overridden below
SRC = 'data_898.json'
DST = 'data_899.json'

HOOKS = [
    (1924000000021062, '我方本回合造成伤害'),
    (1924000000021071, '敌方本回合造成伤害'),
]


def find_event(node, sid):
    if isinstance(node, list):
        if len(node) >= 5 and node[0] == 0 and node[4] == sid:
            return node
        for v in node:
            if isinstance(v, list):
                r = find_event(v, sid)
                if r is not None:
                    return r
    return None


def main():
    data = json.load(open(SRC, encoding='utf-8'))
    sheets = data['project'][6]
    for sid, var in HOOKS:
        ev = find_event(sheets, sid)
        assert ev is not None, sid
        acts = ev[6]
        assert len(acts) == 1, (sid, len(acts))
        pars = acts[0][5]
        assert pars[1] == [11, var], (sid, pars[1])
        mul = pars[2][1]
        assert mul == [6, [23, var], [1, 1.2]], (sid, mul)
        pars[2] = [7, [19, 96, [mul]]]  # floor(var*1.2)
        print('patched', sid, var, '->', json.dumps(pars[2], ensure_ascii=False))
    json.dump(data, open(DST, 'w', encoding='utf-8'), ensure_ascii=False)
    print('saved', DST)


if __name__ == '__main__':
    main()
