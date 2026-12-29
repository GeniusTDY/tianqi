# -*- coding: utf-8 -*-
"""v3.11.935：把元宵节界面两行字段移到红线处，且两行左对齐（前者在上）。

字段：
  行1「已猜对灯谜数量：N」：猜对灯谜说明(2669, uid4656) + 猜对灯谜数量文本(2671, uid4658)
  行2「我有灯谜刷新卡：N」+ 刷新卡图标：刷新卡文本(2721, uid5156) + 刷新卡数量(2720, uid5157) + 灯谜刷新卡_1(2719, uid5159)

位置（布局 62 元宵节界面，布局坐标系 1200×700）：
  · 两行文字可见左缘统一对齐到 x=320（在左下原字段与中间「龙魂挑战」按钮 558.5..653.5 之间的空白区，
    行2 最右的刷新卡图标到 543，离按钮仍有约 15px）；
  · 行1 文字垂直中心约 y=598，行2 约 y=626（两行间距 28，约等于红线的上下两行位置）；
  · 字段内部相对间距保持原样：
      行1 标签左对齐(0)，标签盒宽 186.752 → 中心 x = 320 + 186.752/2 = 413.376；
          数值框中心相对标签盒左边界偏移 326 - (240 - 186.752/2) = 179.376 → x = 499.376；
          整体下移 39（标签 y 570→609，数值 y 559→598，保持标签/数值原有上下对齐关系）。
      行2 标签水平对齐由居中(1)改为左对齐(0)，盒宽 228.201 → 中心 x = 320 + 228.201/2 = 434.101（文字左缘=320）；
          数值/图标沿用相对文字左缘的偏移（原居中时文字左缘=931-80=851）：
          数值 x 1023→492（偏移 172），图标 x 1056→525（偏移 205）；
          整体下移 93（标签 y 533→626，数值 y 535→628，图标 y 534→627）。
"""
import hashlib
import json
import sys
import zipfile
from pathlib import Path

SRC = 'data_934.json'
DST = 'data_935.json'

ROOT = Path('/workspace/work')
V891 = ROOT / 'v891'
SLIM = ROOT / 'slim' / 'assets' / 'www'
ZIP_OUT = ROOT / 'patch-3.11.935.zip'
ZIP_TIME = (2026, 12, 29, 0, 23, 0)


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

TARGET_LEFT = 320.0
ROW1_CENTER = 598.0
ROW2_CENTER = 626.0

OLD_LABEL1_X, OLD_LABEL1_Y = 240.0, 570.0
OLD_VALUE1_X, OLD_VALUE1_Y = 326.0, 559.0
OLD_LABEL2_X, OLD_LABEL2_Y = 931.0, 533.0
OLD_VALUE2_X, OLD_VALUE2_Y = 1023.0, 535.0
OLD_ICON2_X, OLD_ICON2_Y = 1056.0, 534.0
OLD_GLYPH2_LEFT = 851.0  # 原居中盒：931 - (228.20148632183395-160)/2 = 851.0


def main():
    data = json.load(open(SRC, encoding='utf-8'))
    p = data['project']
    lay = p[5][62]
    assert lay[0] == '元宵节界面', lay[0]
    by_uid = {}
    for layer in lay[6]:
        for ins in layer[14]:
            by_uid[ins[2]] = ins

    label1 = by_uid[4656]
    value1 = by_uid[4658]
    label2 = by_uid[5156]
    value2 = by_uid[5157]
    icon2 = by_uid[5159]

    assert label1[1] == 2669 and label1[5][0] == '已猜对灯谜数量：' and label1[5][18] == 0
    assert value1[1] == 2671
    assert label2[1] == 2721 and label2[5][0] == '我有灯谜刷新卡：' and label2[5][18] == 1
    assert value2[1] == 2720 and icon2[1] == 2719
    assert (label1[0][0], label1[0][1]) == (OLD_LABEL1_X, OLD_LABEL1_Y)
    assert (value1[0][0], value1[0][1]) == (OLD_VALUE1_X, OLD_VALUE1_Y)
    assert (label2[0][0], label2[0][1]) == (OLD_LABEL2_X, OLD_LABEL2_Y)
    assert (value2[0][0], value2[0][1]) == (OLD_VALUE2_X, OLD_VALUE2_Y)
    assert (icon2[0][0], icon2[0][1]) == (OLD_ICON2_X, OLD_ICON2_Y)

    w1 = label1[0][3]  # 186.75198422867754
    w2 = label2[0][3]  # 228.20148632183395
    old_label1_left = OLD_LABEL1_X - w1 / 2.0
    old_label2_glyph_left = OLD_LABEL2_X - 160.0 / 2.0  # 原居中盒：文字(8 字×20px=160)中心=盒中心
    assert abs(old_label2_glyph_left - OLD_GLYPH2_LEFT) < 1e-9

    # 行1：整体下移到 ROW1_CENTER（按数值框中心对齐，保持与标签原有上下偏差）
    dy1 = ROW1_CENTER - OLD_VALUE1_Y
    label1[0][0] = round(TARGET_LEFT + w1 / 2.0, 3)
    label1[0][1] = round(OLD_LABEL1_Y + dy1, 3)
    value1[0][0] = round(TARGET_LEFT + (OLD_VALUE1_X - old_label1_left), 3)
    value1[0][1] = round(ROW1_CENTER, 3)

    # 行2：标签改左对齐，文字可见左缘对齐 TARGET_LEFT；数值/图标保持相对文字左缘偏移
    label2[5][18] = 0  # LEFT
    label2[0][0] = round(TARGET_LEFT + w2 / 2.0, 3)
    label2[0][1] = round(ROW2_CENTER, 3)
    value2[0][0] = round(TARGET_LEFT + (OLD_VALUE2_X - old_label2_glyph_left), 3)
    value2[0][1] = round(ROW2_CENTER + (OLD_VALUE2_Y - OLD_LABEL2_Y), 3)
    icon2[0][0] = round(TARGET_LEFT + (OLD_ICON2_X - old_label2_glyph_left), 3)
    icon2[0][1] = round(ROW2_CENTER + (OLD_ICON2_Y - OLD_LABEL2_Y), 3)

    # 校验：两标签文字可见左缘一致、行2 最右不碰「龙魂挑战按钮」(bbox 左缘 558.5)
    assert abs((label1[0][0] - label1[0][3] / 2.0) - TARGET_LEFT) < 0.01
    assert abs((label2[0][0] - label2[0][3] / 2.0) - TARGET_LEFT) < 0.01
    assert icon2[0][0] + icon2[0][3] / 2.0 < 558.5 - 10
    print('label1', label1[0][:2], 'value1', value1[0][:2])
    print('label2', label2[0][:2], 'hAlign', label2[5][18], 'value2', value2[0][:2], 'icon2', icon2[0][:2])
    print('field1 visible left/right:', label1[0][0] - label1[0][3] / 2.0, value1[0][0] + value1[0][3] / 2.0)
    print('field2 visible left/right:', label2[0][0] - label2[0][3] / 2.0, icon2[0][0] + icon2[0][3] / 2.0)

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
    print('data_935.json MD5:', md5(data_path))
    print('autoRuntime.js MD5:', md5(ar), 'size:', ar.stat().st_size)
    print('patch-3.11.935.zip MD5:', md5(ZIP_OUT), 'size:', ZIP_OUT.stat().st_size)


if __name__ == '__main__':
    main()
