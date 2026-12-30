#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.11.974 打包：修复来回切换点击特性时描述始终停留在第一个的问题。
9 条目：4 目录 + data.json + autoRuntime.js + 3 张独立图片。
时间戳：2026-12-30 13:15:00。
"""
import hashlib
import zipfile
from pathlib import Path

ROOT = Path('/workspace/work')
V891 = ROOT / 'v891'
SLIM = ROOT / 'slim' / 'assets' / 'www'
DATA = V891 / 'data_974.json'
AR = SLIM / 'autoRuntime.js'
IMGS = [
    SLIM / 'assets' / 'images' / '2539374749.webp',
    SLIM / 'assets' / 'images' / '3909617001.webp',
    SLIM / 'assets' / 'images' / '3909637001.webp',
]
ZIP_OUT = ROOT / 'patch-3.11.974.zip'
ZIP_TIME = (2026, 12, 30, 13, 15, 0)
AR_MD5 = '1d3bfc26e1c44dd352a55b317a4664db'
IMG_MD5 = [
    '93e8b7bad663f67342afde9dd1144bc1',
    '8b4482582fc0b156c8a612df371251a7',
    '7ea6a11f6e8750d4fc0353ae4231f4d2',
]


def md5(p: Path) -> str:
    h = hashlib.md5()
    with p.open('rb') as f:
        for chunk in iter(lambda: f.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


def main():
    for src, dst in ((V891 / 'data_974.json', SLIM / 'data.json'),):
        assert dst.read_bytes() == src.read_bytes()
    data_md5 = md5(DATA)
    assert md5(AR) == AR_MD5
    for p, m in zip(IMGS, IMG_MD5):
        assert md5(p) == m

    entries = [
        ('assets/www/data.json', DATA.read_bytes()),
        ('assets/www/autoRuntime.js', AR.read_bytes()),
    ] + [(f'assets/www/assets/images/{p.name}', p.read_bytes()) for p in IMGS]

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
    z.close()
    print('data_974 md5:', data_md5, 'size:', DATA.stat().st_size)
    print('autoRuntime md5:', AR_MD5)
    print('zip md5:', md5(ZIP_OUT), 'size:', ZIP_OUT.stat().st_size)


if __name__ == '__main__':
    main()
