# -*- coding: utf-8 -*-
"""v3.11.902：按用户要求「就当这 4 只亚比没有 0 级的第一个技能（龙爪/电光石火）」，
删除「获得亚比直接仓库」里 4 个把槽位 2 写成 龙爪/电光石火 的子事件。

删除后获得时：
- 槽位 1 = 1544 学习表第 1 列（寒光缠绕/龙闪/烈火强拥/针刺气流）；
- 槽位 2~4 = '无'（由子事件 1924000000005801 统一写入）。
即 4 只亚比从获得起就只带一个 0 级技能，龙爪/电光石火彻底不再出现。
"""
import json

SRC = 'data_900.json'
DST = 'data_901.json'

CHILD_SIDS = [1924000000005810, 1924000000005813, 1924000000005816, 1924000000005819]


def main():
    data = json.load(open(SRC, encoding='utf-8'))
    par = data['project'][6][120][1][3]
    assert par[4] == 1924000000005684, par[4]

    subs = par[7]
    removed = []
    new_subs = []
    for s in subs:
        if isinstance(s, list) and len(s) >= 5 and s[0] == 0 and s[4] in CHILD_SIDS:
            removed.append(s[4])
        else:
            new_subs.append(s)
    assert sorted(removed) == sorted(CHILD_SIDS), removed
    par[7] = new_subs
    print('removed sub events:', removed, 'remaining subs:', len(new_subs))

    # 校验：剩余子事件里 5801 仍写 槽1=At(1544,1)、槽2~4='无'，且事件表再无 龙爪/电光石火 字符串
    hits = []

    def walk(node):
        if isinstance(node, str):
            if node in ('龙爪', '电光石火'):
                hits.append(node)
        elif isinstance(node, list):
            for v in node:
                walk(v)

    walk(data['project'][6])
    assert not hits, hits

    ev5798 = new_subs[8]
    assert ev5798[4] == 1924000000005798, ev5798[4]
    ev5801 = ev5798[7][0]
    assert ev5801[4] == 1924000000005801, ev5801[4]
    acts = ev5801[6]
    assert len(acts) == 4
    v1 = acts[0][5][2]
    assert acts[0][5][0] == [0, [0, 1]] and acts[0][5][1][1][1][1] == 1494 and v1[0] == 7 and v1[1][0] == 20 and v1[1][1] == 1544, acts[0]
    for a in acts[1:]:
        assert a[5][2] == [7, [2, '无']], a[5][2]

    json.dump(data, open(DST, 'w', encoding='utf-8'), ensure_ascii=False)
    print('saved', DST)


if __name__ == '__main__':
    main()
