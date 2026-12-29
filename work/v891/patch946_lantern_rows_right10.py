# -*- coding: utf-8 -*-
"""v3.11.946：元宵节界面中间两行（剩余灯谜量：10 /10、我有元宵币：300）再右移 10px。

基于 v3.11.945（已整体上移 20px）：
1) 背景图里烘焙的两行标签（含描边）在 945 基础上再右移 10px（相对原图：上移 20px、右移 10px），
   原位置逐行插值填补；改后背景图继续以 base64 内嵌在 autoRuntime.js 钩子里（补丁包仍 4 条目）。
2) data.json 实例 4648 / 4650 / 4652 的 x 各 +10（y 保持 462 / 498 / 501）：
   4648 剩余灯谜量数量 x 645→655；4650 元宵币图标 x 639→649；4652 元宵币数量文本 x 702→712。

坐标系：布局 1200x700，截图与布局坐标 1:1；背景图 1200x701 按 1214x711 绘制在 (-4,-0.5)，
背景图位移取 10px（屏幕 10.1px），与实例右移 10px 差 0.1px，肉眼不可见。
"""
import base64
import hashlib
import io
import json
import zipfile
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

SRC = 'data_945.json'
DST = 'data_946.json'

ROOT = Path('/workspace/work')
V891 = ROOT / 'v891'
SLIM = ROOT / 'slim' / 'assets' / 'www'
BG_IMG = SLIM / 'assets' / 'images' / '2969328675.webp'
ZIP_OUT = ROOT / 'patch-3.11.946.zip'
ZIP_TIME = (2026, 12, 29, 0, 34, 0)

DX = 10
DY = -20
UIDS = (4648, 4650, 4652)  # 剩余灯谜量数量 / 元宵币图标 / 元宵币数量文本

ORIG_AR_MD5 = 'bb0c6bf4e7a5d3833adac9c65dd2f53c'
BEGIN = '/* == TQ_LANTERN_BG_BEGIN == */'
END = '/* == TQ_LANTERN_BG_END == */'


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


def make_bg_webp_b64() -> str:
    """从原始背景图出发，把烘焙的两行标签整体上移 20px、右移 10px，返回改后 webp 的 base64。"""
    pil = Image.open(BG_IMG).convert('RGBA')
    rgba = np.asarray(pil)
    rgb = cv2.cvtColor(rgba[:, :, :3], cv2.COLOR_RGB2BGR)
    alpha = np.ascontiguousarray(rgba[:, :, 3])
    h, w = rgb.shape[:2]
    hsv = cv2.cvtColor(rgb, cv2.COLOR_BGR2HSV)
    H, S, V = hsv[:, :, 0].astype(int), hsv[:, :, 1].astype(int), hsv[:, :, 2].astype(int)
    warm = ((H < 28) | (H > 170)) & (S > 70) & (V > 90)
    n, lab, stats, cent = cv2.connectedComponentsWithStats((warm.astype(np.uint8)) * 255, 8)
    comp_at = lambda x, y: lab[y, x]
    c_lbl1 = comp_at(500, 475)   # 剩余灯谜量： / 我有元宵币（两行含描边连成一块）
    c_ten = comp_at(670, 475)    # /10
    c_col = comp_at(660, 512)    # ：
    mask = np.zeros((h, w), np.uint8)
    m_lbl = (lab == c_lbl1)
    box1 = np.zeros((h, w), bool); box1[460:493, 483:625] = True
    box2 = np.zeros((h, w), bool); box2[491:532, 475:613] = True
    mask[m_lbl & (box1 | box2)] = 255
    mask[(lab == c_ten)] = 255
    m_col = (lab == c_col)
    col_box = np.zeros((h, w), bool); col_box[502:526, 654:670] = True
    mask[m_col & col_box] = 255
    assert int((mask > 0).sum()) > 6000, '文字掩膜过小，背景图结构可能变化'

    ell = lambda r: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1))
    move_mask = cv2.dilate(mask, ell(3))
    inpaint_mask = cv2.dilate(mask, ell(6))

    # 原标签区：逐行水平插值 + 轻度平滑填补
    base = rgb.astype(np.float32).copy()
    mm = inpaint_mask > 0
    for y in range(h):
        row = mm[y]
        if not row.any():
            continue
        xs = np.where(row)[0]
        breaks = np.where(np.diff(xs) > 1)[0]
        starts = np.r_[0, breaks + 1]
        ends = np.r_[breaks, len(xs) - 1]
        for s, e in zip(starts, ends):
            x0, x1 = xs[s], xs[e]
            xl, xr = x0 - 1, x1 + 1
            if xl >= 1 and xr < w - 1:
                c0 = rgb[y, max(0, xl - 1):xl + 1].astype(np.float32).mean(0)
                c1 = rgb[y, xr:min(w, xr + 2)].astype(np.float32).mean(0)
                t = np.linspace(0, 1, x1 - x0 + 3)[1:-1][:, None]
                base[y, x0:x1 + 1] = c0[None, :] * (1 - t) + c1[None, :] * t
    blur = cv2.GaussianBlur(base, (0, 0), 3.2)
    m3 = (inpaint_mask > 0).astype(np.float32)[:, :, None]
    base = np.clip(base * (1 - m3) + blur * m3, 0, 255)

    # 把原标签像素（含描边）整体上移 20px、右移 10px 贴回
    shifted = np.zeros_like(rgb)
    moved = np.zeros((h, w), np.float32)
    dst_y0 = 0 if DY <= 0 else DY
    dst_y1 = h + DY
    dst_x0 = DX
    dst_x1 = w if DX <= 0 else w
    src_x0 = 0 if DX >= 0 else -DX
    src_x1 = src_x0 + (dst_x1 - dst_x0)
    shifted[dst_y0:dst_y1, dst_x0:dst_x1] = rgb[-DY:, src_x0:src_x1]
    moved[dst_y0:dst_y1, dst_x0:dst_x1] = move_mask[-DY:, src_x0:src_x1].astype(np.float32) / 255.0
    aa = np.clip(cv2.GaussianBlur(moved, (0, 0), 0.9) * 1.15, 0, 1)[:, :, None]
    out = np.clip(base * (1 - aa) + shifted.astype(np.float32) * aa, 0, 255).astype(np.uint8)
    out_rgba = np.dstack([cv2.cvtColor(out, cv2.COLOR_BGR2RGB), alpha])
    buf = io.BytesIO()
    Image.fromarray(out_rgba, 'RGBA').save(buf, 'WEBP', quality=92, method=6)
    return base64.b64encode(buf.getvalue()).decode('ascii')


