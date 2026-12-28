# -*- coding: utf-8 -*-
"""v3.11.922：修复元宵节「今日灯谜」进度重进游戏后被重置为 10 的问题。

根因：元宵节界面 OnLayoutStart 首次生成 10 条今日灯谜的 While 循环里，只在每次迭代
保存了「今日灯谜进度1」，没有像「灯谜刷新」那样把 `灯谜生成变量` 存到 LocalStorage
键 `生成变量`。于是从未点过「刷新灯谜」的存档，重进游戏后 `灯谜生成变量` 回到默认 0，
再进元宵节界面时生成循环会再次执行，把今日灯谜全部覆盖成「空闲」并写回存档，
「今日剩余灯谜」就变回 10（已猜对灯谜数量、元宵币、刷新卡是单独存的所以不受影响）。

修复：在首次生成循环的保存子事件里，补上 `SetItem("生成变量", var[灯谜生成变量])`，
与「灯谜刷新」完全一致；循环结束时 生成变量=10 会被持久化，重进游戏后循环不再执行。
"""
import json

SRC = 'data_921.json'
DST = 'data_922.json'

SAVE_EVENT_SID = 1772516925618000   # 元宵节界面 group10 生成循环内「保存今日灯谜进度1」子事件
NEW_ACTION_UID = 1796009221000001


def find_group_with_sid(x, sid, out):
    if isinstance(x, list):
        if len(x) >= 7 and x[0] == 0 and x[1] is None and x[4] == sid and isinstance(x[6], list):
            out.append(x)
            return
        for it in x:
            if isinstance(it, list):
                find_group_with_sid(it, sid, out)


def main():
    data = json.load(open(SRC, encoding='utf-8'))
    p = data['project']
    sheets = p[6]
    # 定位 元宵节界面<builtin> 事件表
    sheet = None
    for sh in sheets:
        if isinstance(sh, list) and len(sh) > 1 and sh[0] == '元宵节界面<builtin>':
            sheet = sh
            break
    assert sheet is not None
    hits = []
    find_group_with_sid(sheet[1], SAVE_EVENT_SID, hits)
    assert len(hits) == 1, len(hits)
    ev = hits[0]
    acts = ev[6]
    # 已有保存今日灯谜进度1，确认还没保存生成变量
    raw = json.dumps(acts, ensure_ascii=False)
    assert '今日灯谜进度1' in raw
    assert '"生成变量"' not in raw, 'already patched?'
    # 参考「灯谜刷新」里的同款动作结构
    new_action = [32, 133, None, NEW_ACTION_UID, False,
                  [[1, [2, '生成变量']], [7, [23, '灯谜生成变量']]]]
    acts.append(new_action)
    # 确认 UID 全数据唯一
    assert json.dumps(p, ensure_ascii=False).count(str(NEW_ACTION_UID)) == 1
    with open(DST, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
    print('patched, actions now:', json.dumps(acts, ensure_ascii=False))


if __name__ == '__main__':
    main()
