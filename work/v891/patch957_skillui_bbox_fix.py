#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.11.957 技能替换图标真机不显示根因修复（包围盒未刷新；只改 autoRuntime.js，data.json 同 v956）

真机现象：v3.11.956 后图标实例存在、visible=true、纹理也加载了，但屏幕上一个都画不出来。
根因：图标池预建在屏幕外 (-2000,-2000)，resetIcons 再隐藏到屏幕外、showIcon 用 place() 把 x/y
直接赋回槽位坐标；但引擎的 update_bbox() 只有在 bbox_changed 为真时才重算包围盒，直接改 x/y
不会置位，导致 ic.bbox 一直停在 (-2000,-2000)。渲染/剔除按包围盒判断，图标永远被当作屏幕外
内容剔除（文字不走这套剔除所以文字能显示）。
修复：place() 在 x/y 变化后调用引擎的 set_bbox_changed()（同时更新渲染单元与回调），再调用
update_bbox() 立即刷新包围盒；其它逻辑、零定时器设计不变。
"""
import hashlib
import shutil
import sys
import zipfile
from pathlib import Path

ROOT = Path('/workspace/work')
V891 = ROOT / 'v891'
SLIM = ROOT / 'slim' / 'assets' / 'www'
ZIP_OUT = ROOT / 'patch-3.11.957.zip'
ZIP_TIME = (2026, 12, 29, 0, 45, 0)
DATA_MD5 = '2568ee8d3036ed3ff9b48004a7d50424'
AR_MD5 = 'b369048a71c42312037ea0e2fbc527d6'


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
    data956 = V891 / 'data_956.json'
    data957 = V891 / 'data_957.json'
    assert md5(data956) == DATA_MD5, 'data_956 基线被改动'
    shutil.copyfile(data956, data957)

    ar = SLIM / 'autoRuntime.js'
    src = ar.read_text(encoding='utf-8')
    must = [
        'v3.11.957',
        'if (moved && typeof inst.set_bbox_changed === \'function\') inst.set_bbox_changed();',
        'if (typeof inst.update_bbox === \'function\') inst.update_bbox();',
        'bbox 一直停在屏幕外被剔除',
        "var ICON_PREFIX = '技能替换系别_';",
        "if (rt.__tqSkillUIIconLegacy && typeof param === 'string')",
        'for (var col = maxCol; col >= 1; col--)',
    ]
    for m in must:
        assert m in src, f'autoRuntime 缺少要点：{m}'
    for bad in ('function startIconGuard', '__tqSkillUIIconGuard', 'function scheduleRedrawCheck',
                '__tqSkillUIRedrawTimers', 'retryTimer', 'REDRAW_CHECK_MS',
                'function wrapCallAction', '__tqSkillUICallWrapped',
                'var fnCond = null;', 'cond === fnCond'):
        assert bad not in src, f'定时器/旧代码残留：{bad}'
    assert md5(ar) == AR_MD5, f'autoRuntime MD5 不符：{md5(ar)}'
    assert md5(data957) == DATA_MD5
    assert (SLIM / 'data.json').read_bytes() == data957.read_bytes(), 'slim data.json 与 data_957 不一致'

    build_zip(data957, ar)
    z = zipfile.ZipFile(ZIP_OUT)
    infos = [(i.filename, i.date_time) for i in z.infolist()]
    assert infos == [
        ('assets/', ZIP_TIME),
        ('assets/www/', ZIP_TIME),
        ('assets/www/data.json', ZIP_TIME),
        ('assets/www/autoRuntime.js', ZIP_TIME),
    ], f'zip 条目异常：{infos}'
    print('data_957.json MD5:', md5(data957), 'size:', data957.stat().st_size)
    print('autoRuntime.js MD5:', md5(ar), 'size:', ar.stat().st_size)
    print('patch-3.11.957.zip MD5:', md5(ZIP_OUT), 'size:', ZIP_OUT.stat().st_size)


if __name__ == '__main__':
    sys.exit(main())
