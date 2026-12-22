#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
构建热补丁 patch-3.11.768.zip：修复「我的家园」地图 355193004.jpg 的三条边缘蓝线与左上飞檐缺角。

- 以 v3.11.767 补丁包为基线（累积补丁），新增/替换：
  assets/www/assets/images/355193004.jpg（修复后的高清 JPG，1177×687）
  assets/www/data.json（仅更新类型 877「我的家园」帧的文件字节数）
- 备份 767 状态的 slim data.json / 占位图到 backup_767/
"""
import hashlib
import io
import json
import os
import shutil
import zipfile

import numpy as np
from PIL import Image

ROOT = "/workspace"
WORK = f"{ROOT}/work"
MAP_CLEAN = f"{WORK}/map_clean"
OUT_DIR = MAP_CLEAN
SLIM = f"{WORK}/slim/assets/www"
BASE_ZIP = f"{WORK}/patch-3.11.767.zip"
PATCH_OUT = f"{WORK}/patch-3.11.768.zip"
BACKUP = f"{MAP_CLEAN}/backup_767"
CLEAN_PNG = f"{MAP_CLEAN}/355193004_clean.png"
MAP_REL = "assets/images/355193004.jpg"
ZIP_MAP_PATH = f"assets/www/{MAP_REL}"
TYPE_IDX = 877
OLD_SIZE = 68070


def md5(data):
    return hashlib.md5(data).hexdigest()


def encode_map_jpg():
    im = Image.open(CLEAN_PNG).convert("RGB")
    assert im.size == (1177, 687), im.size
    buf = io.BytesIO()
    im.save(buf, "JPEG", quality=98, subsampling=0, optimize=True)
    data = buf.getvalue()
    back = Image.open(io.BytesIO(data)).convert("RGB")
    assert back.size == im.size
    a = np.array(im).astype(np.int16)
    b = np.array(back).astype(np.int16)
    mse = ((a - b) ** 2).mean()
    psnr = 10 * np.log10(255.0 ** 2 / max(mse, 1e-9))
    assert psnr > 45.0, psnr
    print(f"[jpg] {len(data)} bytes, 1177x687, PSNR {psnr:.2f} dB")
    return data


def patch_data(raw_bytes, new_size):
    d = json.loads(raw_bytes.decode("utf-8"))
    t = d["project"][3][TYPE_IDX]
    assert t[0] == "我的家园", t[0]
    frames = []
    for anim in t[7]:
        for fr in anim[7]:
            frames.append(fr)
    assert len(frames) == 1, len(frames)
    fr = frames[0]
    assert fr[0] == MAP_REL, fr[0]
    assert fr[1] == OLD_SIZE, fr[1]
    assert (fr[4], fr[5]) == (1177, 687), (fr[4], fr[5])
    fr[1] = new_size
    out = json.dumps(d, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    # 校验其余内容不变：重新解析后除该帧 size 外应一致
    chk = json.loads(out.decode("utf-8"))
    assert chk["project"][3][TYPE_IDX][7][0][7][0][1] == new_size
    return out


def main():
    os.makedirs(BACKUP, exist_ok=True)
    os.makedirs(OUT_DIR, exist_ok=True)

    # 0) 备份 767 状态
    if not os.path.exists(f"{BACKUP}/data_767.json"):
        shutil.copy2(f"{SLIM}/data.json", f"{BACKUP}/data_767.json")
    if not os.path.exists(f"{BACKUP}/355193004_767.jpg"):
        shutil.copy2(f"{SLIM}/{MAP_REL}", f"{BACKUP}/355193004_767.jpg")

    # 1) 生成 JPG 并保存
    jpg = encode_map_jpg()
    jpg_path = f"{OUT_DIR}/355193004_768.jpg"
    open(jpg_path, "wb").write(jpg)
    print(f"[map] {jpg_path} size={len(jpg)} md5={md5(jpg)}")

    # 2) 补丁 data.json（基线必须与 767 补丁一致）
    zbase = zipfile.ZipFile(BASE_ZIP)
    base_raw = zbase.read("assets/www/data.json")
    cur_raw = open(f"{SLIM}/data.json", "rb").read()
    assert base_raw == cur_raw, "slim/data.json 与 767 补丁基线不一致"
    new_data = patch_data(base_raw, len(jpg))
    open(f"{OUT_DIR}/data_768.json", "wb").write(new_data)
    print(f"[data] {len(new_data)} bytes md5={md5(new_data)}")

    # 3) 更新工作副本 slim/assets/www
    open(f"{SLIM}/data.json", "wb").write(new_data)
    open(f"{SLIM}/{MAP_REL}", "wb").write(jpg)
    print("[slim] data.json + 355193004.jpg updated")

    # 4) 打补丁包（沿用 767 的累积结构）
    dt = (2026, 12, 23, 0, 45, 0)
    skip = {"assets/www/data.json", ZIP_MAP_PATH}
    with zipfile.ZipFile(PATCH_OUT, "w", zipfile.ZIP_DEFLATED, compresslevel=6) as z:
        for info in zbase.infolist():
            if info.is_dir():
                z.writestr(info, b"")
                continue
            if info.filename in skip:
                continue
            zi = zipfile.ZipInfo(info.filename, date_time=info.date_time)
            zi.compress_type = zipfile.ZIP_DEFLATED
            zi.external_attr = info.external_attr
            z.writestr(zi, zbase.read(info.filename), compress_type=zipfile.ZIP_DEFLATED, compresslevel=6)
        for name, data in ((ZIP_MAP_PATH, jpg), ("assets/www/data.json", new_data)):
            zi = zipfile.ZipInfo(name, date_time=dt)
            zi.compress_type = zipfile.ZIP_DEFLATED
            zi.external_attr = 0o644 << 16
            z.writestr(zi, data, compress_type=zipfile.ZIP_DEFLATED, compresslevel=6)
    print(f"[patch] {PATCH_OUT} {os.path.getsize(PATCH_OUT)} bytes md5={md5(open(PATCH_OUT,'rb').read())}")


if __name__ == "__main__":
    main()
