#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.11.930 技能替换界面文本内容级自愈（仅 autoRuntime.js 改动，data.json 与 929 相同）

现象（v3.11.929 录屏）：打开技能替换界面后，偶发某一张已学习技能卡的 3 个动态文本
（技能名_1 / 威力_1 / PP_1）整体空白；v925 看护每个槽位只做“数量/槽位不一致就整界面
重跑设置函数”，每次重建又会随机丢一张卡的 3 个文本，重跑 2 次仍卡在最后一张。

本版在 autoRuntime.js 的技能替换看护里加入内容级修复（不改事件表数据）：
  · 按 亚比数据(1494) / 技能学习(1544) / 通用技能信息(1543) / 亚比携带技能数组 复算
    当前宠物每个槽位应有的 技能名 / 威力 / PP；
  · 逐槽位检查 3 个文本实例：缺失就直接 rt.createInstance 在原槽位补建（原本就在
    同一帧由事件 CreateObject 创建；补建的名字文本同步写回 instance_vars[0]=槽位，
    保证点击选卡 PickByComparison 正常）；存在但文本为空/不对、布局空行、不在层
    绘制列表或不可见，则原地 SetText + updateTextLayout + need_text_redraw 修好；
  · 不再因文本数量不齐反复重跑设置函数；只有按钮本身缺失/槽位乱（整卡没建出来）
    或数组异常时才补跑，每次打开最多 2 次（30 tick 冷却）；
  · 保留/增强 v925：蓝框纹理晚到补回、按钮绘制列表/可见性修复、新一轮刷新文本强制
    重绘、右侧同槽位残留旧系别图标去重销毁。
"""
import hashlib
import shutil
import sys
from pathlib import Path

ROOT = Path('/workspace/work')
V891 = ROOT / 'v891'
SLIM = ROOT / 'slim' / 'assets' / 'www'


def md5(p: Path) -> str:
    h = hashlib.md5()
    with p.open('rb') as f:
        for chunk in iter(lambda: f.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


def main():
    data929 = V891 / 'data_929.json'
    data930 = V891 / 'data_930.json'
    assert md5(data929) == '5af83c4e5ec57c20ecab03eca711aca0', 'data_929 基线被改动'
    shutil.copyfile(data929, data930)

    ar = SLIM / 'autoRuntime.js'
    src = ar.read_text(encoding='utf-8')
    must = [
        'v3.11.930 内容级修复',
        'computeExpect',
        'repairText',
        'rt.createInstance(type, layer, tx, ty, false, true)',
        '亚比携带技能数组',
    ]
    for m in must:
        assert m in src, f'autoRuntime 缺少要点：{m}'
    # 旧版“文本数量不齐就重建”的散弹逻辑不应再直接触发重建
    assert 'if(!ok && S.retries<2' not in src, '旧版散弹重建逻辑仍存在'

    assert md5(SLIM / 'data.json') == md5(data930), 'slim data.json 与 data_930 不一致'
    print('data_930.json MD5:', md5(data930))
    print('autoRuntime.js MD5:', md5(ar), 'size:', ar.stat().st_size)


if __name__ == '__main__':
    sys.exit(main())
