#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.11.958 信息卡左侧人物立绘替换为小奥拉（高度不变、比例不变）

原版：类型 915「信息卡外观」用图集 assets/images/2539374749.webp 的 160,0,150x407 区域（滴滴），
所有 50 个地图布局里的信息卡实例都是 150x407（x=143,y=115，中心 x=218）。
需求：替换为小奥拉全身立绘，高度保持一致（407），比例不变（85:221），水平中心不变。

做法：
1) data.json：
   - 类型 915 三个状态帧统一改为完整显示小奥拉图（offx=0, offy=0, width=85, height=221，
     hotspot 归 0，帧宽高=纹理原始尺寸，渲染时由实例 width/height 缩放）；
   - 50 个布局的「信息卡外观」实例：height 保持 407，width = 407*85/221 ≈ 156.538，
     y 保持 115，x = 218 - width/2 ≈ 139.731（保持原中心）。
2) 补丁包固定 4 条目不能新增图片文件，所以把小奥拉原图（85x221 无损 WebP）以 base64
   内嵌进 autoRuntime.js（标记 TQ_INFO_CARD_BEGIN/END），拦截 2539374749.webp 的
   Image.src 换成 data URL。只影响这一张图，无定时器、无轮询。
"""
import base64
import hashlib
import io
import json
import zipfile
from pathlib import Path

from PIL import Image

ROOT = Path('/workspace/work')
V891 = ROOT / 'v891'
SLIM = ROOT / 'slim' / 'assets' / 'www'
SRC_DATA = V891 / 'data_957.json'
DST_DATA = V891 / 'data_958.json'
SRC_PNG = V891 / 'aola_xiaola_full.png'
ZIP_OUT = ROOT / 'patch-3.11.958.zip'
ZIP_TIME = (2026, 12, 29, 0, 46, 0)

DATA_MD5 = '2568ee8d3036ed3ff9b48004a7d50424'
AR_MD5 = 'b369048a71c42312037ea0e2fbc527d6'
PNG_MD5 = '205fe4015987fa519eb582e78c60757e'
BEGIN = '/* == TQ_INFO_CARD_BEGIN == */'
END = '/* == TQ_INFO_CARD_END == */'
TARGET_IMG = '2539374749.webp'
TEXTURE_W, TEXTURE_H = 85, 221
OLD_H = 407
NEW_H = 407
NEW_W = NEW_H * TEXTURE_W / TEXTURE_H  # 156.53846153846155
OLD_CENTER_X = 143 + 150 / 2           # 218
NEW_X = round(OLD_CENTER_X - NEW_W / 2, 6)


def md5(p: Path) -> str:
    h = hashlib.md5()
    with p.open('rb') as f:
        for chunk in iter(lambda: f.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


def make_portrait_webp() -> bytes:
    assert md5(SRC_PNG) == PNG_MD5, '小奥拉源图被改动'
    im = Image.open(SRC_PNG).convert('RGBA')
    assert im.size == (TEXTURE_W, TEXTURE_H), im.size
    buf = io.BytesIO()
    im.save(buf, 'WEBP', lossless=True, method=6)
    return buf.getvalue()


def strip_hook(src: str) -> str:
    if BEGIN not in src:
        return src
    i = src.index(BEGIN)
    j = src.index(END) + len(END)
    if j < len(src) and src[j] == '\n':
        j += 1
    return src[:i] + src[j:]


def build_hook(webp: bytes) -> str:
    b64 = base64.b64encode(webp).decode('ascii')
    return (
        BEGIN + '\n'
        '/* v3.11.958 信息卡左侧人物立绘：替换为小奥拉全身立绘（85x221 原图，高度按实例 407、'
        '宽度 156.538 等比缩放；补丁包固定 4 条目不能新增图片文件，所以内嵌为 data URL）。 */\n'
        '(function(){\n'
        '  try {\n'
        "    var target = '" + TARGET_IMG + "';\n"
        "    var data = 'data:image/webp;base64," + b64 + "';\n"
        "    var proto = window.HTMLImageElement && HTMLImageElement.prototype;\n"
        "    var desc = proto && Object.getOwnPropertyDescriptor(proto, 'src');\n"
        '    if (!desc || !desc.set) return;\n'
        '    Object.defineProperty(proto, "src", {\n'
        '      configurable: true,\n'
        '      enumerable: desc.enumerable,\n'
        '      get: desc.get,\n'
        '      set: function(v){\n'
        "        if (typeof v === 'string' && v.indexOf(target) !== -1) v = data;\n"
        '        return desc.set.call(this, v);\n'
        '      }\n'
        '    });\n'
        '  } catch (e) {}\n'
        '})();\n' + END + '\n'
    )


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
    assert md5(SRC_DATA) == DATA_MD5, 'data_957 基线被改动'
    data = json.load(open(SRC_DATA, encoding='utf-8'))
    p = data['project']
    types = p[3]
    layouts = p[5]

    # 1) 类型 915 帧：三个外观状态统一指向完整的小奥拉图
    t915 = types[915]
    assert t915[0] == '信息卡外观', t915[0]
    texture_size = len(make_portrait_webp())
    for state in t915[7]:
        assert len(state[7]) == 1
        f = state[7][0]
        assert f[0] == 'assets/images/' + TARGET_IMG, f[0]
        f[1] = texture_size
        f[2] = 0
        f[3] = 0
        f[4] = TEXTURE_W
        f[5] = TEXTURE_H
        f[7] = 0
        f[8] = 0
        f[9] = []
        f[10] = [0, 0, 1, 0, 1, 1, 0, 1]
        if len(f) > 12:
            f[12] = [0, 0, TEXTURE_W, TEXTURE_W, TEXTURE_H]
    assert [s[7][0][4:6] for s in t915[7]] == [[TEXTURE_W, TEXTURE_H]] * 3

    # 2) 所有布局的信息卡外观实例：高度不变，宽度按比例，中心不变
    n = 0
    for li, lay in enumerate(layouts):
        if len(lay) < 7:
            continue
        for layer in lay[6]:
            for ins in layer[14]:
                if not isinstance(ins, list) or len(ins) <= 5 or ins[1] != 915:
                    continue
                pos = ins[0]
                assert pos[0] == 143 and pos[1] == 115 and pos[3] == 150 and pos[4] == OLD_H, (li, pos[:5])
                assert ins[5][1] == '滴滴', ins[5]
                pos[0] = NEW_X
                pos[3] = NEW_W
                pos[4] = NEW_H
                n += 1
    assert n == 50, f'期望 50 个信息卡外观实例，实际 {n}'
    print('instances:', n, 'x/w/h:', NEW_X, NEW_W, NEW_H)

    with open(DST_DATA, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
    (SLIM / 'data.json').write_bytes(DST_DATA.read_bytes())

    # 3) autoRuntime.js：内嵌小奥拉无损 WebP 并拦截目标图片 URL
    ar = SLIM / 'autoRuntime.js'
    src = ar.read_text(encoding='utf-8')
    stripped = strip_hook(src)
    assert hashlib.md5(stripped.encode('utf-8')).hexdigest() == AR_MD5, 'autoRuntime.js 基础版本与 v957 不一致'
    webp = make_portrait_webp()
    ar.write_text(build_hook(webp) + stripped, encoding='utf-8')
    src2 = ar.read_text(encoding='utf-8')
    assert strip_hook(src2) == stripped
    assert TARGET_IMG in src2 and 'data:image/webp;base64,' in src2

    # 4) 构建补丁包
    build_zip(DST_DATA, ar)
    z = zipfile.ZipFile(ZIP_OUT)
    infos = [(i.filename, i.date_time) for i in z.infolist()]
    assert infos == [
        ('assets/', ZIP_TIME),
        ('assets/www/', ZIP_TIME),
        ('assets/www/data.json', ZIP_TIME),
        ('assets/www/autoRuntime.js', ZIP_TIME),
    ], infos
    assert z.read('assets/www/data.json') == DST_DATA.read_bytes()
    assert z.read('assets/www/autoRuntime.js') == ar.read_bytes()
    z.close()

    print('webp bytes:', len(webp), 'b64 chars:', len(base64.b64encode(webp)))
    print('data_958 md5:', md5(DST_DATA), 'size:', DST_DATA.stat().st_size)
    print('autoRuntime md5:', md5(ar), 'size:', ar.stat().st_size)
    print('zip md5:', md5(ZIP_OUT), 'size:', ZIP_OUT.stat().st_size)


if __name__ == '__main__':
    main()
