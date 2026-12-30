#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.11.976 打包：10 个新增特性的正确触发动画（替换误用的「属性+1级」动画）。
19 条目：4 目录 + data.json + autoRuntime.js + 3 张独立图片 + 10 张新动画雪碧图。
时间戳：2026-12-30 13:35:00。
"""
import hashlib
import zipfile
from pathlib import Path

ROOT = Path('/workspace/work')
V891 = ROOT / 'v891'
SLIM = ROOT / 'slim' / 'assets' / 'www'
DATA = V891 / 'data_976.json'
AR = SLIM / 'autoRuntime.js'
IMG_DIR = SLIM / 'assets' / 'images'
OLD_IMGS = ['2539374749.webp', '3909617001.webp', '3909637001.webp']
NEW_IMGS = [f'39210001{i:02d}.webp' for i in range(1, 11)]
ZIP_OUT = ROOT / 'patch-3.11.976.zip'
ZIP_TIME = (2026, 12, 30, 13, 35, 0)

EXPECTED_MD5 = {
    'data.json': '1a0c09cf7e9df346130117631340de3b',
    'autoRuntime.js': '51fb335e8e4479299849883543984f7c',
    '2539374749.webp': '93e8b7bad663f67342afde9dd1144bc1',
    '3909617001.webp': '8b4482582fc0b156c8a612df371251a7',
    '3909637001.webp': '7ea6a11f6e8750d4fc0353ae4231f4d2',
    '3921000101.webp': 'b9abaf0fe1aff03dc9db062a2dfd851a',
    '3921000102.webp': '06f8c6a41280502347a3070a785a7cc7',
    '3921000103.webp': '89fa1681e837be50669aa6333a245fd3',
    '3921000104.webp': '8e96dcdfba3ca83528529aabb7dcff1e',
    '3921000105.webp': 'a99d923b70976e9f2a918b85ddc562d9',
    '3921000106.webp': 'f694635344cdd1e79737f41d0e51c1c5',
    '3921000107.webp': '6d3705acaa9cf3e38d2cab8d821ddc8a',
    '3921000108.webp': '9b53d0e9826382dcc4d0b88c633f17e1',
    '3921000109.webp': 'bbc38c272782962dccf9d7fa6e2086c5',
    '3921000110.webp': 'de4e9bac26ed7e9bdb2596fb62bbb308',
}


def md5(p: Path) -> str:
    h = hashlib.md5()
    with p.open('rb') as f:
        for chunk in iter(lambda: f.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


def main():
    assert (SLIM / 'data.json').read_bytes() == DATA.read_bytes()
    assert md5(DATA) == EXPECTED_MD5['data.json']
    assert md5(AR) == EXPECTED_MD5['autoRuntime.js']
    for n in OLD_IMGS + NEW_IMGS:
        p = IMG_DIR / n
        assert md5(p) == EXPECTED_MD5[n], n

    entries = [
        ('assets/www/data.json', DATA.read_bytes()),
        ('assets/www/autoRuntime.js', AR.read_bytes()),
    ]
    entries += [(f'assets/www/assets/images/{n}', (IMG_DIR / n).read_bytes())
                for n in OLD_IMGS + NEW_IMGS]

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
    z.close()
    print('data_976 md5:', md5(DATA), 'size:', DATA.stat().st_size)
    print('entries:', len(expected))
    print('zip md5:', md5(ZIP_OUT), 'size:', ZIP_OUT.stat().st_size)


if __name__ == '__main__':
    main()
