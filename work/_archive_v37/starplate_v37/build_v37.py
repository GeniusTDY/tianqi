#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
天启星盘 v37 —— 只修用户红圈标出的两个位置（底部左右 seam 下方外侧环带）。

v37e 原型定型（吸取前几轮教训）：
  * 不做整椭圆/大角度圆环镜像（会把下方三角纹复制成重影）；
  * 不做全局径向剖面填充（会串环带、平红块、抹三角）；
  * 不新增颗粒/纹理/强锐化（v31/v32 已证明越改越脏）；
  * 改动严格锁在两个手绘椭圆软蒙版内（对齐用户两个红圈），
    蒙版外 RGB/A 与 v35-F 逐字节一致（脚本内断言）；
  * alpha 通道完全不动；文字层复用 v30 栅格，不重绘。

圈内三段处理：
  Pass A  seam“嘴唇”亮/暗横带：沿同一圆环做小角度短弧取色。
          seam 弦上 q≈0 镜像会取到自身，故强制至少 q0 度向上取环，
          压掉 seam 亮混色行；强结构（三角/刻线/黑边，Sobel 高梯度）降权保护。
  Pass B  seam 下方斑驳块（酒红碎斑/橄榄灰块/灰度 X 乱）：
          Lab 保边双边滤波，按角度/半径/纵向软窗与梯度保护混合，不跨强边。
  禁用态  仅在被触碰像素重新锁 Lab A=128 / B=125 中性灰，其余像素不动。

