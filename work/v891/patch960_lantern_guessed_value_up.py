#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.11.960 元宵节界面「已猜对灯谜数量」的值整体上移 2px（只改 data.json 实例 4658）

布局 62「元宵节界面」→ 界面布置 图层：`猜对灯谜数量文本`(uid 4658, 对象 2671)
当前位置 (459.376, 626)，y 626 → 624；标签 `猜对灯谜说明`(4656) 与刷新卡一行不变。
补丁包沿用 v3.11.959 的 7 条目结构（data.json + autoRuntime.js 基线 + 独立立绘图片 + 4 目录），
时间戳 2026-12-29 00:48:00。
"""
import hashlib
import json
import shutil
import zipfile
from pathlib import Path

ROOT = Path('/workspace/work')
V891 = ROOT / 'v891'
SLIM = ROOT / 'slim' / 'assets' / 'www'
DATA_959 = V891 / 'data_959.json'
DATA_960 = V891 / 'data_960.json'
IMG = SLIM / 'assets' / 'images' / '2539374749.webp'
ZIP_OUT = ROOT / 'patch-3.11.960.zip'
ZIP_TIME = (2026, 12, 29, 0, 48, 0)

DATA959_MD5 = '9d370bf4864b76048b885d73b034a9dd'
AR_MD5 = 'b369048a71c42312037ea0e2fbc527d6'
IMG_MD5 = '93e8b7bad663f67342afde9dd1144bc1'


def md5(p: Path) -> str:
    h = hashlib.md5()
    with p.open('rb') as f:
        for chunk in iter(lambda: f.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


def build_zip(data_path: Path, ar_path: Path, img_path: Path):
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
        ('assets/www/data.json', data_path),
        ('assets/www/autoRuntime.js', ar_path),
        ('assets/www/assets/images/2539374749.webp', img_path),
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
    assert md5(DATA_959) == DATA959_MD5, 'data_959 基线被改动'
    data = json.load(open(DATA_959, encoding='utf-8'))
    lay = data['project'][5][62]
    assert lay[0] == '元宵节界面', lay[0]
    hit = None
    for layer in lay[6]:
        for ins in layer[14]:
            if isinstance(ins, list) and len(ins) > 5 and ins[2] == 4658:
                hit = ins
    assert hit is not None and hit[1] == 2671
    pos = hit[0]
    assert pos[0] == 459.376 and pos[1] == 626.0, pos[:2]
    pos[1] = 624.0

    with open(DATA_960, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
    (SLIM / 'data.json').write_bytes(DATA_960.read_bytes())

    ar = SLIM / 'autoRuntime.js'
    assert md5(ar) == AR_MD5, 'autoRuntime.js 不是 v957/v959 基线'
    assert md5(IMG) == IMG_MD5, '2539374749.webp 不是 v959 图片'

    build_zip(DATA_960, ar, IMG)
    z = zipfile.ZipFile(ZIP_OUT)
    infos = [(i.filename, i.date_time) for i in z.infolist()]
    assert infos == [
        ('assets/', ZIP_TIME),
        ('assets/www/', ZIP_TIME),
        ('assets/www/assets/', ZIP_TIME),
        ('assets/www/assets/images/', ZIP_TIME),
        ('assets/www/data.json', ZIP_TIME),
        ('assets/www/autoRuntime.js', ZIP_TIME),
        ('assets/www/assets/images/2539374749.webp', ZIP_TIME),
    ], infos
    assert z.read('assets/www/data.json') == DATA_960.read_bytes()
    assert z.read('assets/www/autoRuntime.js') == ar.read_bytes()
    assert z.read('assets/www/assets/images/2539374749.webp') == IMG.read_bytes()
    z.close()

    print('4658 pos:', pos[:5])
    print('data_960 md5:', md5(DATA_960), 'size:', DATA_960.stat().st_size)
    print('autoRuntime md5:', md5(ar), 'image md5:', md5(IMG))
    print('zip md5:', md5(ZIP_OUT), 'size:', ZIP_OUT.stat().st_size)


if __name__ == '__main__':
    main()
