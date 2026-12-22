#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
天启星盘 v34：回到 v30 clean 干净基底，只做「数据驱动的环带色彩统一」。

v31/v32 的颗粒回补、v33 的垂直列桥接都会在弧形环带上制造斑驳/混色，
本版不添加任何纹理/颗粒/锐化，也不做跨材质插值：
  1) 以 v30 disc_clean.png 为输入；
  2) 仅对底部重建月牙的两个纯材质带做 Lab 统计匹配（中位数 + 稳健方差）：
       - 最外金/银环：r ∈ [Rg-6.5, Rg+1]，theta 18..162（含用户圈的两端）
       - 底部中央红环：r ∈ [0.62Rg, 0.80Rg]，theta 50..130（避开两端金三角）
     参考统计取同一环带的上半圆真实像素（v30 上部颜色已验证忠于原画）；
  3) 不处理 r<0.58Rg 的内盘/指针/星芒，不处理金三角刻纹；
  4) A 版只做环带统一；B 版在 A 上再做轻量整体提亮增艳（禁用为灰阶对比）；
  5) alpha 逐像素不变；文字层沿用 v30 text_* 重新合成。
"""
import os
import cv2
import numpy as np
from PIL import Image

ROOT = "/workspace"
V30 = os.path.join(ROOT, "work/starplate_v30")
OUT = os.path.join(ROOT, "work/starplate_v34")
os.makedirs(OUT, exist_ok=True)

# name -> 几何（与 v30/v32/v33 同画布同圆心）
CFG = {
    "3168340070": dict(label="普通态", seam=74, cx=63.56, cy=60.71, Rg=43.45, disabled=False),
    "1666869563": dict(label="悬停/按下", seam=84, cx=69.50, cy=67.68, Rg=48.19, disabled=False),
    "2672359188": dict(label="禁用态", seam=74, cx=63.56, cy=60.71, Rg=43.45, disabled=True),
}
ORDER = ["3168340070", "1666869563", "2672359188"]


def load_lab(path):
    im = Image.open(path).convert("RGBA")
    arr = np.array(im)
    lab = cv2.cvtColor(arr[..., :3], cv2.COLOR_RGB2LAB).astype(np.float32)
    return arr, lab


def save_disc(arr_rgba, lab, path_png):
    rgb = cv2.cvtColor(np.clip(lab, 0, 255).astype(np.uint8), cv2.COLOR_LAB2RGB)
    out = arr_rgba.copy()
    out[..., :3] = rgb
    Image.fromarray(out, "RGBA").save(path_png)
    webp = path_png.replace(".png", ".webp")
    Image.fromarray(out, "RGBA").save(
        webp, "WEBP", lossless=True, quality=100, method=6, exact=True
    )
    return out


def robust_stats(x):
    med = float(np.median(x))
    std = float(1.4826 * np.median(np.abs(x - med)))
    return med, max(std, 1.0)


def match_band(lab, soft, hard_src, hard_ref, clip_std=(0.8, 1.25)):
    """把 hard_src 内像素的 Lab 分布仿射匹配到 hard_ref；soft 为边缘权重场。"""
    delta = np.zeros_like(lab)
    for ch in range(3):
        src_v = lab[..., ch][hard_src]
        ref_v = lab[..., ch][hard_ref]
        if src_v.size < 30 or ref_v.size < 30:
            continue
        s_med, s_std = robust_stats(src_v)
        r_med, r_std = robust_stats(ref_v)
        scale = float(np.clip(r_std / s_std, clip_std[0], clip_std[1]))
        corr = r_med + (lab[..., ch] - s_med) * scale - lab[..., ch]
        delta[..., ch] = np.where(hard_src, corr, 0.0)
    # 校正量只在 src 内非零；soft 负责边缘羽化
    w = soft[..., None]
    lab2 = lab + delta * w
    return lab2


def build_variant(name, variant):
    c = CFG[name]
    src_png = os.path.join(V30, f"{name}_disc_clean.png")
    arr, lab0 = load_lab(src_png)
    h, w = lab0.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w]
    r = np.hypot(xx - c["cx"], yy - c["cy"])
    theta = (np.degrees(np.arctan2(yy - c["cy"], xx - c["cx"])) + 360.0) % 360.0
    op = arr[..., 3] > 200
    seam, Rg = c["seam"], c["Rg"]

    lab = lab0.copy()

    # ---- 材质 mask ----
    gold_r = (r >= Rg - 6.5) & (r <= Rg + 1.0)
    red_r = (r >= 0.62 * Rg) & (r <= 0.80 * Rg)

    # 参考：同一环带、上半圆真实像素（y < seam-6）
    gold_ref = gold_r & (yy < seam - 6) & op
    red_ref = red_r & (yy < seam - 6) & op

    # 目标：底部重建月牙（金环含两端接缝；红环只取底部中央避开金三角）
    gold_src = gold_r & (theta >= 18) & (theta <= 162) & (yy >= seam - 2) & op
    red_src = red_r & (theta >= 50) & (theta <= 130) & (yy >= seam) & op

    # 边缘羽化权重（硬 mask 高斯扩散），避免产生新的硬边
    gold_soft = cv2.GaussianBlur(gold_src.astype(np.float32), (0, 0), 1.4)
    red_soft = cv2.GaussianBlur(red_src.astype(np.float32), (0, 0), 1.4)
    gold_soft = np.clip(gold_soft, 0, 1)
    red_soft = np.clip(red_soft, 0, 1)

    before = {
        "gold_src": int(gold_src.sum()), "gold_ref": int(gold_ref.sum()),
        "red_src": int(red_src.sum()), "red_ref": int(red_ref.sum()),
    }

    # A：环带统计统一（L/A/B 都匹配；禁用态参考本身中性）
    lab = match_band(lab, gold_soft, gold_src, gold_ref, (0.82, 1.22))
    lab = match_band(lab, red_soft, red_src, red_ref, (0.85, 1.18))

    if c["disabled"]:
        # 强制全圆盘中性灰（A=128,B=125 为 OpenCV Lab 中心点），杜绝任何暖边/色偏
        lab[..., 1] = np.where(op, 128.0, lab[..., 1])
        lab[..., 2] = np.where(op, 125.0, lab[..., 2])

    if variant == "B":
        # 在 A 统一的基础上做轻量整体精神度调整（只动圆盘，不影响之后合成的文字）
        m = op
        L = lab[..., 0]
        if c["disabled"]:
            # 灰阶对比增强：暗部更深、银环更亮
            lab[..., 0] = np.where(m, 128.0 + (L - 128.0) * 1.14 + 1.0, L)
            lab[..., 1] = np.where(m, 128.0, lab[..., 1])
            lab[..., 2] = np.where(m, 125.0, lab[..., 2])
        else:
            # 彩色：轻微对比 + 提亮，金/红饱和度小幅提升
            lab[..., 0] = np.where(m, 128.0 + (L - 128.0) * 1.06 + 2.0, L)
            lab[..., 1] = np.where(m, 128.0 + (lab[..., 1] - 128.0) * 1.07, lab[..., 1])
            lab[..., 2] = np.where(m, 128.0 + (lab[..., 2] - 128.0) * 1.05, lab[..., 2])

    tag = "A_unify" if variant == "A" else "B_vivid"
    disc_png = os.path.join(OUT, f"{name}_v34{variant}_disc.png")
    disc_arr = save_disc(arr, lab, disc_png)

    # ---- 合成文字层（沿用 v30）----
    text_name = f"{name}_text_silver.png" if c["disabled"] else f"{name}_text_blue.png"
    text_path = os.path.join(V30, text_name)
    full = disc_arr.copy()
    if os.path.exists(text_path):
        t = Image.open(text_path).convert("RGBA")
        if t.size != (w, h):
            t = t.resize((w, h), Image.LANCZOS)
        base = Image.fromarray(full, "RGBA")
        base.alpha_composite(t)
        full = np.array(base)
    full_png = os.path.join(OUT, f"{name}_v34{variant}_{'silver' if c['disabled'] else 'blue'}.png")
    Image.fromarray(full, "RGBA").save(full_png)
    Image.fromarray(full, "RGBA").save(
        full_png.replace(".png", ".webp"),
        "WEBP", lossless=True, quality=100, method=6, exact=True,
    )
    print(f"[v34-{variant}] {c['label']} {name} {w}x{h} masks={before} -> {os.path.basename(full_png)}")
    return full


def main():
    for name in ORDER:
        build_variant(name, "A")
        build_variant(name, "B")
    print("V34_BUILD_DONE")


if __name__ == "__main__":
    main()
