# -*- coding: utf-8 -*-
"""v3.11.936：元宵节界面两行字段从 v935 位置再往左下移动。

v935 位置：两行文字可见左缘 x=320；行1 文字中心 y≈598，行2 y≈626。
本版：整体左移 40、下移 14（行间距 28 不变）→ 左缘 x=280，行1 中心 y≈612，行2 y≈640。
  · 行1：猜对灯谜说明(2669, uid4656) (413.376,609)→(373.376,623)
         猜对灯谜数量文本(2671, uid4658) (499.376,598)→(459.376,612)
  · 行2：刷新卡文本(2721, uid5156, 左对齐) (434.101,626)→(394.101,640)
         刷新卡数量(2720, uid5157) (492,628)→(452,642)
         灯谜刷新卡_1(2719, uid5159) (525,627)→(485,641)
校验：两行文字左缘仍对齐 x=280；行2 最右图标右缘 503 < 龙魂挑战按钮左缘 558.5；
      行2 文字底约 651 < 底部红框约 668。
只改 data.json，autoRuntime.js 不变。
"""
import hashlib
import json
import sys
import zipfile
from pathlib import Path

SRC = 'data_935.json'
DST = 'data_936.json'

ROOT = Path('/workspace/work')
V891 = ROOT / 'v891'
SLIM = ROOT / 'slim' / 'assets' / 'www'
ZIP_OUT = ROOT / 'patch-3.11.936.zip'
ZIP_TIME = (2026, 12, 29, 0, 24, 0)

DX = -40.0
DY = 14.0

EXPECT = {
    4656: (373.376, 623.0),
    4658: (459.376, 612.0),
    5156: (394.101, 640.0),
    5157: (452.0, 642.0),
    5159: (485.0, 641.0),
}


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

    old = {
        4656: (413.376, 609.0),
        4658: (499.376, 598.0),
        5156: (434.101, 626.0),
        5157: (492.0, 628.0),
        5159: (525.0, 627.0),
    }
    for uid, (ox, oy) in old.items():
        ins = by_uid[uid]
        assert abs(ins[0][0] - ox) < 1e-6 and abs(ins[0][1] - oy) < 1e-6, (uid, ins[0][:2])
        ins[0][0] = round(ox + DX, 3)
        ins[0][1] = round(oy + DY, 3)
        assert (ins[0][0], ins[0][1]) == EXPECT[uid], (uid, ins[0][:2], EXPECT[uid])

    label1 = by_uid[4656]
    label2 = by_uid[5156]
    icon2 = by_uid[5159]
    assert label1[5][18] == 0 and label2[5][18] == 0
    assert abs((label1[0][0] - label1[0][3] / 2.0) - 280.0) < 0.01
    assert abs((label2[0][0] - label2[0][3] / 2.0) - 280.0) < 0.01
    assert icon2[0][0] + icon2[0][3] / 2.0 < 558.5 - 10
    print('moved:', {uid: (by_uid[uid][0][0], by_uid[uid][0][1]) for uid in old})
    print('left edges:', label1[0][0] - label1[0][3] / 2.0, label2[0][0] - label2[0][3] / 2.0)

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
    print('data_936.json MD5:', md5(data_path))
    print('autoRuntime.js MD5:', md5(ar), 'size:', ar.stat().st_size)
    print('patch-3.11.936.zip MD5:', md5(ZIP_OUT), 'size:', ZIP_OUT.stat().st_size)


if __name__ == '__main__':
    main()
