#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.11.981 打包：重制 10 个新增特性发动动画样式。
累积补丁：4 目录条目 + data.json + autoRuntime.js + 13 张独立图片 = 19 条目。
时间戳：2026-12-30 14:45:00。
"""
import hashlib
import zipfile
from pathlib import Path

ROOT = Path('/workspace/work')
V891 = ROOT / 'v891'
SLIM = ROOT / 'slim' / 'assets' / 'www'
DATA = V891 / 'data_981.json'
AR = SLIM / 'autoRuntime.js'
IMG_DIR = SLIM / 'assets' / 'images'
IMG_MD5 = [
    ('2539374749.webp', '93e8b7bad663f67342afde9dd1144bc1'),
    ('3909617001.webp', '8b4482582fc0b156c8a612df371251a7'),
    ('3909637001.webp', '7ea6a11f6e8750d4fc0353ae4231f4d2'),
    ('3921000101.webp', 'f8a5af98abaf588ebc71839a57691cbf'),
    ('3921000102.webp', 'a17a11fc2903909629094de51f6e0767'),
    ('3921000103.webp', 'ed0606d01da73aaf519133a9f72a5743'),
    ('3921000104.webp', '7df5ccd643f0e584c3c9a74b32842403'),
    ('3921000105.webp', '02652941eb16a1170a52c813bcfdbc40'),
    ('3921000106.webp', '384a19ff937faddaa03368a5502aa8c4'),
    ('3921000107.webp', 'dd60f7a938758ab68567410e0080f365'),
    ('3921000108.webp', '3066da4a6ac86a38f827df57a3b4200a'),
    ('3921000109.webp', '18d93f970c0ae44be373462a397402ca'),
    ('3921000110.webp', '40d635e8db3e4c9d4270bd6bdc4418bd'),
]
ZIP_OUT = ROOT / 'patch-3.11.981.zip'
ZIP_TIME = (2026, 12, 30, 14, 45, 0)
DATA_MD5 = '2f08ad0bbb7d51b6b4833d6efa07be7c'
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
    for name, m in IMG_MD5:
        p = IMG_DIR / name
        assert md5(p) == m, p
        imgs.append(p)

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
    for p, (_, m) in zip(imgs, IMG_MD5):
        assert hashlib.md5(z.read(f'assets/www/assets/images/{p.name}')).hexdigest() == m
    z.close()
    print('data md5:', DATA_MD5, 'size:', DATA.stat().st_size)
    print('entries:', len(expected))
    print('zip md5:', md5(ZIP_OUT), 'size:', ZIP_OUT.stat().st_size)


if __name__ == '__main__':
    main()
