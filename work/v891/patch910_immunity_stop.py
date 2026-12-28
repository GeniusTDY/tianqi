# -*- coding: utf-8 -*-
"""v3.11.910：修复「★禅定咒」的停止行动绕过异常免疫的问题，
让 6 只龙魂 BOSS（262~267）不再被 ★禅定咒 停手，同时兜底清掉它们身上任何来源的「停止行动」状态。
"""
import json

SRC = 'data_908.json'
DST = 'data_909.json'

# ★禅定咒（玩家对 BOSS / BOSS 对玩家）成功分支事件
EV_CHAN_PLAYER = 1790341283909735
EV_CHAN_BOSS = 1790912619909022
# 回合数值_计算技能行动_BOSS
EV_BOSS_ACTION = 1790341283901944

SID_EVENT_GUARD = 1924000000009300
SID_COND_GE = 1924000000009301
SID_COND_LE = 1924000000009302
SID_ACT_CLEAR = 1924000000009303
SID_COND_PLAYER_IMM = 1924000000009304
SID_COND_BOSS_IMM = 1924000000009305

ALL_NEW_IDS = [
    SID_EVENT_GUARD, SID_COND_GE, SID_COND_LE, SID_ACT_CLEAR,
    SID_COND_PLAYER_IMM, SID_COND_BOSS_IMM,
]


def make_xy_cond(sid, obj, x, y, op, rhs_expr):
    """At(obj, x, y) op rhs_expr（x/y 为字面量）"""
    return [obj, 50, None, 0, False, False, False, sid, False, [
        [0, [0, x]],
        [0, [0, y]],
        [8, op],
        [7, rhs_expr],
    ]]


def make_boss_seq_cmp(sid, op, val):
    expr = [20, 481, 42, False, None, [[0, 3], [23, "BOSS出战列表指针"]]]
    return [-1, 41, None, 0, False, False, False, sid, False, [
        [7, expr],
        [8, op],
        [7, [0, val]],
    ]]


def find_event(ev, sid):
    if isinstance(ev, list) and len(ev) >= 7 and ev[0] == 0 and ev[4] == sid:
        return ev
    if isinstance(ev, list) and len(ev) >= 8 and isinstance(ev[7], list):
        for se in ev[7]:
            r = find_event(se, sid)
            if r is not None:
                return r
    return None


def iter_events(p):
    for sh in p[6]:
        if isinstance(sh, list) and len(sh) > 1 and isinstance(sh[1], list):
            for e in sh[1]:
                yield e


def find_in_sheets(p, sid):
    for e in iter_events(p):
        r = find_event(e, sid)
        if r is not None:
            return r
    raise KeyError(sid)


def collect_ids(x, out):
    if isinstance(x, list):
        for v in x:
            if isinstance(v, int) and v > 10**12:
                out.add(v)
            elif isinstance(v, list):
                collect_ids(v, out)


def main():
    data = json.load(open(SRC, encoding='utf-8'))
    p = data['project']

    existing = set()
    for e in iter_events(p):
        collect_ids(e, existing)
    for i in ALL_NEW_IDS:
        assert i not in existing, i

    # 1) ★禅定咒：目标免疫束缚(487/486 行10 为 -2)时走失败分支（"没什么效果"）
    ev_p = find_in_sheets(p, EV_CHAN_PLAYER)
    cond = make_xy_cond(SID_COND_PLAYER_IMM, 487, 1, 10, 1, [3, [0, 2]])
    assert len(ev_p[5]) == 1, ev_p[5]
    ev_p[5].append(cond)

    ev_b = find_in_sheets(p, EV_CHAN_BOSS)
    cond2 = make_xy_cond(SID_COND_BOSS_IMM, 486, 1, 10, 1, [3, [0, 2]])
    assert len(ev_b[5]) == 1, ev_b[5]
    ev_b[5].append(cond2)

    # 2) BOSS 行动前：262~267 若残存「停止行动」状态，直接清零，保证行动正常
    ev_act = find_in_sheets(p, EV_BOSS_ACTION)
    guard = [
        0, None, False, None, SID_EVENT_GUARD,
        [
            make_boss_seq_cmp(SID_COND_GE, 5, 262),
            make_boss_seq_cmp(SID_COND_LE, 3, 267),
        ],
        [
            [490, 78, None, SID_ACT_CLEAR, False, [
                [0, [0, 2]],
                [0, [0, 5]],
                [7, [0, 0]],
            ]],
        ],
        [],
    ]
    assert len(ev_act[7]) == 1 and ev_act[7][0][4] == 1790341283901959
    ev_act[7].insert(0, guard)

    json.dump(data, open(DST, 'w', encoding='utf-8'), ensure_ascii=False)
    print('saved', DST)


if __name__ == '__main__':
    main()
