# -*- coding: utf-8 -*-
"""v3.11.939：元宵节界面两行字段再往下移动一点点（下移 4，x 不变）。

v938 位置：两行可见左缘 x=280；行1 中心 y≈622，行2 y≈650。
本版：整体下移 4（行间距 28 不变）→ 行1 中心 y≈626，行2 y≈654。
  · 行1：猜对灯谜说明(2669, uid4656) y 633→637；猜对灯谜数量文本(2671, uid4658) y 622→626
  · 行2：刷新卡文本(2721, uid5156, 左对齐) y 650→654；刷新卡数量(2720, uid5157) y 652→656；
         灯谜刷新卡_1(2719, uid5159) y 651→655
校验：v938 截图实测字段最低可见像素 y≈663，底部红框从 y≈682 开始；再下移 4 后最低约 667，仍余约 15px。
只改 data.json，autoRuntime.js 不变。
"""
import hashlib
import json
import sys
import zipfile
from pathlib import Path

SRC = 'data_938.json'
DST = 'data_939.json'

ROOT = Path('/workspace/work')
V891 = ROOT / 'v891'
SLIM = ROOT / 'slim' / 'assets' / 'www'
ZIP_OUT = ROOT / 'patch-3.11.939.zip'
ZIP_TIME = (2026, 12, 29, 0, 27, 0)

DY = 4.0

OLD = {
    4656: (373.376, 633.0),
    4658: (459.376, 622.0),
    5156: (394.101, 650.0),
    5157: (452.0, 652.0),
    5159: (485.0, 651.0),
}
EXPECT = {uid: (x, round(y + DY, 3)) for uid, (x, y) in OLD.items()}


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

    for uid, (ox, oy) in OLD.items():
        ins = by_uid[uid]
        assert abs(ins[0][0] - ox) < 1e-6 and abs(ins[0][1] - oy) < 1e-6, (uid, ins[0][:2])
        ins[0][1] = round(oy + DY, 3)
        assert (ins[0][0], ins[0][1]) == EXPECT[uid], (uid, ins[0][:2], EXPECT[uid])

    label1 = by_uid[4656]
    label2 = by_uid[5156]
    icon2 = by_uid[5159]
    assert label1[5][18] == 0 and label2[5][18] == 0
    assert abs((label1[0][0] - label1[0][3] / 2.0) - 280.0) < 0.01
    assert abs((label2[0][0] - label2[0][3] / 2.0) - 280.0) < 0.01
    print('moved:', {uid: (by_uid[uid][0][0], by_uid[uid][0][1]) for uid in OLD})
    print('left edges:', label1[0][0] - label1[0][3] / 2.0, label2[0][0] - label2[0][3] / 2.0)
    print('icon right:', icon2[0][0] + icon2[0][3] / 2.0)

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
    print('data_939.json MD5:', md5(data_path))
    print('autoRuntime.js MD5:', md5(ar), 'size:', ar.stat().st_size)
    print('patch-3.11.939.zip MD5:', md5(ZIP_OUT), 'size:', ZIP_OUT.stat().st_size)


if __name__ == '__main__':
    main()
