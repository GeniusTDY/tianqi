#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
天启星盘 v35-HD：在 v35-F 精修成品基础上出 2x / 3x 高清预览（仅预览，不部署）。

做法：
  * 圆盘：v35-F disc（原生 135x125 / 147x139）做「预乘 alpha」LANCZOS4 放大，
    避免透明黑 RGB 在轮廓/白边处渗成黑边；再施加极轻亮度清晰（amount 0.10）。
  * 文字：复用 build_v30 的 8x 超采样字形/描边管线，只把末端降采样目标从
    原生 1x 改为 Sx（2x 时相对输出仍有 4x SS，3x 时有 2.67x SS），边缘保持锐利。
  * 合成与 v35 相同（圆盘在下、v30 风格文字在上），禁用态用 silver。
  * 输出 HD PNG + 无损 WebP 并回读断言；另出棋盘底平铺预览与 100% 取证板。

不修改游戏目录、data.json、v30/v34/v35 原生文件。
"""
import os
import sys
import cv2
import numpy as np
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
V35_DIR = HERE
V30_DIR = "/workspace/work/starplate_v30"
sys.path.insert(0, V35_DIR)
sys.path.insert(0, V30_DIR)

import build_v35 as B   # noqa: E402  复用 CFG / ORDER / checker / 字体
import build_v30 as V30  # noqa: E402

ROOT = "/workspace"
GAME_IMG = "/workspace/work/slim/assets/www/assets/images"
HD_OUT = os.path.join(V35_DIR, "hd")
os.makedirs(HD_OUT, exist_ok=True)

SCALES = (2, 3)
SHARP_SIGMA = 1.0
SHARP_AMOUNT = 0.06
DISC_ALPHA_PRESMOOTH = 0.6  # 放大前轻柔原生 alpha，消除轮廓阶梯振铃（仅圆盘）


# ------------------------------------------------------------ 预乘 alpha 缩放
def resize_rgba_to(arr, w_out, h_out, interp=cv2.INTER_LANCZOS4, alpha_sigma=0.0):
    """正确处理透明边缘的 RGBA 缩放：先预乘 RGB*a，缩放后再反预乘。

    alpha_sigma>0 时先在原生分辨率轻柔 alpha，让低清阶梯轮廓在放大后转成
    均匀的抗锯齿过渡（只用于圆盘；文字来自 8x SS 画布，不需要）。
    """
    a = arr[..., 3].astype(np.float32) / 255.0
    if alpha_sigma > 0.0:
        a = np.clip(cv2.GaussianBlur(a, (0, 0), alpha_sigma), 0.0, 1.0)
    rgb = arr[..., :3].astype(np.float32)
    prem = rgb * a[..., None]
    prem_up = cv2.resize(prem, (w_out, h_out), interpolation=interp)
    a_up = np.clip(cv2.resize(a, (w_out, h_out), interpolation=interp), 0.0, 1.0)
    rgb_up = np.zeros_like(prem_up)
    m = a_up > 1e-4
    rgb_up[m] = np.clip(prem_up[m] / a_up[m, None], 0.0, 255.0)
    out = np.empty((h_out, w_out, 4), dtype=np.uint8)
    out[..., :3] = np.rint(rgb_up).astype(np.uint8)
    out[..., 3] = np.rint(a_up * 255.0).astype(np.uint8)
    return out


def gentle_sharpen_disc(disc_hd):
    """只在有 alpha 的圆盘像素上做极轻反锐化，补偿放大发软；不碰 alpha。"""
    rgb = disc_hd[..., :3].astype(np.float32)
    blur = cv2.GaussianBlur(rgb, (0, 0), SHARP_SIGMA)
    sharp = rgb * (1.0 + SHARP_AMOUNT) - blur * SHARP_AMOUNT
    m = disc_hd[..., 3:4] > 0
    disc_hd[..., :3] = np.where(m, np.clip(sharp, 0, 255), rgb).astype(np.uint8)
    return disc_hd


# ------------------------------------------------------------ HD 文字层
def render_text_hd(name, scale, style):
    """复制 v30.render_text_layer 的构造（其内部固定 SS=8），仅改末端输出分辨率。"""
    cfg = V30.CFG[name]
    w, h0, shift = cfg["w"], cfg["h0"], cfg["shift"]
    h = h0 + shift
    sw, sh = w * V30.SS, h * V30.SS

    src = np.array(Image.open(os.path.join(GAME_IMG, f"{name}.webp")).convert("RGBA"))
    title_mask, blue = V30.build_title_mask(src)

    bys, bxs = np.where(blue)
    bx0, bx1 = int(bxs.min()), int(bxs.max()) + 1
    by0 = int(bys.min()) + shift
    by1 = int(bys.max()) + 1 + shift
    tw, th = bx1 - bx0, by1 - by0

    glyph = V30.glyph_core_for_box(tw, th)
    core = np.zeros((sh, sw), np.uint8)
    core[by0 * V30.SS:by1 * V30.SS, bx0 * V30.SS:bx1 * V30.SS] = glyph
    filled = V30.fill_holes(core)

    base = Image.new("RGBA", (sw, sh), (0, 0, 0, 0))
    if style == "blue":
        white = V30.expand_mask(filled, 3.0)
        base.alpha_composite(V30.color_layer(sw, sh, white, (255, 255, 255)))
        base.alpha_composite(V30.color_layer(sw, sh, core, (0, 60, 255)))
    elif style == "silver":
        outer = V30.expand_mask(filled, 3.5)
        dark = V30.expand_mask(filled, 1.9)
        base.alpha_composite(V30.color_layer(sw, sh, outer, (248, 251, 255)))
        base.alpha_composite(V30.color_layer(sw, sh, dark, (76, 85, 101)))
        ys, _ = np.where(core > 0)
        grad = V30.vertical_gradient(
            sw, sh, int(ys.min()), int(ys.max()) + 1,
            [(0.0, (255, 255, 255)), (0.46, (222, 229, 241)),
             (0.78, (181, 191, 207)), (1.0, (128, 138, 156))])
        ink = Image.new("RGBA", (sw, sh), (0, 0, 0, 0))
        ink.paste(grad, (0, 0), Image.fromarray(core * 255, "L"))
        base.alpha_composite(ink)
    else:
        raise ValueError(style)

    return resize_rgba_to(np.array(base), w * scale, h * scale, cv2.INTER_LANCZOS4)


# ------------------------------------------------------------ 构建 HD 成品
def build_hd(name, scale):
    c = B.CFG[name]
    w, h = 147 if name == "1666869563" else 135, (139 if name == "1666869563" else 125)
    W, H = w * scale, h * scale

    disc = B.load_rgba(os.path.join(V35_DIR, f"{name}_v35F_disc.png"))
    assert disc.shape[:2] == (h, w), (name, disc.shape)
    disc_hd = resize_rgba_to(
        disc, W, H, cv2.INTER_LANCZOS4, alpha_sigma=DISC_ALPHA_PRESMOOTH)
    disc_hd = gentle_sharpen_disc(disc_hd)

    style = "silver" if c["disabled"] else "blue"
    text_hd = render_text_hd(name, scale, style)
    assert text_hd.shape[:2] == (H, W)

    base = Image.fromarray(disc_hd, "RGBA")
    base.alpha_composite(Image.fromarray(text_hd, "RGBA"))
    full = np.array(base)

    png = os.path.join(HD_OUT, f"{name}_v35F_hd{scale}.png")
    Image.fromarray(full, "RGBA").save(png)
    webp = png.replace(".png", ".webp")
    Image.fromarray(full, "RGBA").save(
        webp, "WEBP", lossless=True, quality=100, method=6, exact=True)
    assert np.array_equal(np.array(Image.open(png).convert("RGBA")), full)
    assert np.array_equal(np.array(Image.open(webp).convert("RGBA")), full)

    # 棋盘底平铺预览（棋盘格按倍率放大，视觉格距与原生 5px 一致）
    bg = B.checker_rgb(W, H, tile=5 * scale)
    flat = B.composite_bg(full, bg)
    preview = os.path.join(ROOT, f"starplate_v35HD{scale}_final_{c['tag']}.png")
    flat.save(preview)
    print(f"[hd{scale}] {c['label']} {W}x{H} -> {os.path.basename(png)} | preview {preview}")
    return full


# ------------------------------------------------------------ 取证板
def proof_board(name, hd3):
    """两行同尺寸对比：普通 3x LANCZOS 放大 vs v35-HD3 精绘；顶部附原生像素行。"""
    c = B.CFG[name]
    w, h = (147, 139) if name == "1666869563" else (135, 125)
    cx, cy, Rg, seam = c["cx"], c["cy"], c["Rg"], c["seam"]
    native_full = B.load_rgba(os.path.join(V35_DIR, f"{name}_v35F_{'silver' if c['disabled'] else 'blue'}.png"))

    regions = [
        ("文字区", (0, h - 38, w, h)),
        ("底部环带", (int(cx - 34), seam + 4, int(cx + 34), min(h, int(cy + Rg + 2)))),
        ("顶部轮廓", (int(cx - 30), 2, int(cx + 34), min(h, 34))),
    ]

    # 普通放大（整帧预乘 LANCZOS4，无额外锐化）
    plain3 = resize_rgba_to(native_full, w * 3, h * 3, cv2.INTER_LANCZOS4)

    pad = 16
    label_w = 150
    head_h = 40
    row_gap = 18
    # 每个区域 3 行：原生 NEAREST5 / 普通3x / HD3
    blocks = []
    max_w = 0
    total_h = head_h
    for rname, box in regions:
        x0, y0, x1, y1 = box
        cw, ch = x1 - x0, y1 - y0
        rows = [
            ("原生像素 5×", Image.fromarray(native_full, "RGBA").crop(box).resize((cw * 5, ch * 5), Image.NEAREST)),
            ("普通放大 3×", Image.fromarray(plain3, "RGBA").crop((x0 * 3, y0 * 3, x1 * 3, y1 * 3))),
            ("v35-HD3 精绘", Image.fromarray(hd3, "RGBA").crop((x0 * 3, y0 * 3, x1 * 3, y1 * 3))),
        ]
        blocks.append((rname, rows))
        bw = max(im.width for _, im in rows)
        bh = sum(im.height for _, im in rows) + row_gap * 2 + 30
        max_w = max(max_w, bw)
        total_h += bh + 26

    width = label_w + max_w + pad * 3
    board = Image.new("RGB", (width, total_h), B.COL_BG)
    d = ImageDraw.Draw(board)
    f_title = B.get_font(27)
    f_label = B.get_font(21)
    f_row = B.get_font(19)
    d.text((pad, 8), f"天启星盘 · {c['label']} · HD 高清预览取证（同区域对比，未部署）",
           font=f_title, fill=B.COL_A)

    y = head_h
    for rname, rows in blocks:
        d.text((pad, y + 6), rname, font=f_label, fill=B.COL_A)
        yy = y + 30
        for label, im in rows:
            bg = Image.new("RGB", im.size, B.COL_BG)
            panel = B.composite_bg(np.array(im), bg)
            board.paste(panel, (label_w + pad, yy))
            d.text((pad, yy + im.height // 2 - 10), label, font=f_row, fill=(70, 78, 96))
            d.rectangle([label_w + pad, yy, label_w + pad + im.width - 1, yy + im.height - 1],
                        outline=(196, 202, 212))
            yy += im.height + row_gap
        y = yy + 10

    out = os.path.join(ROOT, f"v35_hd_proof_{c['tag']}.png")
    board.save(out)
    print("[proof]", out, board.size)
    return out


def main():
    for name in B.ORDER:
        hd3 = None
        for scale in SCALES:
            full = build_hd(name, scale)
            if scale == 3:
                hd3 = full
        proof_board(name, hd3)
    print("V35_HD_DONE")


if __name__ == "__main__":
    main()
