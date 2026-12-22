#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
v41：把用户上传的高清圆盘主体（彩色=常态/悬停，银灰=禁用）抠透明底，
按原素材画布与圆盘轮廓位置缩放置入，再叠加 v30 的金色字体（原生画布对齐）。

- 输出画布尺寸严格等于游戏原始素材：normal 135×120，hover/pressed 147×133，disabled 135×120
- 圆盘位置锚定原素材轮廓包围盒（原图与 v30 圆盘逐像素对齐，NCC=0.999）
- 文字层沿用 /workspace/work/starplate_v30/*_text_gold.png（核心字形尺寸与原始蓝字一致；
  上移 5/6px 抵消 v30 画布在底部多留的 shift）
- 仅产出预览 PNG 到 /workspace/work/starplate_v41，不改任何游戏素材与 data.json
"""
import json
import numpy as np
import cv2
from PIL import Image, ImageDraw, ImageFont

ROOT = "/workspace"
OUT = "/workspace/work/starplate_v41"
UP = "/workspace/work/v41_upload"
V30 = "/workspace/work/starplate_v30"
ORIG = "/workspace/work/slim/assets/www/assets/images"
FONT = "/usr/share/fonts/opentype/noto-cjk-otf/NotoSansCJKsc-Bold.otf"

UPLOADS = {
    "color": f"{UP}/1797943132345.png",
    "silver": f"{UP}/1797943128686.png",
}

# 原素材圆盘轮廓包围盒（alpha>128，坐标基于各自原生画布）
TARGETS = {
    "normal":   dict(w=135, h=120, bbox=(13, 0, 116, 112), name="3168340070",
                     text_gold=f"{V30}/3168340070_text_gold.png", shift=5),
    "hover":    dict(w=147, h=133, bbox=(14, 1, 127, 123), name="1666869563",
                     text_gold=f"{V30}/1666869563_text_gold.png", shift=6),
    "disabled": dict(w=135, h=120, bbox=(13, 0, 116, 112), name="2672359188",
                     text_gold=f"{V30}/2672359188_text_gold.png",
                     text_silver=f"{V30}/2672359188_text_silver.png", shift=5),
}

BG = (232, 235, 240)


def extract_disc(path):
    """从近白棋盘底中抠出圆盘主体：返回裁到包围盒的 float RGBA(0..1) 与原始 bbox。"""
    rgb = np.array(Image.open(path).convert("RGB")).astype(np.float32)
    mn = rgb.min(2); mx = rgb.max(2)
    # 背景 = 明亮且近中性（棋盘格 247~255，轻微蓝调）
    bg_like = ((mn >= 232) & ((mx - mn) <= 14)).astype(np.uint8)
    n, lab, stats, _ = cv2.connectedComponentsWithStats(bg_like, 4)
    outer_label = int(lab[0, 0])
    if outer_label == 0:
        outer_label = int(np.argmax(stats[1:, cv2.CC_STAT_AREA])) + 1
    outer = (lab == outer_label)
    fg = (~outer).astype(np.uint8)
    n2, lab2, st2, _ = cv2.connectedComponentsWithStats(fg, 8)
    big = int(np.argmax(st2[1:, cv2.CC_STAT_AREA])) + 1  # 只保留最大连通域（排除水印）
    m = (lab2 == big)
    # 背景参考色（取外背景像素中位数）
    bgc = np.median(rgb[outer], axis=0)
    bgL = float(0.299 * bgc[0] + 0.587 * bgc[1] + 0.114 * bgc[2])
    # 边界带：外轮廓附近 3px
    dist_fg = cv2.distanceTransform(m.astype(np.uint8), cv2.DIST_L2, 3)
    dist_bg = cv2.distanceTransform((~m).astype(np.uint8), cv2.DIST_L2, 3)
    band = ((dist_fg > 0) & (dist_fg <= 3.0)) | ((dist_bg > 0) & (dist_bg <= 2.0))
    # 对边界带按亮度做抠像（外轮廓是黑描边，可近似为“黑 over 白”）
    L = 0.299 * rgb[..., 0] + 0.587 * rgb[..., 1] + 0.114 * rgb[..., 2]
    alpha_lum = np.clip((bgL - L) / max(bgL - 4.0, 1.0), 0.0, 1.0)
    alpha = np.where(m, 1.0, 0.0).astype(np.float32)
    alpha[band] = alpha_lum[band]
    # 边界带反预乘，去白边
    out_rgb = rgb.copy() / 255.0
    a3 = alpha[..., None]
    with np.errstate(divide="ignore", invalid="ignore"):
        unpre = (out_rgb - (1.0 - a3) * (bgc / 255.0)) / np.maximum(a3, 0.04)
    unpre = np.clip(unpre, 0.0, 1.0)
    sel = band & (alpha > 0.02)
    out_rgb[sel] = unpre[sel]
    # 包围盒（取 alpha>0 的边界）
    ys, xs = np.where(alpha > 0.02)
    x0, x1, y0, y1 = int(xs.min()), int(xs.max()) + 1, int(ys.min()), int(ys.max()) + 1
    rgba = np.dstack([out_rgb[y0:y1, x0:x1], alpha[y0:y1, x0:x1]]).astype(np.float32)
    return rgba, (x0, y0, x1, y1)


def resize_premult(rgba, tw, th):
    """预乘 alpha 后 LANCZOS 缩放，再反预乘。"""
    h, w = rgba.shape[:2]
    a = rgba[..., 3]
    prem = rgba[..., :3] * a[..., None]
    def rsz(ch):
        im = Image.fromarray(ch.astype(np.float32), mode="F")
        return np.array(im.resize((tw, th), Image.Resampling.LANCZOS), dtype=np.float32)
    ar = np.clip(rsz(a), 0.0, 1.0)
    out = np.zeros((th, tw, 4), np.float32)
    for c in range(3):
        ch = np.clip(rsz(prem[..., c]), 0.0, 1.0)
        with np.errstate(divide="ignore", invalid="ignore"):
            out[..., c] = np.clip(ch / np.maximum(ar, 1e-3), 0.0, 1.0)
    out[..., 3] = ar
    return out


DISC_DY = -7  # 圆盘主体整体上移 7px（在 5px 基础上再上移 2px；文字层位置不动）


def top_ext(tgt):
    """为容纳上移后的完整吊环，画布顶部需要额外延展的行数。"""
    return max(0, -(tgt["bbox"][1] + DISC_DY))


def place_disc(rgba, tgt):
    """等比缩放到目标轮廓高度（顶部对齐目标 bbox 顶，再整体上移 DISC_DY），水平居中于目标 bbox。
    画布顶部延展 extra=top_ext(tgt) 行，圆盘整体下移 extra 放入（等效于画布向上延展、内容相对画布下移）。"""
    extra = top_ext(tgt)
    new_h = tgt["h"] + extra
    x0, y0, x1, y1 = tgt["bbox"]
    bw, bh = x1 - x0, y1 - y0
    sh, sw = rgba.shape[:2]
    scale = bh / sh
    tw = max(1, int(round(sw * scale)))
    th = bh
    small = resize_premult(rgba, tw, th)
    cx = (x0 + x1) / 2.0
    px = int(round(cx - tw / 2.0))
    py = y0 + DISC_DY + extra
    canvas = np.zeros((new_h, tgt["w"], 4), np.float32)
    # 裁剪到画布内
    sx0, sy0 = max(0, -px), max(0, -py)
    dx0, dy0 = max(0, px), max(0, py)
    cw = min(tw - sx0, tgt["w"] - dx0)
    chh = min(th - sy0, new_h - dy0)
    canvas[dy0:dy0 + chh, dx0:dx0 + cw] = small[sy0:sy0 + chh, sx0:sx0 + cw]
    return (canvas * 255.0 + 0.5).astype(np.uint8), (px, py, px + tw, py + th)


def crop_text(path, shift, w, h, extra_top=0):
    a = np.array(Image.open(path).convert("RGBA"))
    assert a.shape[1] == w and a.shape[0] >= h + shift, (path, a.shape)
    t = np.ascontiguousarray(a[shift:shift + h])
    if extra_top:
        pad = np.zeros((extra_top, w, 4), np.uint8)
        t = np.ascontiguousarray(np.vstack([pad, t]))
    return t


def composite(disc_rgba, text_rgba):
    suf = Image.fromarray(disc_rgba, "RGBA")
    tif = Image.fromarray(text_rgba, "RGBA")
    return Image.alpha_composite(suf, tif)


def flatten(im, bg=BG):
    a = np.array(im.convert("RGBA")).astype(np.float32)
    al = a[..., 3:4] / 255.0
    return (a[..., :3] * al + np.array(bg, np.float32) * (1 - al)).astype(np.uint8)


def checker(w, h, s=6):
    a = np.zeros((h, w, 3), np.uint8); a[:] = 238
    for y in range(0, h, s):
        for x in range(0, w, s):
            if (x // s + y // s) % 2:
                a[y:y + s, x:x + s] = 216
    return Image.fromarray(a, "RGB")


def tile(im, Z=6, label="", sub=""):
    flat = flatten(im)
    base = Image.fromarray(flat, "RGB").resize((im.width * Z, im.height * Z), Image.Resampling.NEAREST)
    lab_h = 54
    t = Image.new("RGB", (base.width + 16, base.height + lab_h), (255, 255, 255))
    dd = ImageDraw.Draw(t)
    if label:
        dd.text((8, 5), label, font=ImageFont.truetype(FONT, 19), fill=(20, 24, 34))
    if sub:
        dd.text((8, 28), sub, font=ImageFont.truetype(FONT, 14), fill=(120, 126, 140))
    t.paste(base, (8, lab_h))
    return t


def main():
    import os
    os.makedirs(OUT, exist_ok=True)
    discs = {}
    for key, path in UPLOADS.items():
        rgba, bb = extract_disc(path)
        discs[key] = rgba
        print(f"[extract] {key}: bbox={bb} size={bb[2]-bb[0]}x{bb[3]-bb[1]} aspect={(bb[2]-bb[0])/(bb[3]-bb[1]):.4f}")

    outputs = {}
    for tag in ("normal", "hover", "disabled"):
        tgt = TARGETS[tag]
        key = "silver" if tag == "disabled" else "color"
        disc_rgba, placed = place_disc(discs[key], tgt)
        p = f"{OUT}/{tgt['name']}_v41_disc.png"
        Image.fromarray(disc_rgba, "RGBA").save(p)
        variants = [("gold", tgt["text_gold"])]
        if tag == "disabled":
            variants.append(("silver", tgt["text_silver"]))  # 备选存档，不作为主图
        for style, tpath in variants:
            text = crop_text(tpath, tgt["shift"], tgt["w"], tgt["h"], top_ext(tgt))
            comp = composite(disc_rgba, text)
            cp = f"{OUT}/{tgt['name']}_v41_{style}.png"
            comp.save(cp)
            outputs[(tag, style)] = (comp, cp)
            print(f"[build] {tag}/{style}: {comp.size} extra_top={top_ext(tgt)} placed={placed} -> {cp}")

    # ---------- 预览总览：2×2 四态（normal金 / hover金 / pressed金 / disabled金） ----------
    states = [
        ("normal（常态）", outputs[("normal", "gold")][0], f"{outputs[('normal', 'gold')][0].width}×{outputs[('normal', 'gold')][0].height} · 3168340070 · 金字"),
        ("hover（悬停）", outputs[("hover", "gold")][0], f"{outputs[('hover', 'gold')][0].width}×{outputs[('hover', 'gold')][0].height} · 1666869563 · 金字"),
        ("pressed（按下）", outputs[("hover", "gold")][0], f"{outputs[('hover', 'gold')][0].width}×{outputs[('hover', 'gold')][0].height} · 与 hover 共用同一张图 · 金字"),
        ("disabled（禁用）", outputs[("disabled", "gold")][0], f"{outputs[('disabled', 'gold')][0].width}×{outputs[('disabled', 'gold')][0].height} · 2672359188 · 金字"),
    ]
    tiles = [tile(im, 6, t, s) for t, im, s in states]
    pad = 20
    col_w = max(t.width for t in tiles)
    row_h = max(t.height for t in tiles)
    board = Image.new("RGB", (col_w * 2 + pad * 3, row_h * 2 + pad * 3 + 56), (236, 238, 242))
    dd = ImageDraw.Draw(board)
    dd.text((pad, 14), "天启星盘 UI · v41 四态整体（优化圆盘 + 金色字体）", font=ImageFont.truetype(FONT, 26), fill=(24, 28, 38))
    for i, t in enumerate(tiles):
        r, c = divmod(i, 2)
        board.paste(t, (pad + c * (col_w + pad), 56 + pad + r * (row_h + pad)))
    bp = f"{ROOT}/starplate_v41_preview_4states.png"
    board.save(bp)
    bp2 = f"{ROOT}/starplate_v41_preview_all.png"
    board.save(bp2)
    print("[preview]", bp, board.size)

    # 单张 6× 放大图（方便内联查看）
    for (tag, style), (im, _) in outputs.items():
        tp = f"{ROOT}/starplate_v41_{tag}_{style}_x6.png"
        tile(im, 6, f"{tag} · {style}（{im.width}×{im.height}）", "v41 优化圆盘 + v30 字体").save(tp)
        print("[tile]", tp)

    # ---------- 对比板：原始素材 vs v41（每态一行：5x，竖排） ----------
    rows = []
    for tag in ("normal", "hover", "disabled"):
        tgt = TARGETS[tag]
        orig = Image.open(f"{ORIG}/{tgt['name']}.webp").convert("RGBA")
        new = outputs[(tag, "gold")][0]
        a = tile(orig, 5, f"原素材 {tag}", f"{orig.width}×{orig.height} 含蓝字")
        b = tile(new, 5, f"v41 {tag}（金字）", f"{new.width}×{new.height} 优化圆盘 + 金色字体")
        row = Image.new("RGB", (a.width + b.width + 30, max(a.height, b.height)), (236, 238, 242))
        row.paste(a, (0, 0)); row.paste(b, (a.width + 30, 0))
        rows.append(row)
    W2 = max(r.width for r in rows)
    H2 = sum(r.height for r in rows) + 18 * (len(rows) + 1)
    comp_board = Image.new("RGB", (W2, H2), (236, 238, 242))
    y = 18
    for r in rows:
        comp_board.paste(r, (18, y)); y += r.height + 18
    cp2 = f"{ROOT}/starplate_v41_before_after.png"
    comp_board.save(cp2)
    print("[compare]", cp2, comp_board.size)

    # ---------- 自检 ----------
    for (tag, style), (im, p) in outputs.items():
        chk = Image.open(p); chk.verify()
        chk2 = Image.open(p).convert("RGBA")
        arr = np.array(chk2)
        ys, xs = np.where(arr[..., 3] > 8)
        exp = (TARGETS[tag]["w"], TARGETS[tag]["h"] + top_ext(TARGETS[tag]))
        d = np.array(Image.open(f"{OUT}/{TARGETS[tag]['name']}_v41_disc.png").convert("RGBA"))
        dtop = int((d[0, :, 3] > 128).sum())
        print(f"[verify] {tag}/{style} {chk2.size} 期望{exp} 一致: {chk2.size == exp} bbox=({xs.min()},{ys.min()})-({xs.max()+1},{ys.max()+1}) 圆盘顶行宽={dtop}")


if __name__ == "__main__":
    main()
