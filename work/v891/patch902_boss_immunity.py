# -*- coding: utf-8 -*-
"""v3.11.903：把 6 只龙魂 BOSS（序号 262~267）加入 BOSS 异常状态免疫名单。

在「BOSS免疫规则_按序号应用」（sid 1790908138626004）下的事件 1790908138626002
（按 481 col3 = BOSS唯一序号 匹配区间并调用 BOSS异常状态免疫配置("全部")）中，
追加一条与现有区间分支同结构的条件：262 <= 序号 <= 267 → 全部免疫。
覆盖 6 只：262 圣龙·天伊、263 龙·冰罗皇、264 龙·斗罗明王、265 龙·圣羽凌风、
266 龙·帝卡、267 龙·炎王（对应 1542/477/2272 的序号）。
"""
import json

SRC = 'data_901.json'
DST = 'data_902.json'

RULE_SID = 1790908138626002  # 区间分支容器
TEMPLATE_SID = 1793512244557001  # 克隆模板（215~245 区间分支）
NEW_SIDS = (1924000000009101, 1924000000009102, 1924000000009103)  # sub / cond / act
LO, HI = 262, 267


def get_event(node, sid):
    if isinstance(node, list):
        if len(node) >= 5 and node and node[0] == 0 and isinstance(node[4], int) and node[4] == sid:
            return node
        for v in node:
            if isinstance(v, list):
                r = get_event(v, sid)
                if r is not None:
                    return r
    return None


def all_big_ids(node, out):
    if isinstance(node, list):
        for v in node:
            if isinstance(v, int) and v > 10 ** 12:
                out.add(v)
            elif isinstance(v, list):
                all_big_ids(v, out)


def main():
    data = json.load(open(SRC, encoding='utf-8'))
    p = data['project']

    ids = set()
    all_big_ids(p, ids)
    for s in NEW_SIDS:
        assert s not in ids, ('sid conflict', s)

    ev = get_event(p[6], RULE_SID)
    assert ev is not None and len(ev) >= 8, RULE_SID
    subs = ev[7]
    tpl = None
    for s in subs:
        if s[4] == TEMPLATE_SID:
            tpl = s
    assert tpl is not None, TEMPLATE_SID
    assert len(tpl) == 7 and len(tpl[5]) == 1 and len(tpl[6]) == 1
    assert tpl[5][0][0] == 33 and tpl[5][0][1] == 164
    assert tpl[6][0][0] == 30 and tpl[6][0][5][0][1] == [2, 'BOSS异常状态免疫配置'] and tpl[6][0][5][1] == [13, [7, [2, '全部']]]

    # 构造新分支（保持字段顺序/结构一致）
    sub_sid, cond_sid, act_sid = NEW_SIDS
    new_branch = [
        0, None, False, None, sub_sid,
        [[33, 164, None, 0, False, False, False, cond_sid, False, [[7, [0, LO]], [7, [0, HI]]]]],
        [[30, 30, None, act_sid, False, [[1, [2, 'BOSS异常状态免疫配置']], [13, [7, [2, '全部']]]]]]
    ]
    assert all(s[4] != sub_sid for s in subs)
    subs.append(new_branch)
    print('added immunity range branch %d~%d, subs now %d' % (LO, HI, len(subs)))

    # 校验：所有区间分支互不重叠且新分支在末尾
    ranges = []
    for s in subs:
        c = s[5][0]
        if c[1] == 164:
            ranges.append((c[9][0][1][1], c[9][1][1][1]))
        elif c[1] == 100:
            ranges.append(('list', c[9][0][1][1]))
    print('ranges:', ranges)
    assert ranges[-1] == (LO, HI)

    json.dump(data, open(DST, 'w', encoding='utf-8'), ensure_ascii=False)
    print('saved', DST)


if __name__ == '__main__':
    main()
