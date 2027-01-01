#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.11.1002 打包：阿波罗之印（3921000108）收敛版：保留原版墨渍/橙红边/火焰纹章/纹理，只做局部轻度降扰+轻量紫色双调+轻锐化；其余保持 v998。

累积补丁：4 目录条目 + data.json + autoRuntime.js + 15 张独立图片 = 21 条目。
时间戳：2027-01-01 01:00:00。
"""
import hashlib
import zipfile
from pathlib import Path

ROOT = Path('/workspace/work')
V891 = ROOT / 'v891'
SLIM = ROOT / 'slim' / 'assets' / 'www'
DATA = V891 / 'data_1002.json'
AR = SLIM / 'autoRuntime.js'
IMG_DIR = SLIM / 'assets' / 'images'
IMG_MD5 = [
    ('2539374749.webp', '93e8b7bad663f67342afde9dd1144bc1'),
    ('3909617001.webp', '8b4482582fc0b156c8a612df371251a7'),
    ('3909637001.webp', '7ea6a11f6e8750d4fc0353ae4231f4d2'),
    ('3921000101.webp', 'c34d6fb9fb7e3542e742e543cf8ac540'),
    ('3921000102.webp', '5d5dff5d7568ea8b452275e0d02a0722'),
    ('3921000103.webp', 'c89043e4fc795c6e9317d2c45c71220d'),
    ('3921000104.webp', '552c08d657aca7148dc5e22bd7ff8339'),
    ('3921000105.webp', 'f3eed87cc33f8cce1324b93f86d8e67a'),
    ('3921000106.webp', 'bd1581338abe5a41a6eff018c9200daf'),
    ('3921000107.webp', '3f0bf2d6d1b74c74d53812eb41ded03a'),
    ('3921000108.webp', '79303f0ede77b72f00f44cd6e4a82827'),
    ('3921000109.webp', 'ba362656b93e3e73125e245e36c5f90d'),
    ('3921000110.webp', '2e1e2e76d134465415344250fa110309'),
    ('3921000111.webp', 'bb5b0d2eaa39c9dc7c19eddaca4696fc'),
    ('3921000112.webp', '2642c79a2f70075418ebe345694a82bc'),
]
ZIP_OUT = ROOT / 'patch-3.11.1002.zip'
ZIP_TIME = (2027, 1, 1, 1, 20, 0)
DATA_MD5 = 'd0725f929107b8fe72291bbe219eaff9'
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
    imgs = []
    for name, expected in IMG_MD5:
        p = IMG_DIR / name
        assert md5(p) == expected, p
        imgs.append(p)

    entries = [
        ('assets/www/data.json', DATA.read_bytes()),
        ('assets/www/autoRuntime.js', AR.read_bytes()),
    ] + [(f'assets/www/assets/images/{p.name}', p.read_bytes()) for p in imgs]

    with zipfile.ZipFile(ZIP_OUT, 'w') as zf:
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

    with zipfile.ZipFile(ZIP_OUT) as z:
        expected = ['assets/', 'assets/www/', 'assets/www/assets/', 'assets/www/assets/images/'] + [e[0] for e in entries]
        assert [i.filename for i in z.infolist()] == expected
        assert all(i.date_time == ZIP_TIME for i in z.infolist())
        assert z.read('assets/www/data.json') == DATA.read_bytes()
        assert z.read('assets/www/autoRuntime.js') == AR.read_bytes()
        for p, (_, expected_md5) in zip(imgs, IMG_MD5):
            assert hashlib.md5(z.read(f'assets/www/assets/images/{p.name}')).hexdigest() == expected_md5

    print('data md5:', DATA_MD5, 'size:', DATA.stat().st_size)
    print('entries:', len(expected))
    print('zip md5:', md5(ZIP_OUT), 'size:', ZIP_OUT.stat().st_size)


if __name__ == '__main__':
    main()
