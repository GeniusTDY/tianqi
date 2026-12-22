#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
天启星盘 v36 —— 仅针对用户圈出的底部左右 seam junction 做局部修复。

靶点（v36 取证确认）：
  T1 seam 行横贯的异常亮/混色 1-3px 行；
  T2 seam 下方同环带内的暗红斑驳 / 橄榄灰脏块 / 灰度白斑；
  T3 蓝环、三角纹下端被 seam 截断的断头。

方法（吸取 v33 教训：不按垂直列跨材质插值）：
  * 以圆心/半径建极坐标；对每个半径 r，取上半圆真实区 (y < seam-6) 的
    Lab 中位数作为该同心圆环的“真实剖面” profile(r)，并沿 r 轻平滑；
  * 仅在左右两个 junction 的窄角度扇区（沿同一圆环 q 角距）与 seam 下
    20px 内，把像素向同 r 的 profile 按角度衰减权重混合；
  * seam 核心行 (q<=3deg) 强制融合；重建侧远处对高对比结构
    （Sobel 梯度 / 与 profile 色差大：三角纹、刻线、黑边）降权保护；
  * 真实侧 q<-2 与 alpha 半透明边缘逐像素不动；alpha 通道不变；
  * 禁用态处理后重新强制 A=128/B=125 中性灰。

