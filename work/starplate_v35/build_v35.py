#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
天启星盘 v35：在用户选定的 v34-A（沉稳统一）之上做克制度「细腻化」收尾。

冻结范围（不扩张）：
  * 不回补纹理/颗粒（v31/v32 已证明越改越脏）；
  * 不做跨材质垂直桥接（v33 已被用户否定）；
  * 不重绘/不改写文字层（v30 SS=8 文字已足够干净）；
  * 不重做颜色统计（v34-A 已统一三态环带）。

仅两个微观操作，各出两档强度 L(轻润) / F(精致)：
  1) 底部重建金/红（禁用为银灰）环带 Lab 保边双边滤波，弱化 8-bit 同心量化色带；
     滤波差值只在硬 mask 内非零，再乘羽化权重合成，绝不越过环带材质边界，
     mask 外像素与 v34-A 逐字节一致（避免二次 Lab 往返损伤）。
  2) 外轮廓 alpha 抗锯齿微柔化：只改 0<a<255 的半透明像素，a=0/255 原样保留，
     不向透明区扩散、不改剪影形状。

禁用态滤波后在改动区内重新强制 Lab A=128/B=125 中性。
文字沿用 v30 text_* 层重新 alpha_composite。
输出 PNG + 无损 WebP，并做回读数组断言。
"""
import os
import math
import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = "/workspace"
V34 = os.path.join(ROOT, "work/starplate_v34")
V30 = os.path.join(ROOT, "work/starplate_v30")
OUT = os.path.join(ROOT, "work/starplate_v35")
os.makedirs(OUT, exist_ok=True)

FONT_PATH = "/usr/share/fonts/opentype/noto-cjk-otf/NotoSansCJKsc-Bold.otf"

# name -> 几何（与 v30/v34 同画布同圆心）
CFG = {
    "3168340070": dict(label="普通态", tag="normal", seam=74, cx=63.56, cy=60.71, Rg=43.45, disabled=False),
    "1666869563": dict(label="悬停/按下", tag="hover", seam=84, cx=69.50, cy=67.68, Rg=48.19, disabled=False),
    "2672359188": dict(label="禁用态", tag="disabled", seam=74, cx=63.56, cy=60.71, Rg=43.45, disabled=True),
}
ORDER = ["1666869563", "3168340070", "2672359188"]

# 两档强度：双边参数 + 环带混合比例 + alpha 柔化 sigma
VARIANTS = {
    "L": dict(sc=12.0, ss=2.0, mix=0.45, a_sigma=0.55, desc="轻润"),
    "F": dict(sc=20.0, ss=3.0, mix=0.70, a_sigma=0.85, desc="精致"),
}

COL_A = (24, 28, 38)
COL_BG = (236, 239, 244)


def load_rgba(path):
    return np.array(Image.open(path).convert("RGBA"))


def checker_rgb(w, h, tile=5):
    img = Image.new("RGB", (w, h), (255, 255, 255))
    d = ImageDraw.Draw(img)
    for y in range(0, h, tile):
        for x in range(0, w, tile):
            if ((x // tile) + (y // tile)) % 2 == 0:
                d.rectangle([x, y, x + tile - 1, y + tile - 1], fill=(226, 230, 237))
    return img


def composite_bg(rgba, bg):
    base = bg.convert("RGBA")
    base.alpha_composite(Image.fromarray(rgba, "RGBA"))
    return base.convert("RGB")


def save_lossless(arr_rgba, png_path):
    im = Image.fromarray(arr_rgba, "RGBA")
    im.save(png_path)
    webp_path = png_path.replace(".png", ".webp")
    im.save(webp_path, "WEBP", lossless=True, quality=100, method=6, exact=True)
    # 回读断言：PNG 与无损 WebP 必须与内存数组完全一致
    back_png = np.array(Image.open(png_path).convert("RGBA"))
    back_webp = np.array(Image.open(webp_path).convert("RGBA"))
    assert np.array_equal(back_png, arr_rgba), f"PNG readback mismatch: {png_path}"
    assert np.array_equal(back_webp, arr_rgba), f"WebP readback mismatch: {webp_path}"


def build_disc(name, vkey):
    c = CFG[name]
    prm = VARIANTS[vkey]
    src_png = os.path.join(V34, f"{name}_v34A_disc.png")
    arr = load_rgba(src_png)
    h, w = arr.shape[:2]

    lab = cv2.cvtColor(arr[..., :3], cv2.COLOR_RGB2LAB).astype(np.float32)
    yy, xx = np.mgrid[0:h, 0:w]
    r = np.hypot(xx - c["cx"], yy - c["cy"])
    theta = (np.degrees(np.arctan2(yy - c["cy"], xx - c["cx"])) + 360.0) % 360.0
    op = arr[..., 3] > 200
    seam, Rg = c["seam"], c["Rg"]

    # ---- 底部重建环带硬 mask（与 v34 同材质分区，略向接缝上沿放 1~3px）----
    gold_band = (r >= Rg - 6.5) & (r <= Rg + 1.0)
    red_band = (r >= 0.62 * Rg) & (r <= 0.80 * Rg)
    gold_m = gold_band & (theta >= 16) & (theta <= 164) & (yy >= seam - 3) & op
    red_m = red_band & (theta >= 48) & (theta <= 132) & (yy >= seam - 1) & op
    hard = gold_m | red_m

    # 羽化权重只负责边缘过渡；滤波差值在 hard 外严格为 0
    soft = np.clip(cv2.GaussianBlur(hard.astype(np.float32), (0, 0), 1.3), 0.0, 1.0)

    # ---- 操作 1：Lab 保边双边去色带（d=7，小色域，不跨过强刻线/黑边）----
    filt = cv2.bilateralFilter(lab, d=7, sigmaColor=prm["sc"], sigmaSpace=prm["ss"])
    delta = filt - lab
    delta[~hard] = 0.0
    lab2 = lab + delta * (soft[..., None] * prm["mix"])

    if c["disabled"]:
        # 禁用态保持绝对中性灰（只影响本次改动区，v34A 其余像素本就中性）
        lab2[..., 1] = np.where(hard, 128.0, lab2[..., 1])
        lab2[..., 2] = np.where(hard, 125.0, lab2[..., 2])

    conv = cv2.cvtColor(np.clip(lab2, 0, 255).astype(np.uint8), cv2.COLOR_LAB2RGB)
    out = arr.copy()
    out[..., :3][hard] = conv[hard]  # mask 外逐像素保留 v34-A 原值

    # ---- 操作 2：alpha 抗锯齿微柔化（仅半透明像素；0/255 不动）----
    a0 = arr[..., 3]
    a_blur = cv2.GaussianBlur(a0, (0, 0), prm["a_sigma"])
    semi = (a0 > 0) & (a0 < 255)
    a_new = a0.copy()
    a_new[semi] = np.clip(np.rint(a_blur[semi]), 0, 255).astype(np.uint8)
    out[..., 3] = a_new

    disc_png = os.path.join(OUT, f"{name}_v35{vkey}_disc.png")
    save_lossless(out, disc_png)

    # ---- 合成 v30 文字层（不改写）----
    text_name = f"{name}_text_silver.png" if c["disabled"] else f"{name}_text_blue.png"
    t = Image.open(os.path.join(V30, text_name)).convert("RGBA")
    if t.size != (w, h):
        t = t.resize((w, h), Image.LANCZOS)
    base = Image.fromarray(out, "RGBA")
    base.alpha_composite(t)
    full = np.array(base)
    full_png = os.path.join(OUT, f"{name}_v35{vkey}_{'silver' if c['disabled'] else 'blue'}.png")
    save_lossless(full, full_png)

    n_rgb = int(hard.sum())
    d_rgb = float(np.abs(out[..., :3][hard].astype(int) - arr[..., :3][hard].astype(int)).mean())
    n_a = int((a_new != a0).sum())
    print(f"[v35-{vkey}] {c['label']} {name} {w}x{h} "
          f"ring_px={n_rgb} meanRGBdelta={d_rgb:.2f} alpha_px={n_a} -> {os.path.basename(full_png)}")
    return out, full


def get_font(size):
    try:
        return ImageFont.truetype(FONT_PATH, size)
    except Exception:
        return ImageFont.load_default()


def build_full_board(name, fulls):
    """三列成品对比：v34-A / v35-L / v35-F，5x LANCZOS，棋盘底。"""
    c = CFG[name]
    scale = 5
    h, w = fulls["A"].shape[:2]
    panel_w, panel_h = w * scale, h * scale
    pad, header_h, label_h = 16, 58, 40
    width = pad * 4 + panel_w * 3
    height = header_h + label_h + panel_h + pad * 2
    board = Image.new("RGB", (width, height), COL_BG)
    d = ImageDraw.Draw(board)
    f_head = get_font(27)
    f_label = get_font(22)

    d.text((pad, 12), f"天启星盘 · {c['label']} · v34-A 沉稳统一 → v35 细腻化（预览，未部署）",
           font=f_head, fill=COL_A)

    cols = [("A", "v34-A 基线"), ("L", "v35-L 轻润（去色带＋轻柔边）"), ("F", "v35-F 精致（更明显一档）")]
    for i, (key, label) in enumerate(cols):
        x = pad + i * (panel_w + pad)
        y = header_h + label_h
        bg = checker_rgb(w, h, tile=5)
        panel = composite_bg(fulls[key], bg).resize((panel_w, panel_h), Image.LANCZOS)
        board.paste(panel, (x, y))
        d.text((x + 4, header_h + 8), label, font=f_label, fill=COL_A)
        d.rectangle([x, y, x + panel_w - 1, y + panel_h - 1], outline=(196, 202, 212))

    out_path = os.path.join(ROOT, f"v35_full_{c['tag']}.png")
    board.save(out_path)
    return out_path


def crop_regions(name):
    c = CFG[name]
    cx, cy, Rg, seam = c["cx"], c["cy"], c["Rg"], c["seam"]
    h = {"1666869563": 139}.get(name, 125)
    dx = math.sqrt(max(Rg ** 2 - (seam - cy) ** 2, 1.0))
    jlx, jrx = cx - dx, cx + dx
    return [
        ("顶部外轮廓", (int(cx - 30), 2, int(cx + 34), min(h, 34))),
        ("左端接缝", (int(jlx - 20), seam - 17, int(jlx + 22), seam + 25)),
        ("右端接缝", (int(jrx - 22), seam - 17, int(jrx + 20), seam + 25)),
        ("底部金环", (int(cx - 32), seam + 5, int(cx + 32), min(h, int(cy + Rg + 3)))),
    ]


def build_zoom_board(name, discs):
    """局部 10x NEAREST 取证板：行=区域，列=A/L/F（纯圆盘，浅灰底）。"""
    c = CFG[name]
    z = 10
    regions = crop_regions(name)
    pad, name_w, col_head_h = 14, 118, 34
    # 每行尺寸由该区域最大裁框决定
    row_sizes = []
    for rname, box in regions:
        cw, ch = box[2] - box[0], box[3] - box[1]
        row_sizes.append((cw * z, ch * z))
    cell_w = max(s[0] for s in row_sizes)
    width = name_w + pad * 2 + cell_w * 3 + pad * 2
    row_h_max = max(s[1] for s in row_sizes)
    height = col_head_h + sum(s[1] + pad * 2 for s in row_sizes) + pad
    board = Image.new("RGB", (width, height), COL_BG)
    d = ImageDraw.Draw(board)
    f_col = get_font(22)
    f_row = get_font(21)

    x0 = name_w + pad
    for i, (key, label) in enumerate([("A", "v34-A"), ("L", "v35-L"), ("F", "v35-F")]):
        d.text((x0 + i * (cell_w + pad) + 6, 6), label, font=f_col, fill=COL_A)

    y = col_head_h
    for (rname, box), (cw_z, ch_z) in zip(regions, row_sizes):
        d.text((pad, y + pad + ch_z // 2 - 12), rname, font=f_row, fill=COL_A)
        for i, key in enumerate(["A", "L", "F"]):
            x = x0 + i * (cell_w + pad)
            crop = Image.fromarray(discs[key], "RGBA").crop(box)
            cw, ch = crop.size
            bg = Image.new("RGB", (cw, ch), COL_BG)
            panel = composite_bg(np.array(crop), bg)
            panel = panel.resize((cw * z, ch * z), Image.NEAREST)
            board.paste(panel, (x, y + pad))
            d.rectangle([x, y + pad, x + cw * z - 1, y + pad + ch * z - 1],
                        outline=(196, 202, 212))
        y += ch_z + pad * 2

    out_path = os.path.join(ROOT, f"v35_zoom_{c['tag']}.png")
    board.save(out_path)
    return out_path


def save_standalone_f(name, full_f):
    """v35-F 单张 5x 成品（棋盘底，LANCZOS），延续 v34A_final 观感。"""
    c = CFG[name]
    scale = 5
    h, w = full_f.shape[:2]
    bg = checker_rgb(w, h, tile=5)
    panel = composite_bg(full_f, bg).resize((w * scale, h * scale), Image.LANCZOS)
    out_path = os.path.join(ROOT, f"starplate_v35F_final_{c['tag']}.png")
    panel.save(out_path)
    return out_path


def main():
    for name in ORDER:
        discs, fulls = {}, {}
        discs["A"] = load_rgba(os.path.join(V34, f"{name}_v34A_disc.png"))
        a_full_name = f"{name}_v34A_{'silver' if CFG[name]['disabled'] else 'blue'}.png"
        fulls["A"] = load_rgba(os.path.join(V34, a_full_name))
        for vkey in ("L", "F"):
            d_arr, f_arr = build_disc(name, vkey)
            discs[vkey] = d_arr
            fulls[vkey] = f_arr
        p1 = build_full_board(name, fulls)
        p2 = build_zoom_board(name, discs)
        p3 = save_standalone_f(name, fulls["F"])
        print(f"[board] {p1}")
        print(f"[board] {p2}")
        print(f"[final] {p3}")
    print("V35_BUILD_DONE")


if __name__ == "__main__":
    main()
