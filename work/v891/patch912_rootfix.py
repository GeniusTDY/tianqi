# -*- coding: utf-8 -*-
"""v3.11.912：回退 v3.11.911 的“按序号硬拦”，改回与所有免疫 BOSS 完全一致的 487 免疫机制，
并堵住能让 487 免疫被旧快照冲掉的真正漏洞（战斗结算记录 2271 为跨战斗持久数组）。

改动（以 data_908.json = v3.11.909 为底）：
1. 不加任何按序号判断写入的补丁（v3.11.911 的 1924000000009310 自然不存在），
   添加异常状态 / ★禅定咒 保持原生逻辑：停止行动对任何 BOSS 有效，异常状态统一由 487 判定。
2. 战斗系统 OnLayoutStart 重置事件 1790908138626042：追加清零 战斗结算记录 96,1、96,2
   （每场战斗的行动槽/快照进度从 0 开始，不沿用上一场残留值）。
3. 战斗流程_刷新当前回合 1790912619909071：增加条件 At(战斗结算记录,96,1) >= 1，
   本场尚未开始行动预计算时不允许用上一场/空快照覆盖当前战斗状态。
4. 回合快照_恢复 1790341283906777：动作末尾追加 CALL BOSS免疫规则_按序号应用()，
   任何快照恢复（刷新回合/行动播放）之后立刻按当前 BOSS 序号重放与其它免疫 BOSS 完全相同的
   免疫配置，避免旧快照里的 487 把 -2 覆盖回 -1。
"""
import json

SRC = '/workspace/work/v891/data_908.json'
DST = '/workspace/work/v891/data_912.json'

SID_RESET_961 = 1924000000009121
SID_RESET_962 = 1924000000009122
SID_REFRESH_COND = 1924000000009123
SID_RESTORE_CALL = 1924000000009124
NEW_SIDS = (SID_RESET_961, SID_RESET_962, SID_REFRESH_COND, SID_RESTORE_CALL)


def get_event(node, sid):
    if isinstance(node, list):
        if len(node) >= 5 and node[4] == sid and isinstance(node[0], int):
            return node
        for v in node:
            if isinstance(v, list):
                r = get_event(v, sid)
                if r is not None:
                    return r
    return None


def collect_all_ids(node, out):
    if isinstance(node, list):
        for v in node:
            if isinstance(v, int):
                out.add(v)
            elif isinstance(v, list):
                collect_all_ids(v, out)


def main():
    root = json.load(open(SRC, encoding='utf-8'))
    p = root['project']

    ids = set()
    collect_all_ids(p[6], ids)
    for s in NEW_SIDS:
        assert s not in ids, ('sid conflict', s)

    # --- 1. 战斗系统 OnLayoutStart 重置事件：加 96,1 / 96,2 清零 ---
    ev0 = get_event(p[6], 1790908138626042)
    assert ev0 is not None, 'missing OnLayoutStart reset event'
    acts = ev0[6]
    assert any(a[0] == 2271 and a[1] == 78 for a in acts)
    assert not any(a[0] == 2271 and a[1] == 78 and a[5][1][1] == [0, 1] for a in acts), 'already patched?'
    acts.append([2271, 78, None, SID_RESET_961, False, [[0, [0, 96]], [0, [0, 1]], [7, [0, 0]]]])
    acts.append([2271, 78, None, SID_RESET_962, False, [[0, [0, 96]], [0, [0, 2]], [7, [0, 0]]]])
    print('added snapshot counter reset ->', len(acts))

    # --- 2. 战斗流程_刷新当前回合：加条件 96,1 >= 1 ---
    ev1 = get_event(p[6], 1790912619909071)
    assert ev1 is not None and ev1[4] == 1790912619909071
    assert ev1[5] == [], 'unexpected conds'
    ev1[5].append([-1, 41, None, 0, False, False, False, SID_REFRESH_COND, False,
                   [[7, [20, 2271, 42, False, None, [[0, 96], [0, 1]]]], [8, 5], [7, [0, 1]]]])
    print('added refresh guard cond')

    # --- 3. 回合快照_恢复：末尾追加 CALL BOSS免疫规则_按序号应用() ---
    ev2 = get_event(p[6], 1790341283906777)
    assert ev2 is not None and ev2[4] == 1790341283906777
    acts2 = ev2[6]
    assert len(acts2) == 255, len(acts2)
    acts2.append([30, 30, None, SID_RESTORE_CALL, False,
                  [[1, [2, "BOSS免疫规则_按序号应用"]], [13]]])
    print('appended rule re-apply call, acts ->', len(acts2))

    json.dump(root, open(DST, 'w', encoding='utf-8'), ensure_ascii=False)
    print('saved', DST)


if __name__ == '__main__':
    main()
