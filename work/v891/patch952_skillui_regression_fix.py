#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.11.952 技能替换界面真机回归修复（只改 autoRuntime.js；data.json 不变）

现象（用户真机截图）：技能替换界面又出现随机卡片技能名/威力/PP 空白，且已学习技能
顺序与原版相反（新学会的被挤到后面甚至被挤掉），说明 934 重构后的接管路径在真机上
仍然没有稳定生效/文本仍有空白。

本版修改 autoRuntime.js：
  1) 已学习技能遍历改回列号从大到小（与事件表 114 原版一致），最多前 9 个；
  2) showText 首轮没生成文字块就立刻补排版；打开后 60/200/500/1000ms 多次校验，
     缺文字块补排版、有文字块也强制重绘；
  3) resetIcons 先把本层全部系别图标（含布局预制残留）隐藏并移出屏幕，再按本轮摆回，
     空槽位不再残留旧图标；
  4) 拦截双保险：除 runtime.trigger 外再包一层 Function 插件 CallFunction 动作，
     并在 __TQ_READY__ 之后每 200ms 轮询补装（装上即停，最多 20s）。
"""
import hashlib
import shutil
import sys
import zipfile
from pathlib import Path

ROOT = Path('/workspace/work')
V891 = ROOT / 'v891'
SLIM = ROOT / 'slim' / 'assets' / 'www'
ZIP_OUT = ROOT / 'patch-3.11.952.zip'
ZIP_TIME = (2026, 12, 29, 0, 40, 0)
DATA_MD5 = 'fb4d860fe07c56490bc2bb992b4ef8e5'
AR_MD5 = 'a840d70eb9d6b55f8e5e3c4c1c9b136e'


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
    data951 = V891 / 'data_951.json'
    data952 = V891 / 'data_952.json'
    assert md5(data951) == DATA_MD5, 'data_951 基线被改动'
    shutil.copyfile(data951, data952)

    ar = SLIM / 'autoRuntime.js'
    src = ar.read_text(encoding='utf-8')
    must = [
        'v3.11.952',
        'REDRAW_CHECK_MS = [60, 200, 500, 1000]',
        'for (var col = maxCol; col >= 1; col--)',
        'function wrapCallAction()',
        'acts.__tqSkillUICallWrapped',
        'if (readyOk || ++retryN >= 100) window.clearInterval(retryTimer);',
        'if (!layoutHasBlocks(inst)) relayoutText(rt, inst);',
        '全部图标先隐藏并移出屏幕（含布局预制残留的图标）',
    ]
    for m in must:
        assert m in src, f'autoRuntime 缺少要点：{m}'
    assert md5(ar) == AR_MD5, f'autoRuntime MD5 不符：{md5(ar)}'
    assert md5(data952) == DATA_MD5
    assert (SLIM / 'data.json').read_bytes() == data952.read_bytes(), 'slim data.json 与 data_952 不一致'

    build_zip(data952, ar)
    z = zipfile.ZipFile(ZIP_OUT)
    infos = [(i.filename, i.date_time) for i in z.infolist()]
    assert infos == [
        ('assets/', ZIP_TIME),
        ('assets/www/', ZIP_TIME),
        ('assets/www/data.json', ZIP_TIME),
        ('assets/www/autoRuntime.js', ZIP_TIME),
    ], f'zip 条目异常：{infos}'
    print('data_952.json MD5:', md5(data952))
    print('autoRuntime.js MD5:', md5(ar), 'size:', ar.stat().st_size)
    print('patch-3.11.952.zip MD5:', md5(ZIP_OUT), 'size:', ZIP_OUT.stat().st_size)


if __name__ == '__main__':
    sys.exit(main())