两档：M（精致，推荐先看）/ H（加强，更明显）。
输入：v35-F disc；文字层复用 v30 最终栅格。输出到本目录，不碰游戏目录。
"""
import os
import numpy as np
import cv2
from PIL import Image, ImageDraw, ImageFont

V35 = "/workspace/work/starplate_v35"
V30 = "/workspace/work/starplate_v30"
OUT = "/workspace/work/starplate_v36"
os.makedirs(OUT, exist_ok=True)

FONT = "/usr/share/fonts/opentype/noto-cjk-otf/NotoSansCJKsc-Bold.otf"
def get_font(s):
    return ImageFont.truetype(FONT, s)

# name, 展示 tag, 文字后缀, w, h, seam, cx, cy, Rg, disabled, 对比裁窗 L/R
ORDER = [
    ("1666869563", "hover",    "blue",   147, 139, 84, 69.50, 67.68, 48.19, False,
     (10, 66, 72, 120), (82, 64, 132, 116)),
    ("3168340070", "normal",   "blue",   135, 125, 74, 63.56, 60.71, 43.45, False,
     (6, 58, 66, 112),  (74, 56, 124, 108)),
    ("2672359188", "disabled", "silver", 135, 125, 74, 63.56, 60.71, 43.45, True,
     (6, 58, 66, 112),  (74, 56, 124, 108)),
]

STRENGTH = {
    "M": dict(k_core=0.82, sigma=9.0,  dmax=24.0, grad_thr=38.0, dE_thr=30.0, keep=0.15),
    "H": dict(k_core=0.93, sigma=12.0, dmax=30.0, grad_thr=46.0, dE_thr=38.0, keep=0.28),
}


def load_rgba(p):
    return np.array(Image.open(p).convert("RGBA"))


def build_profile(lab, alpha, yy, xx, r, seam):
    """每个半径 0.5px 分箱，取上半圆真实区 Lab 中位数；沿 r 一维平滑。"""
    H, W = lab.shape[:2]
    rmax = float(np.ceil(r.max() * 2) / 2.0)
    bins = np.arange(0, rmax + 0.51, 0.5)
    idx = np.clip(np.digitize(r, bins) - 1, 0, len(bins) - 2)
    valid = (alpha == 255) & (yy < seam - 6)
    prof = np.zeros((len(bins) - 1, 3), np.float32)
    centers = (bins[:-1] + bins[1:]) * 0.5
    for bi in range(len(bins) - 1):
        m = valid & (idx == bi)
        if m.sum() >= 6:
            prof[bi] = np.median(lab[m], axis=0)
        else:
            prof[bi] = np.nan
    # 空缺箱线性插值
    for ch in range(3):
        col = prof[:, ch]
        good = ~np.isnan(col)
        if good.sum() >= 2:
            col[~good] = np.interp(centers[~good], centers[good], col[good])
    # 沿半径轻平滑（σ≈1.1px）
    prof = cv2.GaussianBlur(prof.reshape(1, -1, 3), (1, 5), 1.1).reshape(-1, 3)
    return centers, prof


def refine_junctions(rgba, cfg, sp):
    name, tag, suffix, W, H, seam, cx, cy, Rg, disabled, boxL, boxR = cfg
    arr = rgba.copy()
    rgb = arr[..., :3].astype(np.float32)
    alpha = arr[..., 3]
    lab = cv2.cvtColor(arr[..., :3], cv2.COLOR_RGB2LAB).astype(np.float32)

    yy, xx = np.mgrid[0:H, 0:W]
    dx = xx.astype(np.float32) - cx
    dy = yy.astype(np.float32) - cy
    r = np.hypot(dx, dy).astype(np.float32)
    theta = (np.degrees(np.arctan2(dy, dx)) + 360.0) % 360.0

    centers, prof = build_profile(lab, alpha, yy, xx, r, seam)
    # 逐像素取同 r 剖面（线性）
    ref = np.empty_like(lab)
    ri = np.clip((r - centers[0]) / 0.5, 0, len(centers) - 1.001)
    i0 = np.floor(ri).astype(np.int32)
    fr = (ri - i0)[..., None]
    ref = prof[i0] * (1 - fr) + prof[np.minimum(i0 + 1, len(centers) - 1)] * fr

    # L 梯度（结构保护用）
    gx = cv2.Sobel(lab[..., 0], cv2.CV_32F, 1, 0, ksize=3)
    gy = cv2.Sobel(lab[..., 0], cv2.CV_32F, 0, 1, ksize=3)
    grad = cv2.magnitude(gx, gy)

    dy0 = seam - cy
    w = np.zeros((H, W), np.float32)
    # 仅在与 seam 圆相交的半径范围
    ring_ok = (r >= max(8.0, dy0 - 1.0)) & (r <= Rg + 5.5) & (alpha > 250)
    a_s = np.degrees(np.arcsin(np.clip(dy0 / np.maximum(r, 1e-3), -1, 1)))
    a_s = np.where(r > dy0, a_s, 0.0)

    # 右 junction：q = theta - a_s；左 junction：q = (180-a_s) - theta
    qR = theta - a_s
    qL = (180.0 - a_s) - theta
    # 左右各自权重后取较大者（两扇区不重叠）
    def angle_weight(qv):
        k = sp["k_core"]; sig = sp["sigma"]; dmax = sp["dmax"]
        ww = np.zeros_like(qv)
        m0 = (qv >= -2.0) & (qv <= 0.0)
        ww[m0] = k * 0.5 * np.clip((qv[m0] + 2.0) / 2.0, 0, 1)
        m1 = (qv > 0.0) & (qv <= 3.0)
        ww[m1] = k * (0.5 + 0.5 * qv[m1] / 3.0)
        m2 = (qv > 3.0) & (qv <= dmax)
        ww[m2] = k * np.exp(-((qv[m2] - 3.0) / sig) ** 2)
        return ww

    wR = angle_weight(qR)
    wL = angle_weight(qL)
    w = np.maximum(wR, wL) * ring_ok

    # 结构保护：重建侧(q>3)高梯度/大色差像素降权，保留三角纹、刻线、黑边
    dE = np.sqrt(((lab - ref) ** 2).sum(2))
    qmax = np.maximum(np.where(wR > 0, qR, -99), np.where(wL > 0, qL, -99))
    protect = (qmax > 3.0) & ((dE > sp["dE_thr"]) | (grad > sp["grad_thr"]))
    w[protect] *= sp["keep"]

    # 仅 seam 下 20px（再上由 q>=-2 自然限制），且不越过圆盘底部
    w[yy > seam + 20] = 0.0
    w = np.clip(w, 0, 0.95)

    lab2 = lab * (1.0 - w[..., None]) + ref * w[..., None]

    if disabled:
        lab2[..., 1] = 128.0
        lab2[..., 2] = 125.0

    rgb2 = cv2.cvtColor(np.clip(lab2, 0, 255).astype(np.uint8), cv2.COLOR_LAB2RGB)
    out = arr.copy()
    out[..., :3] = rgb2
    changed = int((w > 0.02).sum())
    mad = float(np.abs(lab2 - lab).mean())
    return out, changed, mad


def save_bundle(arr, name, tag, suffix, vkey):
    disc_png = f"{OUT}/{name}_{vkey}_disc.png"
    disc_webp = f"{OUT}/{name}_{vkey}_disc.webp"
    Image.fromarray(arr, "RGBA").save(disc_png)
    Image.fromarray(arr, "RGBA").save(disc_webp, lossless=True, quality=100,
                                      method=6, exact=True)
    # 合成 v30 文字层
    text_p = f"{V30}/{name}_text_{suffix}.png"
    text = Image.open(text_p).convert("RGBA")
    comp = Image.alpha_composite(Image.fromarray(arr, "RGBA"), text)
    comp_arr = np.array(comp)
    cp = f"{OUT}/{name}_{vkey}_{suffix}.png"
    cw = f"{OUT}/{name}_{vkey}_{suffix}.webp"
    comp.save(cp)
    comp.save(cw, lossless=True, quality=100, method=6, exact=True)

    # 回读校验
    rb = np.array(Image.open(disc_png).convert("RGBA"))
    assert rb.shape == arr.shape and np.array_equal(rb, arr), f"PNG roundtrip {disc_png}"
    wb = np.array(Image.open(disc_webp).convert("RGBA"))
    assert wb.shape == arr.shape and np.abs(wb.astype(int) - arr.astype(int)).max() <= 2
    cb = np.array(Image.open(cp).convert("RGBA"))
    assert cb.shape == comp_arr.shape and np.array_equal(cb, comp_arr)
    return cp


def checker_bg(w, h, tile=5):
    bg = Image.new("RGB", (w, h), (235, 238, 244))
    d = ImageDraw.Draw(bg)
    for y in range(0, h, tile):
        for x in range(0, w, tile):
            if ((x // tile) + (y // tile)) % 2 == 0:
                d.rectangle([x, y, x + tile - 1, y + tile - 1], fill=(224, 228, 236))
    return bg


def make_boards(key, cfg, base_arr, m_arr, h_arr):
    name, tag, suffix, W, H, seam, cx, cy, Rg, disabled, boxL, boxR = cfg
    Z = 14
    for pos, box in (("L", boxL), ("R", boxR)):
        x0, y0, x1, y1 = box
        w, h = x1 - x0, y1 - y0
        tiles = []
        for label, arr in (("v35F", base_arr), ("v36-M", m_arr), ("v36-H", h_arr)):
            crop = Image.fromarray(arr[y0:y1, x0:x1], "RGBA")
            bg = Image.new("RGB", (w, h), (238, 241, 246))
            bg.paste(crop, (0, 0), crop)
            big = bg.resize((w * Z, h * Z), Image.NEAREST)
            dr = ImageDraw.Draw(big)
            sy = (seam - y0) * Z
            dr.line([(0, sy), (w * Z, sy)], fill=(255, 0, 255), width=2)
            tiles.append((label, big))
        head = 34; pad = 10
        Wb = sum(t.width for _, t in tiles) + pad * (len(tiles) + 1)
        Hb = h * Z + head + pad * 2
        board = Image.new("RGB", (Wb, Hb), (18, 22, 32))
        d = ImageDraw.Draw(board)
        x = pad
        for label, t in tiles:
            d.text((x, 7), f"{tag} {pos}  {label}  14x  (seam y={seam})",
                   font=get_font(20), fill=(255, 214, 126))
            board.paste(t, (x, head))
            x += t.width + pad
        out = f"/workspace/v36_junction_{key}_{pos}.png"
        board.save(out)
        print("  board", out, board.size)


def main():
    finals = {"M": [], "H": []}
    for cfg in ORDER:
        name, tag, suffix = cfg[0], cfg[1], cfg[2]
        base = load_rgba(f"{V35}/{name}_v35F_disc.png")
        outs = {}
        for vkey, sp in STRENGTH.items():
            arr, changed, mad = refine_junctions(base, cfg, sp)
            cp = save_bundle(arr, name, tag, suffix, f"v36{vkey}")
            outs[vkey] = arr
            # 5x 棋盘成品预览
            comp = Image.open(cp).convert("RGBA")
            bg = checker_bg(comp.width, comp.height, tile=5)
            bg.paste(comp, (0, 0), comp)
            prev = bg.resize((comp.width * 5, comp.height * 5), Image.LANCZOS)
            fp = f"/workspace/starplate_v36{vkey}_final_{tag}.png"
            prev.save(fp)
            finals[vkey].append(fp)
            print(f"[v36-{vkey}] {tag:8s} {name} {comp.width}x{comp.height} "
                  f"touch_px={changed:4d} meanLabDelta={mad:.2f} -> {os.path.basename(cp)}")
        make_boards(tag, cfg, base, outs["M"], outs["H"])
    print("V36_BUILD_DONE")


if __name__ == "__main__":
    main()