def build_hook(b64: str) -> str:
    return (
        BEGIN + '\n'
        '/* v3.11.945-946 元宵节界面：背景图里烘焙的两行标签(剩余灯谜量：/10、我有元宵币：)\n'
        '   整体上移 20px、右移 10px。补丁包固定 4 条目不能新增图片文件，所以把改好的背景图内嵌在这里，\n'
        '   拦截图片 URL 换成 data URL。 */\n'
        '(function(){\n'
        '  try {\n'
        "    var target = '2969328675.webp';\n"
        "    var data = 'data:image/webp;base64," + b64 + "';\n"
        '    var proto = window.HTMLImageElement && HTMLImageElement.prototype;\n'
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
    # 1) data.json：三个动态实例右移 10px
    data = json.load(open(SRC, encoding='utf-8'))
    p = data['project']
    lay = p[5][62]
    assert lay[0] == '元宵节界面', lay[0]
    by_uid = {}
    for layer in lay[6]:
        for ins in layer[14]:
            by_uid[ins[2]] = ins
    expect = {4648: (645.0, 462.0), 4650: (639.0, 498.0), 4652: (702.0, 501.0)}
    for uid, (ex, ey) in expect.items():
        ins = by_uid[uid]
        assert abs(ins[0][0] - ex) < 1e-6 and abs(ins[0][1] - ey) < 1e-6, (uid, ins[0][:2])
        ins[0][0] = round(ins[0][0] + DX, 3)
    assert (by_uid[4648][0][0], by_uid[4650][0][0], by_uid[4652][0][0]) == (655.0, 649.0, 712.0)
    assert (by_uid[4648][0][1], by_uid[4650][0][1], by_uid[4652][0][1]) == (462.0, 498.0, 501.0)
    print('instances:', [(u, by_uid[u][0][:2]) for u in UIDS])

    data_path = V891 / DST
    with open(data_path, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
    (SLIM / 'data.json').write_bytes(data_path.read_bytes())
    print('written', data_path)

    # 2) autoRuntime.js：注入背景图替换钩子（先剥旧钩子，保证从 934 基线重建）
    ar = SLIM / 'autoRuntime.js'
    src = ar.read_text(encoding='utf-8')
    stripped = strip_hook(src)
    assert hashlib.md5(stripped.encode('utf-8')).hexdigest() == ORIG_AR_MD5, 'autoRuntime.js 基础版本与 v3.11.934 不一致'
    b64 = make_bg_webp_b64()
    print('patched bg webp base64 len:', len(b64))
    ar.write_text(build_hook(b64) + stripped, encoding='utf-8')
    src2 = ar.read_text(encoding='utf-8')
    assert strip_hook(src2) == stripped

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
    print('data_946.json MD5:', md5(data_path))
    print('autoRuntime.js MD5:', md5(ar), 'size:', ar.stat().st_size)
    print('patch-3.11.946.zip MD5:', md5(ZIP_OUT), 'size:', ZIP_OUT.stat().st_size)


if __name__ == '__main__':
    main()
