#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
构建热补丁 patch-3.11.766.zip：天启星盘UI 三态素材（v41 金色字体、画布顶部延展版）。

- 以 v3.11.765 补丁包为基线（累积补丁），替换/新增：
  assets/www/assets/images/{3168340070,1666869563,2672359188}.webp
  assets/www/data.json
- data.json 改动：
  1) 类型 858「天启星盘UI」四个动画帧：尺寸 135x125 / 147x137、文件字节数、热点 Y=0.52、碰撞盒高度
  2) 39 个布局实例：高 106→111（保持与 135→125 同比例），hotspotY 0.5→0.52（让文字在原位、圆盘上移）
- 原始文件先备份到 backup_765/；工作副本 work/slim/assets/www 同步更新
"""
import io
import json
import os
import shutil
import zipfile
from PIL import Image
import numpy as np

ROOT = "/workspace"
WORK = f"{ROOT}/work"
OUT = f"{WORK}/starplate_v41"
SLIM = f"{WORK}/slim/assets/www"
BASE_ZIP = f"{WORK}/cache/patch-3.11.765.zip"
PATCH_OUT = f"{WORK}/patch-3.11.766.zip"
BACKUP = f"{OUT}/backup_765"

NAMES = {
    "normal": "3168340070",
    "hover": "1666869563",
    "disabled": "2672359188",
}
TARGETS = {
    "normal": dict(w=135, h=125, hy=0.52),
    "hover": dict(w=147, h=137, hy=0.52),
    "disabled": dict(w=135, h=125, hy=0.52),
}
INST_H_OLD, INST_H_NEW = 106, 111
INST_HY_OLD, INST_HY_NEW = 0.5, 0.52
TYPE_IDX = 858


def encode_webp(tag):
    name = NAMES[tag]
    src = f"{OUT}/{name}_v41_gold.png"
    im = Image.open(src).convert("RGBA")
    exp = TARGETS[tag]
    assert im.size == (exp["w"], exp["h"]), (tag, im.size, exp)
    buf = io.BytesIO()
    im.save(buf, "WEBP", lossless=True, quality=100, method=6, exact=True)
    data = buf.getvalue()
    back = Image.open(io.BytesIO(data)).convert("RGBA")
    assert np.array_equal(np.array(im), np.array(back)), f"{tag} webp roundtrip mismatch"
    return data


def patch_data(raw_bytes, sizes):
    d = json.loads(raw_bytes.decode("utf-8"))
    n = d["project"][3][TYPE_IDX]
    assert n[0] == "天启星盘UI", n[0]
    for anim in n[7]:
        aname = anim[0]
        tag = "disabled" if aname == "disabled" else ("normal" if aname == "normal" else "hover")
        exp = TARGETS[tag]
        name = NAMES[tag]
        for fr in anim[7]:
            assert fr[0] == f"assets/images/{name}.webp", (aname, fr[0])
            fr[1] = sizes[tag]
            fr[4], fr[5] = exp["w"], exp["h"]
            fr[7], fr[8] = 0.5, exp["hy"]
            fr[13] = [-0.5, -0.5, exp["w"], exp["w"], exp["h"]]

    cnt = 0
    def walk(o):
        nonlocal cnt
        if isinstance(o, list):
            if len(o) >= 2 and o[1] == TYPE_IDX and isinstance(o[0], list):
                p = o[0]
                assert p[3] == 120 and p[4] == INST_H_OLD and p[8] == 0.5 and p[9] == INST_HY_OLD, p[:10]
                p[4] = INST_H_NEW
                p[9] = INST_HY_NEW
                cnt += 1
            for v in o:
                walk(v)
    for L in d["project"][5]:
        if isinstance(L, list) and len(L) > 6:
            walk(L[6])
    assert cnt == 39, f"instances updated {cnt}"
    out = json.dumps(d, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    return out, cnt


def main():
    os.makedirs(BACKUP, exist_ok=True)
    os.makedirs(OUT, exist_ok=True)

    # 0) 备份原始（765 状态）的 data.json 与原三张 webp
    for tag, name in NAMES.items():
        bp = f"{BACKUP}/{name}_765.webp"
        if not os.path.exists(bp):
            shutil.copy2(f"{SLIM}/assets/images/{name}.webp", bp)
    if not os.path.exists(f"{BACKUP}/data_765.json"):
        shutil.copy2(f"{SLIM}/data.json", f"{BACKUP}/data_765.json")

    # 1) 生成三张无损 webp
    webps = {tag: encode_webp(tag) for tag in NAMES}
    sizes = {tag: len(b) for tag, b in webps.items()}
    for tag, b in webps.items():
        p = f"{OUT}/{NAMES[tag]}_v41_gold.webp"
        open(p, "wb").write(b)
        print(f"[webp] {tag}: {NAMES[tag]}.webp {len(b)} bytes -> {p}")

    # 2) 补丁 data.json（基线与 765 的 data.json 一致）
    base_raw = zipfile.ZipFile(BASE_ZIP).read("assets/www/data.json")
    cur_raw = open(f"{SLIM}/data.json", "rb").read()
    assert base_raw == cur_raw, "slim/data.json 与 765 补丁基线不一致"
    new_data, cnt = patch_data(base_raw, sizes)
    open(f"{OUT}/data_766.json", "wb").write(new_data)
    print(f"[data] patched: {len(new_data)} bytes, instances={cnt}")

    # 3) 更新工作副本 slim/assets/www
    open(f"{SLIM}/data.json", "wb").write(new_data)
    for tag, name in NAMES.items():
        open(f"{SLIM}/assets/images/{name}.webp", "wb").write(webps[tag])
    print("[slim] data.json + 3 webps updated")

    # 4) 打补丁包（沿用 765 结构：assets/www/ 基线文件 + 新文件）
    zbase = zipfile.ZipFile(BASE_ZIP)
    dt = (2026, 12, 22, 21, 0, 0)
    with zipfile.ZipFile(PATCH_OUT, "w", zipfile.ZIP_DEFLATED, compresslevel=6) as z:
        for info in zbase.infolist():
            if info.is_dir():
                z.writestr(info, b"")
                continue
            if info.filename == "assets/www/data.json":
                continue  # 后面写新版
            if info.filename in [f"assets/www/assets/images/{n}.webp" for n in NAMES.values()]:
                continue
            # 目录项之后紧跟的图片：先补写我们的 webp（在 images 目录项之后插入）
            z.writestr(info, zbase.read(info.filename))
            if info.filename == "assets/www/assets/images/2169821417.webp" or info.filename.endswith("1465568359.webp"):
                pass
        # 目录条目与图片条目顺序按需补充：为简单起见，追加三张新图与 data.json
        for tag, name in NAMES.items():
            zi = zipfile.ZipInfo(f"assets/www/assets/images/{name}.webp", date_time=dt)
            zi.compress_type = zipfile.ZIP_DEFLATED
            zi.external_attr = 0o644 << 16
            z.writestr(zi, webps[tag], compress_type=zipfile.ZIP_DEFLATED, compresslevel=6)
        zi = zipfile.ZipInfo("assets/www/data.json", date_time=dt)
        zi.compress_type = zipfile.ZIP_DEFLATED
        zi.external_attr = 0o644 << 16
        z.writestr(zi, new_data, compress_type=zipfile.ZIP_DEFLATED, compresslevel=6)
    print("[patch]", PATCH_OUT, os.path.getsize(PATCH_OUT), "bytes")


if __name__ == "__main__":
    main()
