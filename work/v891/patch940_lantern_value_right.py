# -*- coding: utf-8 -*-
"""v3.11.940：元宵节界面「我有灯谜刷新卡」的值部分右移 4px。

只动值文本（刷新卡数量，uid5157）的 x：452 → 456；标签「我有灯谜刷新卡：」与刷新卡图标位置不变。
校验：值文字实际可见宽度约 16px（居中 x=452→456，右缘约 464）；图标可见左缘约 471，仍留约 7px 不重叠。
只改 data.json，autoRuntime.js 不变。
"""
import hashlib
import json
import zipfile
from pathlib import Path

SRC = 'data_939.json'
DST = 'data_940.json'

ROOT = Path('/workspace/work')
V891 = ROOT / 'v891'
SLIM = ROOT / 'slim' / 'assets' / 'www'
ZIP_OUT = ROOT / 'patch-3.11.940.zip'
ZIP_TIME = (2026, 12, 29, 0, 28, 0)

DX = 4.0
TARGET_UID = 5157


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

    val = by_uid[TARGET_UID]
    icon = by_uid[5159]
    label = by_uid[5156]
    assert abs(val[0][0] - 452.0) < 1e-6 and abs(val[0][1] - 656.0) < 1e-6, val[0][:2]
    val[0][0] = round(val[0][0] + DX, 3)
    assert val[0][0] == 456.0 and val[0][1] == 656.0, val[0][:2]

    # 文本实例外框自带内边距（宽 29.6），只看视觉上的文字宽度约 16px；与图标仍保持约 7px 可见间距
    assert val[0][0] + 10 <= icon[0][0] - 14, (val[0][0], icon[0][0])
    print('value moved:', (val[0][0], val[0][1]), 'visible approx gap:', (icon[0][0] - 14) - (val[0][0] + 10))
    print('label/icon unchanged:', (label[0][0], label[0][1]), (icon[0][0], icon[0][1]))

    with open(DST, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
    print('written', DST)

    data_path = V891 / DST
    slim_data = SLIM / 'data.json'
    slim_data.write_bytes(data_path.read_bytes())
    ar = SLIM / 'autoRuntime.js'
    assert md5(ar) == 'bb0c6bf4e7a5d3833adac9c65dd2f53c', 'autoRuntime.js 与 v3.11.934 不一致'
    build_zip(data_path, ar)
    z = zipfile.ZipFile(ZIP_OUT)
    infos = [(i.filename, i.date_time) for i in z.infolist()]
    assert infos == [
        ('assets/', ZIP_TIME),
        ('assets/www/', ZIP_TIME),
        ('assets/www/data.json', ZIP_TIME),
        ('assets/www/autoRuntime.js', ZIP_TIME),
    ], f'zip 条目异常：{infos}'
    print('data_940.json MD5:', md5(data_path))
    print('autoRuntime.js MD5:', md5(ar), 'size:', ar.stat().st_size)
    print('patch-3.11.940.zip MD5:', md5(ZIP_OUT), 'size:', ZIP_OUT.stat().st_size)


if __name__ == '__main__':
    main()
