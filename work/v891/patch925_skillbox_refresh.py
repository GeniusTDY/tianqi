# -*- coding: utf-8 -*-
"""v3.11.925：技能替换界面刷新优化（蓝框/文字偶尔未刷出、系别图标残留）。

排查结论（sheet 114「亚比技能系统」→ 函数「技能替换界面设置」sid 1767281990081000）：
1) 每次打开界面都会 Destroy 并重新 CreateObject 已学习技能按钮(1550)、
   替换界面技能名_1/威力_1/PP_1(1556/1558/1560)，但**从不销毁 系别图标(对象族 2327)**：
   每次打开新建 4 左 + N 右 系别图标，旧图标永远留在「技能替换」层叠在最下面。
   一旦某个技能本轮没刷出蓝框/文字，旧图标仍留在原槽位 → 看上去就是“只剩图标、
   没有蓝框和文字”（截图现象），同时实例/纹理引用无限泄漏。
2) xfButton 插件 onCreate 只在创建那一刻取一次动画帧图片：
   buttonImgMap[name] = xf.getAnimationByName(type, name).frames[0].texture_img
   帧图片是异步预加载的；若创建时还没加载完，buttonImgMap 全是 undefined，
   之后 updateFrame 永远不会给按钮 xfImage 设 source → 蓝框空白且不会自愈
   （只有关掉重开重建按钮才会恢复）。代码层看护见 autoRuntime.js
   __TQ_SKILLBOX_HEAL__（补齐 texture 映射 / 重设 source / 文本重绘 / 槽位不一致重试）。

数据修复（本脚本）：
在「技能替换界面设置」最前面（For 之前）插入一个子事件：
  条件：系别图标(2327).IsOnLayer(层 "技能替换")
  动作：Destroy 系别图标(2327)
只清本层残留的系别图标（不动背包等其它层的），保证每次打开本层图标 = 本轮新建的
4 左 + N 右，不再有上一轮旧图标残留/累积。
"""
import json

SRC = 'data_924.json'
DST = 'data_925.json'

FUNC_SID = 1767281990081000
FAMILY_ICON = 2327        # 系别图标（对象族，成员 20 个系别 Sprite）
CND_IS_ON_LAYER = 122     # Sprite.IsOnLayer
ACT_DESTROY = 57          # Sprite.Destroy

SID_CLEAN = 1796009250000001
UID_COND = 1796009250000002
UID_ACT = 1796009250000003


def main():
    data = json.load(open(SRC, encoding='utf-8'))
    p = data['project']

    sh114 = [s for s in p[6] if isinstance(s, list) and len(s) > 1 and s[0] == '亚比技能系统'][0]
    groups = [g for g in sh114[1] if isinstance(g, list) and len(g) > 4 and g[4] == FUNC_SID]
    assert len(groups) == 1
    func = groups[0]
    # 确认是「技能替换界面设置」函数
    assert any(isinstance(c, list) and c[0] == 30 and c[1] == 32 for c in func[5])

    raw = json.dumps(p, ensure_ascii=False)
    for uid in (SID_CLEAN, UID_COND, UID_ACT):
        assert str(uid) not in raw, uid
    assert all(not (isinstance(se, list) and len(se) > 4 and se[4] == SID_CLEAN) for se in func[7])

    # 子事件：系别图标(2327) 在「技能替换」层 → Destroy
    # 条件元组格式: [obj, cndRef, null, 0(triggerFlag必须0), looping, inverted, isstatic, sid, fasttrigger, params]
    clean = [
        0, None, False, None, SID_CLEAN,
        [[FAMILY_ICON, CND_IS_ON_LAYER, None, 0, False, False, False, UID_COND, False,
          [[5, [2, '技能替换']]]]],
        [[FAMILY_ICON, ACT_DESTROY, None, UID_ACT, False]],
        [],
    ]
    # 插在函数子事件最前面（g[6] 的 Destroy 动作之后、For「替换界面文本设置1」之前执行）
    func[7].insert(0, clean)

    with open(DST, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
    print('ok; inserted sub-event at func[7][0]: sid=%d cond=%d act=%d' % (SID_CLEAN, UID_COND, UID_ACT))


if __name__ == '__main__':
    main()
