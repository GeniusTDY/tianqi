# -*- coding: utf-8 -*-
"""v3.11.947：还原元宵节界面中间两行（剩余灯谜量 / 我有元宵币）。

把 v3.11.945（上移 20px）和 v3.11.946（右移 10px）对这两行的改动全部撤回：
- data.json 实例 4648 / 4650 / 4652 恢复原坐标：
  4648 剩余灯谜量数量 (655,462) → (645,482)
  4650 元宵币图标     (649,498) → (639,518)
  4652 元宵币数量文本 (712,501) → (702,521)
- autoRuntime.js 剥掉内嵌背景图替换钩子（TQ_LANTERN_BG_BEGIN/END），恢复 v3.11.934 基线
  （MD5 bb0c6bf4e7a5d3833adac9c65dd2f53c，254061 字节），背景图恢复原始烘焙样式。
左下两行（已猜对灯谜数量 / 我有灯谜刷新卡）的 v3.11.935-944 调整保持不变。
"""
import hashlib
import json
import zipfile
from pathlib import Path

SRC = 'data_946.json'
DST = 'data_947.json'

ROOT = Path('/workspace/work')
V891 = ROOT / 'v891'
SLIM = ROOT / 'slim' / 'assets' / 'www'
ZIP_OUT = ROOT / 'patch-3.11.947.zip'
ZIP_TIME = (2026, 12, 29, 0, 35, 0)

ORIG_AR_MD5 = 'bb0c6bf4e7a5d3833adac9c65dd2f53c'
ORIG_AR_SIZE = 254061
BEGIN = '/* == TQ_LANTERN_BG_BEGIN == */'
END = '/* == TQ_LANTERN_BG_END == */'

# uid: (当前坐标, 还原坐标)
RESTORE = {
    4648: ((655.0, 462.0), (645.0, 482.0)),
    4650: ((649.0, 498.0), (639.0, 518.0)),
    4652: ((712.0, 501.0), (702.0, 521.0)),
}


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
    # 1) data.json：三个动态实例恢复到原坐标
    data = json.load(open(SRC, encoding='utf-8'))
    p = data['project']
    lay = p[5][62]
    assert lay[0] == '元宵节界面', lay[0]
    by_uid = {}
    for layer in lay[6]:
        for ins in layer[14]:
            by_uid[ins[2]] = ins
    for uid, ((cx, cy), (rx, ry)) in RESTORE.items():
        ins = by_uid[uid]
        assert abs(ins[0][0] - cx) < 1e-6 and abs(ins[0][1] - cy) < 1e-6, (uid, ins[0][:2])
        ins[0][0] = rx
        ins[0][1] = ry
    assert (by_uid[4648][0][:2], by_uid[4650][0][:2], by_uid[4652][0][:2]) == (
        [645.0, 482.0], [639.0, 518.0], [702.0, 521.0])
    print('restored:', [(u, by_uid[u][0][:2]) for u in RESTORE])

    data_path = V891 / DST
    with open(data_path, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
    (SLIM / 'data.json').write_bytes(data_path.read_bytes())
    print('written', data_path)

    # 2) autoRuntime.js：剥掉背景图替换钩子，恢复 934 基线
    ar = SLIM / 'autoRuntime.js'
    src = ar.read_text(encoding='utf-8')
    restored = strip_hook(src)
    ar.write_text(restored, encoding='utf-8')
    assert md5(ar) == ORIG_AR_MD5, ('autoRuntime.js 未恢复干净', md5(ar))
    assert ar.stat().st_size == ORIG_AR_SIZE, ar.stat().st_size
    print('autoRuntime restored to 934 base')

    # 3) 构建补丁包
    build_zip(data_path, ar)
    z = zipfile.ZipFile(ZIP_OUT)
    infos = [(i.filename, i.date_time) for i in z.infolist()]
    assert infos == [
        ('assets/', ZIP_TIME),
        ('assets/www/', ZIP_TIME),
        ('assets/www/data.json', ZIP_TIME),
        ('assets/www/autoRuntime.js', ZIP_TIME),
    ], f'zip 条目异常：{infos}'
    print('data_947.json MD5:', md5(data_path))
    print('autoRuntime.js MD5:', md5(ar), 'size:', ar.stat().st_size)
    print('patch-3.11.947.zip MD5:', md5(ZIP_OUT), 'size:', ZIP_OUT.stat().st_size)


if __name__ == '__main__':
    main()
