# -*- coding: utf-8 -*-
"""v3.11.911：
- 回退 v3.11.910 对「停止行动」的误伤（停止行动对任何 BOSS 都应生效，恢复 ★禅定咒 原逻辑）；
- 在 添加异常状态 的敌方(BOSS)分支加硬条件：BOSS 序号 262~267 时禁止附加任何异常状态，
  不再只依赖 487 免疫数组，保证这 6 只 BOSS 真正免疫 11 种异常（束缚等）。
"""
import json

SRC = 'data_908.json'   # v3.11.909（未含 v3.11.910 对停止行动的改动）
DST = 'data_910.json'   # v3.11.911

# 添加异常状态 -> 敌方亚比局内异常状态 写入块（Param2=='BOSS' 且未混乱改写时的正常分支）
EV_ADD_ENEMY = 1790341283913583
SID_COND_GUARD = 1924000000009310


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
    assert SID_COND_GUARD not in existing, SID_COND_GUARD

    seq = [20, 481, 42, False, None, [[0, 3], [23, "BOSS出战列表指针"]]]
    # (seq-262)*(seq-267) > 0：不在 262~267 范围内才允许附加异常
    expr = [6, [5, seq, [0, 262]], [5, seq, [0, 267]]]
    cond = [-1, 41, None, 0, False, False, False, SID_COND_GUARD, False, [
        [7, expr],
        [8, 4],
        [7, [0, 0]],
    ]]

    ev = find_in_sheets(p, EV_ADD_ENEMY)
    assert [c[0] for c in ev[5][:5]] == [487, 487, 487, 459, 459], ev[5]
    ev[5].append(cond)

    json.dump(data, open(DST, 'w', encoding='utf-8'), ensure_ascii=False)
    print('saved', DST)


if __name__ == '__main__':
    main()
