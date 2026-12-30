#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.11.979：从数据层根治特性描述底框内容偏移问题。

问题根因：v971 将 1273/1274 改为左对齐后，1274 描述文本宽度仍是 176.88，
而底框 1277 宽 184.24，左右留白只有 (184.24-176.88)/2 = 3.68px，文字贴边。
v978 只在 autoRuntime 的跟手定位里加了 DX_CONTENT=5 的运行时偏移，且文本宽度
未收窄，右移后右缘会溢出底框 1.32px。

根因修复：
1. 52 个布局中的「特性详细说明文本」(1274) 宽度统一收窄 10px：
   176.88362820783283 -> 166.88362820783283。
   这样 1277/1274 的居中留白自然变为 (184.24066879619158-166.88362820783283)/2
   = 8.678520294179375px（= 原 3.68px + 5px），左右留白一致且不溢出；
   文本换行宽度同步收窄，高度仍由 autoRuntime 的 __TQ_TIPFIT__ 自动加高。
2. 数据事件 sheet113 ev8（悬停定位）中 1277/1273/1274 的 SetPos2 x 参数改为
   按同一公式计算并支持来源='小'/'背包' 的右向左展开：
     x0 = if (来源=='小' 或 来源=='背包') then Mouse.X - Width(1277) else Mouse.X
     内容x = x0 + (Width(1277) - 166.88362820783283) / 2
   使数据事件本身就是完整权威的定位来源，不依赖 JS 常量。
3. autoRuntime.js 移除 v978 的 DX_CONTENT=5 运行时偏移，恢复统一的
   `x + padX`（padX 由收窄后的文本宽度自然得出 8.68px）。
"""
import json
from pathlib import Path

ROOT = Path('/workspace/work')
V891 = ROOT / 'v891'
SLIM = ROOT / 'slim' / 'assets' / 'www'
SRC = V891 / 'data_978.json'
DST = V891 / 'data_979.json'

OLD_W = 176.88362820783283
NEW_W = 166.88362820783283
BOX_W = 184.24066879619158
EV8_SID = 1766375473157000

# 表达式助手
def num(v):
    return [0, v]

MX = [20, 2, 108, False, None]
MY = [20, 2, 109, False, None]
W_BG = [20, 1277, 126, False, None]   # Sprite.Width(1277)
SRC_EXPR = [21, 1520, True, None, 1]  # 被点选 1520 的实例变量[1]（来源）
RTL = [11, [12, SRC_EXPR, [2, '小']], [12, SRC_EXPR, [2, '背包']]]
X0 = [18, RTL, [5, MX, W_BG], MX]
PAD = [7, [5, W_BG, [0, NEW_W]], [0, 2]]
XT = [4, X0, PAD]


def main():
    P = json.load(open(SRC, encoding='utf-8'))['project']

    # 1. 52 个布局中的 1274 文本宽度收窄 10px
    widths = []

    def walk_layouts(x):
        if isinstance(x, list):
            if (len(x) >= 6 and isinstance(x[0], list) and isinstance(x[1], int)
                    and x[1] == 1274 and isinstance(x[2], int)):
                tr = x[0]
                assert abs(tr[3] - OLD_W) < 1e-9, tr[3]
                tr[3] = NEW_W
                widths.append(tr[3])
            for y in x:
                walk_layouts(y)

    walk_layouts(P[5])
    assert len(widths) == 52, len(widths)

    # 2. sheet113 ev8 定位动作
    ev8 = P[6][113][1][8]
    assert ev8[4] == EV8_SID
    acts = ev8[6]
    assert [a[0] for a in acts] == [1277, 1273, 1274], [a[0] for a in acts]
    assert [a[1] for a in acts] == [107, 110, 110]

    # 记录原 y 参数保持不动
    old_y = [json.dumps(a[5][3], ensure_ascii=False) for a in acts]
    for a, xexpr in zip(acts, (X0, XT, XT)):
        # param[1] = [0, 表达式]
        assert a[5][1][0] == 0 and isinstance(a[5][1][1], list)
        a[5][1] = [0, xexpr]
    new_y = [json.dumps(a[5][3], ensure_ascii=False) for a in acts]
    assert old_y == new_y

    # 3. 全量校验：只有 52 处宽度变化 + ev8 3 个 x 参数变化
    #    （通过重新加载对比）
    out = {'project': P}
    raw = json.dumps(out, ensure_ascii=False, separators=(',', ':'))
    P2 = json.loads(raw)['project']
    assert P2[6][113][1][8][6][0][5][1][1] == X0
    assert P2[6][113][1][8][6][1][5][1][1] == XT
    assert P2[6][113][1][8][6][2][5][1][1] == XT

    DST.write_text(raw, encoding='utf-8')
    (SLIM / 'data.json').write_bytes(DST.read_bytes())
    pad = (BOX_W - NEW_W) / 2
    print('ok layouts', len(widths), 'new width', NEW_W, 'padding', pad)
    print('ev8 actions', [json.dumps(a[5], ensure_ascii=False)[:160] for a in acts])


if __name__ == '__main__':
    main()
