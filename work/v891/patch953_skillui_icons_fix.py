#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.11.953 技能替换界面属性（系别）图标修复（只改 autoRuntime.js；data.json 同 v3.11.951/952）

现象：v3.11.952 后技能名/威力/PP 与顺序恢复正常，但卡片左侧属性图标全部不见了。
原因：游戏在打开/切换背包、选中亚比时会全局 Destroy「系别图标」族实例（含技能替换层的图标），
      打开时摆好的图标之后又被清掉。
修复：打开技能界面后启动 150ms 轻量守护 startIconGuard（仅技能层可见时检查）：
      发现应有图标数量不符 / 实例被毁 / 被隐藏，就 ensurePool 补建并用 assignIcons 重新摆回；
      技能层隐藏后不做任何事。
"""
import hashlib
import shutil
import sys
import zipfile
from pathlib import Path

ROOT = Path('/workspace/work')
V891 = ROOT / 'v891'
SLIM = ROOT / 'slim' / 'assets' / 'www'
ZIP_OUT = ROOT / 'patch-3.11.953.zip'
ZIP_TIME = (2026, 12, 29, 0, 41, 0)
DATA_MD5 = 'fb4d860fe07c56490bc2bb992b4ef8e5'
AR_MD5 = '38e9c11b2a4f440492f9e80b91a1a3dd'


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
    data952 = V891 / 'data_952.json'
    data953 = V891 / 'data_953.json'
    assert md5(data952) == DATA_MD5, 'data_952 基线被改动'
    shutil.copyfile(data952, data953)

    ar = SLIM / 'autoRuntime.js'
    src = ar.read_text(encoding='utf-8')
    must = [
        'v3.11.953',
        'function assignIcons(p, st)',
        'function expectedIconKeys(p, st)',
        'function startIconGuard(rt)',
        'rt.__tqSkillUIIconGuard = window.setInterval',
        'startIconGuard(rt);',
        'for (var col = maxCol; col >= 1; col--)',
        'function wrapCallAction()',
    ]
    for m in must:
        assert m in src, f'autoRuntime 缺少要点：{m}'
    assert md5(ar) == AR_MD5, f'autoRuntime MD5 不符：{md5(ar)}'
    assert md5(data953) == DATA_MD5
    assert (SLIM / 'data.json').read_bytes() == data953.read_bytes(), 'slim data.json 与 data_953 不一致'

    build_zip(data953, ar)
    z = zipfile.ZipFile(ZIP_OUT)
    infos = [(i.filename, i.date_time) for i in z.infolist()]
    assert infos == [
        ('assets/', ZIP_TIME),
        ('assets/www/', ZIP_TIME),
        ('assets/www/data.json', ZIP_TIME),
        ('assets/www/autoRuntime.js', ZIP_TIME),
    ], f'zip 条目异常：{infos}'
    print('data_953.json MD5:', md5(data953))
    print('autoRuntime.js MD5:', md5(ar), 'size:', ar.stat().st_size)
    print('patch-3.11.953.zip MD5:', md5(ZIP_OUT), 'size:', ZIP_OUT.stat().st_size)


if __name__ == '__main__':
    sys.exit(main())
