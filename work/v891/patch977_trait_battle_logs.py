#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.11.977：为新增特性补齐右下角「对战」详情播报。

背景：v976 修复了 10 个新增特性的触发动画，但其中 6 个特性触发时
右下角对战详情没有任何文字记录（炎王/帝龙/狼王/修罗/阿波罗/炎阳之印）；
其余 4 个（四吸丸子/乾坤令/奇灵之印/宫主之印）经属性提升/降低/保护属性/
不可提升属性已自带播报。本补丁按其他特性的同名播放链路，在 6 个分支的
动作表中追加两条标准单段记录：

  单段记录_追加表现('玩家播报名字设置', 0*10)
  单段记录_追加表现('多段表现_输出文本', '<效果文本>+换行', 0*9)

它们会在回合末表现消费链中被按顺序执行为绿色名字前缀 + 效果文本。
"""
import json
from pathlib import Path

ROOT = Path('/workspace/work')
V891 = ROOT / 'v891'
SLIM = ROOT / 'slim' / 'assets' / 'www'
SRC = V891 / 'data_976.json'
DST = V891 / 'data_977.json'

TRAIT_ROOT_SID = 1790341283907511  # sheet56 战斗流程 ev63 回合末数值_特性效果

TRAIT_TEXTS = {
    '炎王之印': '下回合技能威力提升75%',
    '帝龙之印': '3回合内免疫异常',
    '狼王之印': '下回合攻击附加300固定伤害',
    '修罗之印': '回复500点体力',
    '阿波罗之印': '下回合每次攻击附加75固定伤害',
    '炎阳之印': '下回合伤害翻倍',
}


def walk(ev, out):
    if isinstance(ev, list) and len(ev) >= 5:
        out.append(ev)
        for se in (ev[7] if len(ev) > 7 and isinstance(ev[7], list) else []):
            if isinstance(se, list):
                walk(se, out)


def make_log_actions(name_sid, text_sid, text):
    name_act = [30, 30, None, name_sid, False, [
        [1, [2, '单段记录_追加表现']],
        [13, [7, [2, '玩家播报名字设置']]] + [[7, [0, 0]] for _ in range(10)],
    ]]
    text_act = [30, 30, None, text_sid, False, [
        [1, [2, '单段记录_追加表现']],
        [13, [7, [2, '多段表现_输出文本']], [7, [10, [2, text], [19, 84]]]]
        + [[7, [0, 0]] for _ in range(9)],
    ]]
    return name_act, text_act


def main():
    raw = SRC.read_text(encoding='utf-8')
    P = json.loads(raw)['project']

    # 定位 sheet56 ev63 根事件
    all_ev = {}
    for si, sh in enumerate(P[6]):
        if isinstance(sh, list) and len(sh) > 1 and isinstance(sh[1], list):
            for e in sh[1]:
                out = []
                walk(e, out)
                for ev in out:
                    if len(ev) > 4 and isinstance(ev[4], int):
                        all_ev[ev[4]] = (si, ev)
    assert TRAIT_ROOT_SID in all_ev
    root_si, root = all_ev[TRAIT_ROOT_SID]
    assert root_si == 56

    next_sid = 1924700000000100

    def gen_sid():
        nonlocal next_sid
        while str(next_sid) in raw:
            next_sid += 1
        sid = next_sid
        next_sid += 1
        return sid

    for tname, text in TRAIT_TEXTS.items():
        # 找到 trait 分支事件
        branches = [ch for ch in root[7]
                    if isinstance(ch, list) and tname in json.dumps(ch[5], ensure_ascii=False)]
        assert len(branches) == 1, (tname, len(branches))
        branch = branches[0]
        # 找到分支下的触发子事件（带 Chance 与动作）
        triggers = [ch for ch in branch[7]
                    if isinstance(ch, list) and len(ch) > 6 and isinstance(ch[6], list) and ch[6]]
        assert len(triggers) == 1, (tname, len(triggers))
        trig = triggers[0]
        # 幂等校验
        s = json.dumps(trig[6], ensure_ascii=False)
        assert '多段表现_输出文本' not in s, tname
        # 确认已有播报名字/输出文本消费链支持（防御性）
        assert '玩家播报名字设置' in raw and '多段表现_输出文本' in raw
        name_act, text_act = make_log_actions(gen_sid(), gen_sid(), text)
        trig[6].extend([name_act, text_act])
        print(tname, 'branch', branch[4], 'trigger', trig[4],
              'actions', len(trig[6]), '->', text)

    out = {'project': P}
    DST.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    (SLIM / 'data.json').write_bytes(DST.read_bytes())
    print('ok data_977 size', DST.stat().st_size)


if __name__ == '__main__':
    main()