两档：P 均衡（v37e 当前参数，推荐）/ Q 强力（去斑力度更大，供主观圈选）。
输入：/workspace/work/starplate_v35/{name}_v35F_disc.png
文字：/workspace/work/starplate_v30/{name}_text_{blue,silver}.png
输出：本目录 PNG + 无损 WebP；诊断/成品板输出到 /workspace 根（starplate_v37_*）。
不接触游戏目录与 data.json。
"""
import os
import numpy as np
import cv2
from PIL import Image, ImageDraw, ImageFont

V35 = "/workspace/work/starplate_v35"
V30 = "/workspace/work/starplate_v30"
OUT = "/workspace/work/starplate_v37"
ROOT = "/workspace"
os.makedirs(OUT, exist_ok=True)

FONT = "/usr/share/fonts/opentype/noto-cjk-otf/NotoSansCJKsc-Bold.otf"
def get_font(s):
    return ImageFont.truetype(FONT, s)

# name, tag, 文字后缀, W, H, seam, cx, cy, Rg, disabled, 对比裁窗 L/R
ORDER = [
    ("1666869563", "hover",    "blue",   147, 139, 84, 69.50, 67.68, 48.19, False,
     (8, 78, 76, 112),  (94, 80, 128, 112)),
    ("3168340070", "normal",   "blue",   135, 125, 74, 63.56, 60.71, 43.45, False,
     (4, 68, 68, 102),  (84, 70, 116, 102)),
    ("2672359188", "disabled", "silver", 135, 125, 74, 63.56, 60.71, 43.45, True,
     (4, 68, 68, 102),  (84, 70, 116, 102)),
]

# 两个用户圈注椭圆（圆心偏移/半径均以 Rg 归一化），三态按几何缩放
ELL_L = dict(ox=-0.612, oy=0.55, rx=0.75, ry=0.30)
ELL_R = dict(ox= 0.965, oy=0.56, rx=0.42, ry=0.28)

TIERS = {
    "P": dict(  # 均衡：v37e 定型参数
        a_mix=0.88, a_q0=3.6, a_edge_lo=45.0, a_edge_hi=80.0, a_edge_keep=0.70,
        b_d=7, b_sc=26.0, b_ss=3.0, b_mix=0.60,
        b_edge_lo=20.0, b_edge_hi=46.0, b_edge_keep=0.80,
        yA=( -2.0, 1.0, 5.0, 11.0), yB=(2.0, 5.0, 17.0, 23.0),
    ),
    "Q": dict(  # 强力：更明显压 seam 行与斑驳
        a_mix=0.95, a_q0=4.5, a_edge_lo=45.0, a_edge_hi=80.0, a_edge_keep=0.70,
        b_d=9, b_sc=38.0, b_ss=3.5, b_mix=0.85,
        b_edge_lo=18.0, b_edge_hi=42.0, b_edge_keep=0.72,
        yA=( -2.0, 1.0, 5.0, 11.0), yB=(2.0, 5.0, 17.0, 23.0),
    ),
}


def sstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def emask(xx, yy, cx, cy, Rg, e, feather=0.07):
    """椭圆软蒙版：椭圆内 1，外扩 feather（归一化）平滑到 0。"""
    ex = (xx - (cx + e["ox"] * Rg)) / (e["rx"] * Rg)
    ey = (yy - (cy + e["oy"] * Rg)) / (e["ry"] * Rg)
    d = np.sqrt(ex * ex + ey * ey)
    return 1.0 - sstep(1.0, 1.0 + feather, d)


def refine(rgba, cfg, p):
    name, tag, suffix, W, H, seam, cx, cy, Rg, disabled, boxL, boxR = cfg
    arr = rgba.copy()
    lab = cv2.cvtColor(arr[..., :3], cv2.COLOR_RGB2LAB).astype(np.float32)
    alpha = arr[..., 3]

    yy, xx = np.mgrid[0:H, 0:W]
    dx = xx.astype(np.float32) - cx
    dy = yy.astype(np.float32) - cy
    r = np.hypot(dx, dy).astype(np.float32)
    th = (np.degrees(np.arctan2(dy, dx)) + 360.0) % 360.0

    dy0 = seam - cy
    a_s = np.degrees(np.arcsin(np.clip(dy0 / np.maximum(r, 1e-3), -1, 1))).astype(np.float32)
    qR = th - a_s
    qL = (180.0 - a_s) - th

    gx = cv2.Sobel(lab[..., 0], cv2.CV_32F, 1, 0, 3)
    gy = cv2.Sobel(lab[..., 0], cv2.CV_32F, 0, 1, 3)
    grad = cv2.magnitude(gx, gy)

    mL = emask(xx, yy, cx, cy, Rg, ELL_L)
    mR = emask(xx, yy, cx, cy, Rg, ELL_R)
    allowed = np.maximum(mL, mR)

    # ---------- Pass A：小角度短弧取色，桥 seam 唇带 ----------
    ya0, ya1, ya2, ya3 = p["yA"]
    yA = (sstep(seam + ya0, seam + ya1, yy.astype(np.float32))
          * (1.0 - sstep(seam + ya2, seam + ya3, yy.astype(np.float32))))
    rA = (r > 12) & (r < Rg + 4) & (alpha > 250)
    edgeA = 1.0 - p["a_edge_keep"] * sstep(p["a_edge_lo"], p["a_edge_hi"], grad)

    wA = np.zeros((H, W), np.float32)
    sampA = lab.copy()
    for side, qv, em in (("R", qR, mR), ("L", qL, mL)):
        qw = sstep(-2.0, 1.0, qv) * (1.0 - sstep(11.0, 16.0, qv))
        w = np.clip(yA * qw * rA * edgeA * em, 0, 1) * p["a_mix"]
        # seam 弦 q≈0 时常规镜像为自取样；强制 q0 度向上取环
        qeff = np.maximum(qv, p["a_q0"])
        if side == "R":
            thd = a_s - qeff
        else:
            thd = (180.0 - a_s) + qeff
        tr = np.radians(thd)
        mx = (cx + r * np.cos(tr)).astype(np.float32)
        my = (cy + r * np.sin(tr)).astype(np.float32)
        sp = cv2.remap(lab, mx, my, cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT)
        sa = cv2.remap(alpha.astype(np.float32), mx, my, cv2.INTER_NEAREST,
                       borderMode=cv2.BORDER_CONSTANT)
        ok = (sa > 250) & (my < seam - 0.3)
        w *= ok
        sampA = np.where((w > 0.01)[..., None], sp, sampA)
        wA = np.maximum(wA, w)
    lab = lab * (1.0 - wA[..., None]) + sampA * wA[..., None]

    # ---------- Pass B：圈内斑驳保边柔化 ----------
    sm = cv2.bilateralFilter(lab.astype(np.float32), d=p["b_d"],
                             sigmaColor=p["b_sc"], sigmaSpace=p["b_ss"])
    yb0, yb1, yb2, yb3 = p["yB"]
    yB = (sstep(seam + yb0, seam + yb1, yy.astype(np.float32))
          * (1.0 - sstep(seam + yb2, seam + yb3, yy.astype(np.float32))))

    def qwin(q):
        return sstep(2.0, 5.0, q) * (1.0 - sstep(24.0, 31.0, q))

    rB = sstep(0.58 * Rg, 0.68 * Rg, r) * (1.0 - sstep(1.05 * Rg, 1.14 * Rg, r))
    edgeB = 1.0 - p["b_edge_keep"] * sstep(p["b_edge_lo"], p["b_edge_hi"], grad)
    baseB = np.clip(yB * rB * edgeB * (alpha > 250), 0, 1) * p["b_mix"]
    wB = np.maximum(baseB * qwin(qL) * mL, baseB * qwin(qR) * mR)
    lab = lab * (1.0 - wB[..., None]) + sm * wB[..., None]

    if disabled:
        lab[..., 1] = 128.0
        lab[..., 2] = 125.0

    rgb = cv2.cvtColor(np.clip(lab, 0, 255).astype(np.uint8), cv2.COLOR_LAB2RGB)
    touched = (wA + wB) > 1e-6
    out = arr.copy()
    out[..., :3] = np.where(touched[..., None], rgb, arr[..., :3])

    # 硬断言：任何被改像素必须在两个椭圆蒙版内；alpha 必须完全不变
    changed_rgb = np.any(out[..., :3] != arr[..., :3], axis=-1)
    assert not np.any(changed_rgb & (allowed <= 0.0)), f"{tag}/{p} 改动越出椭圆蒙版"
    assert np.array_equal(out[..., 3], arr[..., 3]), f"{tag}/{p} alpha 被改动"
    return out, dict(wA=wA, wB=wB, touched=touched, changed=int(changed_rgb.sum()))


def save_bundle(arr, cfg, vkey):
    name, tag, suffix = cfg[0], cfg[1], cfg[2]
    disc_png = f"{OUT}/{name}_v37{vkey}_disc.png"
    disc_webp = f"{OUT}/{name}_v37{vkey}_disc.webp"
    Image.fromarray(arr, "RGBA").save(disc_png)
    Image.fromarray(arr, "RGBA").save(disc_webp, lossless=True, quality=100,
                                      method=6, exact=True)
    text = Image.open(f"{V30}/{name}_text_{suffix}.png").convert("RGBA")
    if text.size != (arr.shape[1], arr.shape[0]):
        text = text.resize((arr.shape[1], arr.shape[0]), Image.LANCZOS)
    comp = Image.alpha_composite(Image.fromarray(arr, "RGBA"), text)
    comp_arr = np.array(comp)
    cp = f"{OUT}/{name}_v37{vkey}_{suffix}.png"
    cw = f"{OUT}/{name}_v37{vkey}_{suffix}.webp"
    comp.save(cp)
    comp.save(cw, lossless=True, quality=100, method=6, exact=True)

    rb = np.array(Image.open(disc_png).convert("RGBA"))
    assert np.array_equal(rb, arr), f"PNG readback mismatch {disc_png}"
    wb = np.array(Image.open(disc_webp).convert("RGBA"))
    assert np.abs(wb.astype(int) - arr.astype(int)).max() <= 2, f"WebP readback {disc_webp}"
    cb = np.array(Image.open(cp).convert("RGBA"))
    assert np.array_equal(cb, comp_arr), f"composite readback {cp}"
    for f in (disc_png, disc_webp, cp, cw):
        Image.open(f).verify()
    return cp


def checker_bg(w, h, tile=5):
    bg = Image.new("RGB", (w, h), (235, 238, 244))
    d = ImageDraw.Draw(bg)
    for y in range(0, h, tile):
        for x in range(0, w, tile):
            if ((x // tile) + (y // tile)) % 2 == 0:
                d.rectangle([x, y, x + tile - 1, y + tile - 1], fill=(224, 228, 236))
    return bg


def make_side_board(cfg, base, p_arr, q_arr):
    """单圈位三行竖排：v35F / v37P / v37Q，16x NEAREST，品红线标 seam。"""
    name, tag, suffix, W, H, seam, cx, cy, Rg, disabled, boxL, boxR = cfg
    Z, head, pad = 16, 30, 10
    for side, box in (("L", boxL), ("R", boxR)):
        x0, y0, x1, y1 = box
        w, h = x1 - x0, y1 - y0
        tw, th = w * Z, h * Z
        B = Image.new("RGB", (tw + pad * 2, (th + head) * 3 + pad * 4), (18, 22, 32))
        d = ImageDraw.Draw(B)
        for i, (lab, im) in enumerate((("v35F", base), ("v37-P 均衡", p_arr), ("v37-Q 强力", q_arr))):
            y = pad + i * (th + head + pad)
            crop = Image.fromarray(im[y0:y1, x0:x1], "RGBA")
            bg = Image.new("RGB", (w, h), (238, 241, 246))
            bg.paste(crop, (0, 0), crop)
            tile = bg.resize((tw, th), Image.NEAREST)
            ImageDraw.Draw(tile).line([(0, (seam - y0) * Z), (tw, (seam - y0) * Z)],
                                      fill=(255, 0, 220), width=2)
            B.paste(tile, (pad, y + head))
            d.text((pad + 2, y + 4), f"{tag} {side}  {lab}  16x",
                   font=get_font(19), fill=(255, 214, 126))
        out = f"{ROOT}/starplate_v37_cmp_{tag}_{side}.png"
        B.save(out)
        print("  board", out, B.size)


def make_overview(cfg, base_full_p, p_full_p, q_full_p):
    """整盘 5x 棋盘成品横排：v35F / P / Q。"""
    name, tag, suffix, W, H = cfg[0], cfg[1], cfg[2], cfg[3], cfg[4]
    Z = 5
    pad, head = 16, 40
    panels = []
    for cp in (base_full_p, p_full_p, q_full_p):
        comp = Image.open(cp).convert("RGBA")
        bg = checker_bg(comp.width, comp.height, 5)
        bg.paste(comp, (0, 0), comp)
        panels.append(bg.resize((comp.width * Z, comp.height * Z), Image.LANCZOS))
    pw, ph = panels[0].size
    B = Image.new("RGB", (pw * 3 + pad * 4, ph + head + pad * 2), (236, 239, 244))
    d = ImageDraw.Draw(B)
    for i, (lab, pim) in enumerate(zip(("v35-F 选定基线", "v37-P 均衡", "v37-Q 强力"), panels)):
        x = pad + i * (pw + pad)
        d.text((x + 2, 10), f"{tag} · {lab} · 5x", font=get_font(23), fill=(24, 28, 38))
        B.paste(pim, (x, head))
        d.rectangle([x, head, x + pw - 1, head + ph - 1], outline=(196, 202, 212))
    out = f"{ROOT}/starplate_v37_overview_{tag}.png"
    B.save(out)
    print("  overview", out, B.size)


def main():
    for cfg in ORDER:
        name, tag, suffix = cfg[0], cfg[1], cfg[2]
        base = np.array(Image.open(f"{V35}/{name}_v35F_disc.png").convert("RGBA"))
        outs, comps = {}, {}
        for vkey in ("P", "Q"):
            arr, info = refine(base, cfg, TIERS[vkey])
            cp = save_bundle(arr, cfg, vkey)
            outs[vkey] = arr
            comps[vkey] = cp
            # 5x 单档成品
            comp = Image.open(cp).convert("RGBA")
            bg = checker_bg(comp.width, comp.height, 5)
            bg.paste(comp, (0, 0), comp)
            fp = f"{ROOT}/starplate_v37{vkey}_final_{tag}.png"
            bg.resize((comp.width * 5, comp.height * 5), Image.LANCZOS).save(fp)
            print(f"[v37-{vkey}] {tag:8s} {name} touch={info['changed']:4d}px -> {os.path.basename(cp)}")
        # v35F 基线合成（用于总览板）
        base_comp = Image.alpha_composite(
            Image.fromarray(base, "RGBA"),
            Image.open(f"{V30}/{name}_text_{suffix}.png").convert("RGBA")
            .resize((base.shape[1], base.shape[0]), Image.LANCZOS))
        base_cp = f"/tmp/v37_basecomp_{tag}.png"
        base_comp.save(base_cp)
        make_side_board(cfg, base, outs["P"], outs["Q"])
        make_overview(cfg, base_cp, comps["P"], comps["Q"])
    print("V37_BUILD_DONE")


if __name__ == "__main__":
    main()
