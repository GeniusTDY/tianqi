# -*- coding: utf-8 -*-
"""v3.11.898 第六轮彻底排查修复：
1) 天火噬/暴风之翼 玩家侧伤害钩子 P3 中灵锋之噬被动条件写死为 (1>1)（恒假），
   暴击时丢失 8% 暴击伤害加成；改为 (玩家状态=='暴击')，与标准暴击闪避判断一致。
2) 把天火噬/暴风之翼（重算基础伤害）与龙流破碎（按负面状态+120）6 个钩子从
   特殊伤害型技能结算函数末尾移到最前，避免重算/追加时绕过前面的全局修正
   （战狂+15%、赎罪之境-25%、念力壁-50%、无畏-30%、坚韧意志-15%、神之庇护免疫、
   龙之逆鳞免疫、BOSS134 伤害限制、伤害上限 20000、天启之塔等）。
"""
import json

SRC = 'data_896.json'
DST = 'data_897.json'

FUNC_PLAYER = 1790341283891238      # 特殊伤害型技能结算
FUNC_BOSS = 1790341283891456        # 特殊伤害型技能结算(BOSS)

PLAYER_HOOK_SIDS = [1924000000021041, 1924000000021049, 1924000000021058]  # 天火噬/暴风之翼/龙流破碎
BOSS_HOOK_SIDS = [1924000000001281, 1924000000001289, 1924000099000004]    # 天火噬/暴风之翼/龙流破碎
PLAYER_P3_SIDS = [1924000000021041, 1924000000021049]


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


def replace_expr(node, old, new):
    """递归把表达式 old 替换为 new，返回替换次数。"""
    cnt = 0
    if isinstance(node, list):
        for i, v in enumerate(node):
            if isinstance(v, list):
                if v == old:
                    node[i] = new
                    cnt += 1
                else:
                    cnt += replace_expr(v, old, new)
    return cnt


def main():
    data = json.load(open(SRC, encoding='utf-8'))
    p = data['project']
    sheets = p[6]

    # ---------- 1. 修复灵锋之噬被动死条件 (1>1) ----------
    old_expr = [16, [0, 1], [0, 1]]              # 1 > 1
    new_expr = [12, [23, '玩家状态'], [2, '暴击']]  # 玩家状态 == '暴击'
    fixed = 0
    for sid in PLAYER_P3_SIDS:
        ev = find_event(sheets, sid)
        assert ev is not None, sid
        n = replace_expr(ev[6], old_expr, new_expr)
        print('fix passive sid', sid, 'replaced', n)
        assert n == 1, (sid, n)
        fixed += n
    print('passive fixed total', fixed)

    # ---------- 2. 钩子前移 ----------
    def move_to_front(func_sid, sids):
        ev = find_event(sheets, func_sid)
        assert ev is not None, func_sid
        children = ev[7]
        picked = []
        rest = []
        for se in children:
            if isinstance(se, list) and len(se) > 4 and se[4] in sids:
                picked.append(se)
            else:
                rest.append(se)
        found_sids = [se[4] for se in picked]
        assert set(found_sids) == set(sids), (func_sid, found_sids)
        # 保持期望顺序
        picked.sort(key=lambda se: sids.index(se[4]))
        ev[7] = picked + rest
        print('reorder func', func_sid, 'moved', [se[4] for se in picked])

    move_to_front(FUNC_PLAYER, PLAYER_HOOK_SIDS)
    move_to_front(FUNC_BOSS, BOSS_HOOK_SIDS)

    json.dump(data, open(DST, 'w', encoding='utf-8'), ensure_ascii=False)
    print('saved', DST)


if __name__ == '__main__':
    main()
