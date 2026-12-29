#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.11.932 技能替换界面「加载时预生成」设备兼容修复（仅 autoRuntime.js 改动，data.json 与 929/930/931 相同）

v3.11.931 在本地无头环境全对，但真机截图仍有个别卡片文字空白：
原因：拦截 CallFunction("技能替换界面设置") 时比较了 window.drama.plugins_.Function 的
条件函数引用；部分真机引擎构建拿不到/挂不到同一个对象，拦截静默失效 → 原事件函数照常
执行（销毁重建 + 老 bug 重现）。

本版修法（仍只改 autoRuntime.js，不改 data.json）：
  · 拦截 CallFunction 只按第三参数（函数名，转小写）匹配，不再依赖 window.drama / 插件对象；
    匹配后无论内部是否异常都返回 true，绝不回落到原销毁重建函数；
  · 文本刷新统一走 SetText + updateTextLayout，并校验 layout.lines/blocks 是否真的生成了
    文字块；缺失时强制补排版（兜底直接写 layout.text / 调 layout.doLayout，必要时补
    layout.width/height）——与 v930 在真机验证过的排版兜底一致；
  · 打开后的下一帧（setTimeout 60ms，仅一次、不循环）再做一次可见文本排版校验，
    防止个别实例首帧未完成文字块生成；不是每帧扫描；
  · typeByName 增加 types_by_index 回退，避免个别构建 rt.types 缺失；
  · __TQ_READY__ 在 rt.trigger 未就绪时返回 false 自动重试，避免装不上钩子。
"""
import hashlib
import shutil
import sys
import zipfile
from pathlib import Path

ROOT = Path('/workspace/work')
V891 = ROOT / 'v891'
SLIM = ROOT / 'slim' / 'assets' / 'www'
ZIP_OUT = ROOT / 'patch-3.11.932.zip'
ZIP_TIME = (2026, 12, 29, 0, 20, 0)


def md5(p: Path) -> str:
    h = hashlib.md5()
    with p.open('rb') as f:
        for chunk in iter(lambda: f.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


def build_zip(data_path: Path, ar_path: Path):
    zf = zipfile.ZipFile(ZIP_OUT, 'w')
    for d in ('assets/', 'assets/www/'):
        zi = zipfile.ZipInfo(d, ZIP_TIME)
        zi.external_attr = 1107099664
        zi.internal_attr = 0
        zi.create_system = 3
        zi.create_version = 20
        zi.extract_version = 20
        zi.flag_bits = 0
        zi.compress_type = zipfile.ZIP_STORED
        zf.writestr(zi, b'')
    for name, src in (('assets/www/data.json', data_path), ('assets/www/autoRuntime.js', ar_path)):
        zi = zipfile.ZipInfo(name, ZIP_TIME)
        zi.external_attr = 2175008768
        zi.internal_attr = 0
        zi.create_system = 3
        zi.create_version = 20
        zi.extract_version = 20
        zi.flag_bits = 0
        zi.compress_type = zipfile.ZIP_DEFLATED
        zf.writestr(zi, src.read_bytes(), compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
    zf.close()


def main():
    data929 = V891 / 'data_929.json'
    data932 = V891 / 'data_932.json'
    assert md5(data929) == '5af83c4e5ec57c20ecab03eca711aca0', 'data_929 基线被改动'
    shutil.copyfile(data929, data932)

    ar = SLIM / 'autoRuntime.js'
    src = ar.read_text(encoding='utf-8')
    must = [
        'v3.11.932',
        'window.__TQ_SKILLUI_PREBUILD__',
        'window.__TQ_SKILLUI_UPDATE__',
        'function ensurePool',
        'function updateSkillUI',
        'function computeState',
        'function layoutHasBlocks',
        'function relayoutText',
        'function refreshVisibleTexts',
        'function scheduleRedrawCheck',
        "typeof param === 'string' && param.toLowerCase() === target",
        '系别图标',
    ]
    for m in must:
        assert m in src, f'autoRuntime 缺少要点：{m}'
    for old in ('__TQ_SKILLBOX_HEAL__', 'repairText', 'computeExpect', 'plugins_.Function.prototype.cnds.OnFunction'):
        assert old not in src, f'旧逻辑残留：{old}'

    assert md5(SLIM / 'data.json') == md5(data932), 'slim data.json 与 data_932 不一致'

    build_zip(data932, ar)
    z = zipfile.ZipFile(ZIP_OUT)
    infos = [(i.filename, i.date_time) for i in z.infolist()]
    assert infos == [
        ('assets/', ZIP_TIME),
        ('assets/www/', ZIP_TIME),
        ('assets/www/data.json', ZIP_TIME),
        ('assets/www/autoRuntime.js', ZIP_TIME),
    ], f'zip 条目异常：{infos}'
    print('data_932.json MD5:', md5(data932))
    print('autoRuntime.js MD5:', md5(ar), 'size:', ar.stat().st_size)
    print('patch-3.11.932.zip MD5:', md5(ZIP_OUT), 'size:', ZIP_OUT.stat().st_size)


if __name__ == '__main__':
    sys.exit(main())
