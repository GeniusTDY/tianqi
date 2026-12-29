# -*- coding: utf-8 -*-
"""v3.11.949：元宵节界面「我有元宵币」的数值字号稍微调大一点点。

基于 v3.11.948：
- 元宵币数量文本 `元宵币数量文本`(4652)：Text 插件字号 20 → 22（simsun.ttf 不变）
- 位置 (702,517)、标签/冒号/图标/其他文本均不变
只改 data.json，autoRuntime.js 保持 v3.11.934 基线。
"""
import hashlib
import json
import zipfile
from pathlib import Path

SRC = 'data_948.json'
DST = 'data_949.json'

ROOT = Path('/workspace/work')
V891 = ROOT / 'v891'
SLIM = ROOT / 'slim' / 'assets' / 'www'
ZIP_OUT = ROOT / 'patch-3.11.949.zip'
ZIP_TIME = (2026, 12, 29, 0, 37, 0)

VAL_UID = 4652
NEW_SIZE = 22
ORIG_AR_MD5 = 'bb0c6bf4e7a5d3833adac9c65dd2f53c'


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
    data = json.load(open(SRC, encoding='utf-8'))
    p = data['project']
    lay = p[5][62]
    assert lay[0] == '元宵节界面', lay[0]
    by_uid = {}
    for layer in lay[6]:
        for ins in layer[14]:
            by_uid[ins[2]] = ins

    val = by_uid[VAL_UID]
    assert val[5][2] == 'simsun.ttf' and val[5][3] == 20, val[5][:4]
    assert val[0][:2] == [702.0, 517.0], val[0][:2]
    val[5][3] = NEW_SIZE
    assert val[5][3] == 22
    print('value font size:', val[5][2], val[5][3], 'pos:', val[0][:2])

    data_path = V891 / DST
    with open(data_path, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
    (SLIM / 'data.json').write_bytes(data_path.read_bytes())
    print('written', data_path)

    ar = SLIM / 'autoRuntime.js'
    assert md5(ar) == ORIG_AR_MD5, 'autoRuntime.js 与 v3.11.934 不一致'
    build_zip(data_path, ar)
    z = zipfile.ZipFile(ZIP_OUT)
    infos = [(i.filename, i.date_time) for i in z.infolist()]
    assert infos == [
        ('assets/', ZIP_TIME),
        ('assets/www/', ZIP_TIME),
        ('assets/www/data.json', ZIP_TIME),
        ('assets/www/autoRuntime.js', ZIP_TIME),
    ], f'zip 条目异常：{infos}'
    print('data_949.json MD5:', md5(data_path))
    print('autoRuntime.js MD5:', md5(ar), 'size:', ar.stat().st_size)
    print('patch-3.11.949.zip MD5:', md5(ZIP_OUT), 'size:', ZIP_OUT.stat().st_size)


if __name__ == '__main__':
    main()
