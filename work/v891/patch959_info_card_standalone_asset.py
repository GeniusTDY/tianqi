#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.11.959 信息卡左侧小奥拉立绘改为独立图片资源（去掉 autoRuntime 内嵌）

按用户要求不再把图片 base64 内嵌到 autoRuntime.js：
1) 生成独立的 assets/www/assets/images/2539374749.webp（85x221 无损 WebP，来自小奥拉原图）；
2) autoRuntime.js 剥掉 v958 的 TQ_INFO_CARD 内嵌钩子，恢复 v957 基线；
3) data.json 沿用 v958（类型 915 三状态帧均为 85x221、50 个布局实例 height=407 / width=156.538 / x=139.730769）；
4) 补丁包新增独立图片条目（含 assets/www/assets/ 与 assets/www/assets/images/ 目录条目），
   时间戳 2026-12-29 00:47:00。
"""
import hashlib
import io
import shutil
import zipfile
from pathlib import Path

from PIL import Image

ROOT = Path('/workspace/work')
V891 = ROOT / 'v891'
SLIM = ROOT / 'slim' / 'assets' / 'www'
DATA_958 = V891 / 'data_958.json'
DATA_959 = V891 / 'data_959.json'
SRC_PNG = V891 / 'aola_xiaola_full.png'
IMG_OUT = SLIM / 'assets' / 'images' / '2539374749.webp'
ZIP_OUT = ROOT / 'patch-3.11.959.zip'
ZIP_TIME = (2026, 12, 29, 0, 47, 0)

DATA958_MD5 = '9d370bf4864b76048b885d73b034a9dd'
AR_BASE_MD5 = 'b369048a71c42312037ea0e2fbc527d6'
PNG_MD5 = '205fe4015987fa519eb582e78c60757e'
BEGIN = '/* == TQ_INFO_CARD_BEGIN == */'
END = '/* == TQ_INFO_CARD_END == */'


def md5(p: Path) -> str:
    h = hashlib.md5()
    with p.open('rb') as f:
        for chunk in iter(lambda: f.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


def strip_hook(src: str) -> str:
    if BEGIN not in src:
        return src
    i = src.index(BEGIN)
    j = src.index(END) + len(END)
    if j < len(src) and src[j] == '\n':
        j += 1
    return src[:i] + src[j:]


def make_webp() -> bytes:
    assert md5(SRC_PNG) == PNG_MD5, '小奥拉源图被改动'
    im = Image.open(SRC_PNG).convert('RGBA')
    assert im.size == (85, 221), im.size
    buf = io.BytesIO()
    im.save(buf, 'WEBP', lossless=True, method=6)
    return buf.getvalue()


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
    files = (
        ('assets/www/data.json', data_path),
        ('assets/www/autoRuntime.js', ar_path),
        ('assets/www/assets/images/2539374749.webp', img_path),
    )
    for name, src in files:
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
    assert md5(DATA_958) == DATA958_MD5, 'data_958 基线被改动'
    shutil.copyfile(DATA_958, DATA_959)
    (SLIM / 'data.json').write_bytes(DATA_959.read_bytes())

    # 1) 独立图片资源
    webp = make_webp()
    IMG_OUT.write_bytes(webp)
    assert md5(IMG_OUT) == hashlib.md5(webp).hexdigest()
    im = Image.open(IMG_OUT)
    assert im.size == (85, 221), im.size
    print('image:', IMG_OUT, len(webp), 'md5', md5(IMG_OUT))

    # 2) autoRuntime 恢复 v957 基线（去内嵌）
    ar = SLIM / 'autoRuntime.js'
    src = ar.read_text(encoding='utf-8')
    stripped = strip_hook(src)
    assert hashlib.md5(stripped.encode('utf-8')).hexdigest() == AR_BASE_MD5, 'autoRuntime 基线不是 v957'
    assert 'TQ_INFO_CARD' not in stripped and 'data:image/' not in stripped
    ar.write_text(stripped, encoding='utf-8')
    print('autoRuntime:', md5(ar), ar.stat().st_size)

    # 3) 构建补丁包（4 条目 + 独立图片文件，含目录条目共 7 条目）
    build_zip(DATA_959, ar, IMG_OUT)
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
    assert z.read('assets/www/data.json') == DATA_959.read_bytes()
    assert z.read('assets/www/autoRuntime.js') == ar.read_bytes()
    assert z.read('assets/www/assets/images/2539374749.webp') == webp
    z.close()
    print('data_959 md5:', md5(DATA_959), 'size:', DATA_959.stat().st_size)
    print('zip md5:', md5(ZIP_OUT), 'size:', ZIP_OUT.stat().st_size)


if __name__ == '__main__':
    main()
