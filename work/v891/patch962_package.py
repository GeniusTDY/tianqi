#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.11.962 打包：内置新 APK（超纪元1.2.1）独有的 5 个紫色特性
（四灵之印/众神之印/炎阳之印/究极之印/星神之眼）。
补丁包沿用累积规则（自 v3.11.921 起点叠加）：
4 个目录条目 + data.json + autoRuntime.js + 独立图片 2539374749.webp、3909617001.webp，共 8 条目。
时间戳递增：v3.11.962 = 2026-12-29 00:50:00。
"""
import hashlib
import zipfile
from pathlib import Path

ROOT = Path('/workspace/work')
V891 = ROOT / 'v891'
SLIM = ROOT / 'slim' / 'assets' / 'www'
DATA_962 = V891 / 'data_962.json'
AR = SLIM / 'autoRuntime.js'
IMG1 = SLIM / 'assets' / 'images' / '2539374749.webp'
IMG2 = SLIM / 'assets' / 'images' / '3909617001.webp'
ZIP_OUT = ROOT / 'patch-3.11.962.zip'
ZIP_TIME = (2026, 12, 29, 0, 50, 0)

DATA962_MD5 = '500f6e2dbc8b1f87eed1931d16dccba6'
AR_MD5 = 'b369048a71c42312037ea0e2fbc527d6'
IMG1_MD5 = '93e8b7bad663f67342afde9dd1144bc1'
IMG2_MD5 = '8b4482582fc0b156c8a612df371251a7'


def md5(p: Path) -> str:
    h = hashlib.md5()
    with p.open('rb') as f:
        for chunk in iter(lambda: f.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


def build_zip():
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
    for name, src in (
        ('assets/www/data.json', DATA_962),
        ('assets/www/autoRuntime.js', AR),
        ('assets/www/assets/images/2539374749.webp', IMG1),
        ('assets/www/assets/images/3909617001.webp', IMG2),
    ):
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
    assert md5(DATA_962) == DATA962_MD5, 'data_962 校验失败'
    assert md5(SLIM / 'data.json') == DATA962_MD5, 'slim data.json 与 data_962 不一致'
    assert md5(AR) == AR_MD5, 'autoRuntime.js 不是 v957/v959 基线'
    assert md5(IMG1) == IMG1_MD5, '2539374749.webp 不是 v959 图片'
    assert md5(IMG2) == IMG2_MD5, '3909617001.webp 不是 v961 图集'

    build_zip()
    z = zipfile.ZipFile(ZIP_OUT)
    expected = [
        ('assets/', ZIP_TIME),
        ('assets/www/', ZIP_TIME),
        ('assets/www/assets/', ZIP_TIME),
        ('assets/www/assets/images/', ZIP_TIME),
        ('assets/www/data.json', ZIP_TIME),
        ('assets/www/autoRuntime.js', ZIP_TIME),
        ('assets/www/assets/images/2539374749.webp', ZIP_TIME),
        ('assets/www/assets/images/3909617001.webp', ZIP_TIME),
    ]
    infos = [(i.filename, i.date_time) for i in z.infolist()]
    assert infos == expected, infos
    assert z.read('assets/www/data.json') == DATA_962.read_bytes()
    assert z.read('assets/www/autoRuntime.js') == AR.read_bytes()
    assert z.read('assets/www/assets/images/2539374749.webp') == IMG1.read_bytes()
    assert z.read('assets/www/assets/images/3909617001.webp') == IMG2.read_bytes()
    z.close()
    print('data_962 md5:', md5(DATA_962), 'size:', DATA_962.stat().st_size)
    print('zip md5:', md5(ZIP_OUT), 'size:', ZIP_OUT.stat().st_size)


if __name__ == '__main__':
    main()
