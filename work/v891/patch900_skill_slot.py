# -*- coding: utf-8 -*-
"""v3.11.901：把 4 只亚比第二个 0 级技能（寒光缠绕/龙闪/烈火强拥/针刺气流）放进
1544 技能学习表的第 1 列（原本是 1 级主攻小招 龙爪/电光石火），并让获得时携带
技能改为槽位 1=学习表第 1 列（即第二个 0 级技能）、槽位 2=原 1 级主攻小招。

效果：
- 1544 学习表第 1 列不再出现 龙爪/电光石火（这 4 只的这两个小招不再可学）；
- 替换界面 13 个候选技能包含 寒光缠绕/龙闪/烈火强拥/针刺气流，被替换后仍可重新学回；
- 拿到手时仍是两个 0 级技能 [第二个0级技能, 龙爪/电光石火]。
"""
import json

SRC = 'data_899.json'
DST = 'data_900.json'

# 1544 第1列：原 1级小招 -> 第二 0 级技能
LEARN_SLOT1 = {
    '龙·冰罗皇': ('龙爪', '寒光缠绕'),
    '龙·帝卡': ('龙爪', '龙闪'),
    '龙·炎王': ('电光石火', '烈火强拥'),
    '龙·圣羽凌风': ('龙爪', '针刺气流'),
}

# 获得时槽位2（原写第二0级技能）-> 改为原 1 级主攻小招
CARRY_SLOT2 = {
    1924000000005810: ('寒光缠绕', '龙爪', '龙·冰罗皇'),
    1924000000005813: ('龙闪', '龙爪', '龙·帝卡'),
    1924000000005816: ('烈火强拥', '电光石火', '龙·炎王'),
    1924000000005819: ('针刺气流', '龙爪', '龙·圣羽凌风'),
}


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


def find_table(data, oid):
    p = data['project']
    for L in p[5]:
        if not isinstance(L, list):
            continue
        for it in (L[7] if len(L) > 7 and isinstance(L[7], list) else []):
            try:
                if isinstance(it, list) and len(it) > 5 and it[1] == oid:
                    return it[5][4][0]
            except Exception:
                pass
    raise RuntimeError('table not found %s' % oid)


def main():
    data = json.load(open(SRC, encoding='utf-8'))
    t44 = find_table(data, 1544)
    for r in t44[1:]:
        if not (isinstance(r, list) and r and r[0] in LEARN_SLOT1):
            continue
        old, new = LEARN_SLOT1[r[0]]
        assert r[1] == old, (r[0], r[1])
        r[1] = new
        print('1544', r[0], 'col1', old, '->', new, '| cols1-13:', r[1:14])

    sheets = data['project'][6]
    for sid, (old, new, pet) in CARRY_SLOT2.items():
        ev = find_event(sheets, sid)
        assert ev is not None, sid
        acts = ev[6]
        assert len(acts) == 1, (sid, len(acts))
        a = acts[0]
        assert a[0] == 1541 and a[1] == 78 and a[5][0] == [0, [0, 2]] and a[5][2] == [7, [2, old]], (sid, a)
        a[5][2] = [7, [2, new]]
        print('carry', pet, sid, 'slot2', old, '->', new)

    # 校验：1544 第1列已为第二0级技能；获得函数 5801 写槽位1=At(技能学习,1,CurY)
    for r in t44[1:]:
        if isinstance(r, list) and r and r[0] in LEARN_SLOT1:
            old, new = LEARN_SLOT1[r[0]]
            assert r[1] == new and old not in r[1:14], r[0]
    ev5801 = find_event(sheets, 1924000000005801)
    v5801 = ev5801[6][0][5][2]
    assert v5801[0] == 7 and v5801[1][0] == 20 and v5801[1][1] == 1544, v5801

    json.dump(data, open(DST, 'w', encoding='utf-8'), ensure_ascii=False)
    print('saved', DST)


if __name__ == '__main__':
    main()
