#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.11.980 打包：修复近期补丁包漏带特性动画图片导致加载卡 99%。

根因：补丁 zip 是自 v3.11.921 起的累积叠加层，应始终包含 921 之后新增/改动的
全部独立图片。v976 新增了 10 张特性发动动画图（3921000101~3921000110.webp），
但 v977/v978/v979 打包时又退回只带旧的 3 张图片；在缺少这 10 张图的基线/重装环境
上覆盖最新补丁后，data.json 引用的图片缺失，引擎预加载 9120 项中失败的 10 项
始终无法完成（进度约 99.89% 显示为 99%），表现为启动一直卡 99%。

本版补丁重新带上累积的 13 张独立图片（3 张旧图 + 10 张特性动画图），
data.json 与 autoRuntime.js 沿用 v3.11.979 内容不变。
条目数：4 个目录条目 + data.json + autoRuntime.js + 13 张图片 = 19 条目。
时间戳：2026-12-30 14:15:00。
"""
import hashlib
import zipfile
from pathlib import Path

ROOT = Path('/workspace/work')
V891 = ROOT / 'v891'
SLIM = ROOT / 'slim' / 'assets' / 'www'
DATA = V891 / 'data_979.json'
AR = SLIM / 'autoRuntime.js'
IMG_DIR = SLIM / 'assets' / 'images'
IMG_NAMES = [
    '2539374749.webp',
    '3909617001.webp',
    '3909637001.webp',
] + [f'39210001{i:02d}.webp' for i in range(1, 11)]
IMG_MD5 = [
    '93e8b7bad663f67342afde9dd1144bc1',
    '8b4482582fc0b156c8a612df371251a7',
    '7ea6a11f6e8750d4fc0353ae4231f4d2',
    'b9abaf0fe1aff03dc9db062a2dfd851a',
    '06f8c6a41280502347a3070a785a7cc7',
    '89fa1681e837be50669aa6333a245fd3',
    '8e96dcdfba3ca83528529aabb7dcff1e',
    'a99d923b70976e9f2a918b85ddc562d9',
    'f694635344cdd1e79737f41d0e51c1c5',
    '6d3705acaa9cf3e38d2cab8d821ddc8a',
    '9b53d0e9826382dcc4d0b88c633f17e1',
    'bbc38c272782962dccf9d7fa6e2086c5',
    'de4e9bac26ed7e9bdb2596fb62bbb308',
]
ZIP_OUT = ROOT / 'patch-3.11.980.zip'
ZIP_TIME = (2026, 12, 30, 14, 15, 0)
DATA_MD5 = '0d88b866ad0e9e60641e28ec1e68cd6e'
AR_MD5 = 'a5782d03e58ac54d9f7680362f8baabe'


def md5(p: Path) -> str:
    h = hashlib.md5()
    with p.open('rb') as f:
        for chunk in iter(lambda: f.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


def main():
    assert (SLIM / 'data.json').read_bytes() == DATA.read_bytes()
    assert md5(DATA) == DATA_MD5
    assert md5(AR) == AR_MD5
    assert len(IMG_NAMES) == len(IMG_MD5) == 13
    imgs = [IMG_DIR / n for n in IMG_NAMES]
    for p, m in zip(imgs, IMG_MD5):
        assert md5(p) == m, p

    entries = [
        ('assets/www/data.json', DATA.read_bytes()),
        ('assets/www/autoRuntime.js', AR.read_bytes()),
    ] + [(f'assets/www/assets/images/{p.name}', p.read_bytes()) for p in imgs]

    zf = zipfile.ZipFile(ZIP_OUT, 'w')
    for d in ('assets/', 'assets/www/', 'assets/www/assets/', 'assets/www/assets/images/'):
        zi = zipfile.ZipInfo(d, ZIP_TIME)
        zi.external_attr = 1107099664
        zi.internal_attr = 0
        zi.create_system = 3
        zi.create_version = 20
        zi.extract_version = 20
        zi.flag_bits = 0
        zi.compress_type = zipfile.ZIP_STORED
        zf.writestr(zi, b'')
    for name, raw in entries:
        zi = zipfile.ZipInfo(name, ZIP_TIME)
        zi.external_attr = 2175008768
        zi.internal_attr = 0
        zi.create_system = 3
        zi.create_version = 20
        zi.extract_version = 20
        zi.flag_bits = 0
        zi.compress_type = zipfile.ZIP_DEFLATED
        zf.writestr(zi, raw, compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
    zf.close()

    z = zipfile.ZipFile(ZIP_OUT)
    expected = ['assets/', 'assets/www/', 'assets/www/assets/', 'assets/www/assets/images/'] + [e[0] for e in entries]
    assert [i.filename for i in z.infolist()] == expected
    assert all(i.date_time == ZIP_TIME for i in z.infolist())
    assert z.read('assets/www/data.json') == DATA.read_bytes()
    assert z.read('assets/www/autoRuntime.js') == AR.read_bytes()
    for p, m in zip(imgs, IMG_MD5):
        assert hashlib.md5(z.read(f'assets/www/assets/images/{p.name}')).hexdigest() == m
    z.close()
    print('data_979 md5:', DATA_MD5, 'size:', DATA.stat().st_size)
    print('autoRuntime md5:', AR_MD5)
    print('images:', len(imgs))
    print('entries:', len(expected))
    print('zip md5:', md5(ZIP_OUT), 'size:', ZIP_OUT.stat().st_size)


if __name__ == '__main__':
    main()
