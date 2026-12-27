# -*- coding: utf-8 -*-
"""v3.11.899 第七轮排查修复：
把 4 只亚比剩余的 3 组技能伤害钩子（圣·羽 / 龙牙破击 / 闪灵充能）从
特殊伤害型技能结算 / (BOSS) 函数末尾移到最前面，与 v3.11.898 已经前移的
天火噬 / 暴风之翼 / 龙流破碎 统一：
- 圣·羽（21046/1284）：连续叠加威力倍率在全局修正之前生效；
- 龙牙破击（21062/21071）：30% 概率 1.2 倍伤害在全局修正之前生效；
- 闪灵充能（21067/21076）：下回合数码系威力翻倍在全局修正之前生效；
避免这些倍率绕过 免疫致零 / 玩家伤害上限 20000 -> rand(1500,3001) / 其它全局顺序修正。
六龙审判 1293 不属于这 4 只亚比，保持原位不动。
"""
import json

SRC = 'data_897.json'
DST = 'data_898.json'

FUNC_PLAYER = 1790341283891238      # 特殊伤害型技能结算
FUNC_BOSS = 1790341283891456        # 特殊伤害型技能结算(BOSS)

PLAYER_FRONT = [
    1924000000021041,  # 天火噬
    1924000000021046,  # 圣·羽
    1924000000021049,  # 暴风之翼
    1924000000021058,  # 龙流破碎
    1924000000021062,  # 龙牙破击
    1924000000021067,  # 闪灵充能
]
BOSS_FRONT = [
    1924000000001281,  # 天火噬
    1924000000001284,  # 圣·羽
    1924000000001289,  # 暴风之翼
    1924000099000004,  # 龙流破碎
    1924000000021071,  # 龙牙破击
    1924000000021076,  # 闪灵充能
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


def move_to_front(sheets, func_sid, sids):
    ev = find_event(sheets, func_sid)
    assert ev is not None, func_sid
    children = ev[7]
    picked, rest = [], []
    for se in children:
        if isinstance(se, list) and len(se) > 4 and se[4] in sids:
            picked.append(se)
        else:
            rest.append(se)
    found = [se[4] for se in picked]
    assert set(found) == set(sids), (func_sid, found)
    picked.sort(key=lambda se: sids.index(se[4]))
    ev[7] = picked + rest
    print('reorder func', func_sid, 'front =', [se[4] for se in picked], 'total', len(ev[7]))


def main():
    data = json.load(open(SRC, encoding='utf-8'))
    sheets = data['project'][6]
    move_to_front(sheets, FUNC_PLAYER, PLAYER_FRONT)
    move_to_front(sheets, FUNC_BOSS, BOSS_FRONT)
    json.dump(data, open(DST, 'w', encoding='utf-8'), ensure_ascii=False)
    print('saved', DST)


if __name__ == '__main__':
    main()
