#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v40 第一步（只画诊断图，不改游戏素材/data.json）：
沿 outline_geometry.json 的 6 条真实椭圆，把星盘“完整条纹”画出来：
  1) structure_{tag}.png  完整条纹结构图：五条闭合环带平涂 + 边界/径向分层线 + 15°相位线 + 金三角贴片
  2) preview_{tag}.png    底部两窗内的条纹补全预览（椭圆归一化径向剖面 + 角向光照 + 红环刷纹延拓）
  3) windows_{tag}.png     底部 L/R 窗 16x：v35F 原图 | 条纹补全 | 结构网格
  4) stripes_all.png       三态总览
"""
import json, os
import numpy as np
import cv2
from PIL import Image, ImageDraw, ImageFont

ROOT = "/workspace"
GEO_PATH = "/workspace/work/starplate_v39/outline_geometry.json"
V35 = "/workspace/work/starplate_v35"
FONT = "/usr/share/fonts/opentype/noto-cjk-otf/NotoSansCJKsc-Bold.otf"
GEO = json.load(open(GEO_PATH))

# 底部两个问题窗（原生画布坐标，宁可稍大；仅用于排除取样列 & 限定预览粘贴）
STATES = [
    dict(tag="hover", key="hover", src=f"{V35}/1666869563_v35F_disc.png",
         boxes=[(20, 78, 72, 110), (94, 84, 127, 111)]),
    dict(tag="normal", key="normal", src=f"{V35}/3168340070_v35F_disc.png",
         boxes=[(17, 68, 61, 96), (85, 72, 115, 99)]),
    dict(tag="disabled", key="disabled", src=f"{V35}/2672359188_v35F_disc.png",
         boxes=[(17, 68, 61, 96), (85, 72, 115, 99)]),
]

# 外→内五条环带（sil→rim_in 为黑沿/外唇）
BANDS = [
    ("B0", "黑沿/外唇", "sil", "rim_in",  (28, 26, 30)),
    ("B1", "外金环",     "rim_in", "red_out", (214, 176, 96)),
    ("B2", "红环",       "red_out", "red_in", (168, 52, 44)),
    ("B3", "内金环",     "red_in", "blue_out", (206, 164, 84)),
    ("B4", "蓝环",       "blue_out", "blue_in", (104, 122, 158)),
]
MW, MH = 720, 80  # 展开条分辨率：0.5°/列，径向 80 行
BG = (232, 235, 240)


def flatten(arr, bg=BG):
    """RGBA → RGB 合成到浅灰底（透明区不再是黑色）。"""
    a = arr[..., 3:4].astype(np.float32) / 255.0
    return (arr[..., :3].astype(np.float32) * a + np.array(bg, np.float32) * (1 - a)).astype(np.uint8)


# ---------------- 椭圆几何 ----------------
def ell_xy(e, phi):
    """椭圆参数角 phi（度/数组，图像坐标 y 向下）→ x,y。"""
    t = np.radians(e["ang"]); a = e["d1"] / 2.0; b = e["d2"] / 2.0
    ph = np.radians(np.asarray(phi, np.float64))
    u = a * np.cos(ph); v = b * np.sin(ph)
    cs, sn = np.cos(t), np.sin(t)
    return e["cx"] + u * cs - v * sn, e["cy"] + u * sn + v * cs


def ell_mask(shape, e_out, e_in):
    """环带掩码：外椭圆填充减内椭圆填充（cv2 角度约定与拟合一致）。"""
    h, w = shape
    m_out = np.zeros((h, w), np.uint8)
    m_in = np.zeros((h, w), np.uint8)
    for m, e in ((m_out, e_out), (m_in, e_in)):
        cv2.ellipse(m, (int(round(e["cx"])), int(round(e["cy"]))),
                    (int(round(e["d1"] / 2)), int(round(e["d2"] / 2))),
                    float(e["ang"]), 0, 360, 255, -1)
    return cv2.subtract(m_out, m_in)


def pixel_phi_t(xs, ys, eo, ei):
    """像素 → 环带参数 (phi度, t[0外,1内])，用中点椭圆定 phi、线段投影定 t。"""
    em = dict(cx=(eo["cx"] + ei["cx"]) / 2, cy=(eo["cy"] + ei["cy"]) / 2,
              d1=(eo["d1"] + ei["d1"]) / 2, d2=(eo["d2"] + ei["d2"]) / 2,
              ang=(eo["ang"] + ei["ang"]) / 2)
    t = np.radians(em["ang"]); cs, sn = np.cos(t), np.sin(t)
    dx = xs - em["cx"]; dy = ys - em["cy"]
    u = dx * cs + dy * sn; v = -dx * sn + dy * cs
    phi = np.degrees(np.arctan2(v / (em["d2"] / 2), u / (em["d1"] / 2))) % 360.0
    pox, poy = ell_xy(eo, phi)
    pix, piy = ell_xy(ei, phi)
    vx, vy = pix - pox, piy - poy
    den = vx * vx + vy * vy + 1e-9
    tt = np.clip(((xs - pox) * vx + (ys - poy) * vy) / den, 0.0, 1.0)
    return phi, tt


def cyclic_fill_smooth(vals, valid, sigma_cols=8.0):
    """对缺失列做周期插值，再做周期高斯平滑。vals: (W,) float，invalid 任意。"""
    W = len(vals)
    idx = np.arange(W)
    v = np.array(vals, np.float64)
    if valid.sum() >= 2:
        # 周期延拓（-W / 0 / +W 三份干净列）后线性插值跨缺口
        vv = v[valid]
        xp = np.where(valid)[0]
        ext_xv = np.concatenate([xp - W, xp, xp + W])
        ext_y = np.concatenate([vv, vv, vv])
        order = np.argsort(ext_xv)
        ext_xv = ext_xv[order]; ext_y = ext_y[order]
        v = np.interp(idx, ext_xv, ext_y)
    # 周期高斯
    k = int(sigma_cols * 4) | 1
    g = np.exp(-0.5 * (np.arange(k) - k // 2) ** 2 / max(sigma_cols, 1e-6) ** 2)
    g /= g.sum()
    v = np.convolve(np.concatenate([v[-k // 2:], v, v[:k // 2 + 1]]), g, mode="same")
    return v[k // 2:k // 2 + W]


def sample_strip(arr, eo, ei):
    phis = np.linspace(0, 360, MW, endpoint=False)
    ts = np.linspace(0, 1, MH)
    PHI, TT = np.meshgrid(phis, ts)
    xs = np.empty_like(PHI); ys = np.empty_like(PHI)
    for i, t in enumerate(ts):
        e = dict(cx=eo["cx"] + (ei["cx"] - eo["cx"]) * t,
                 cy=eo["cy"] + (ei["cy"] - eo["cy"]) * t,
                 d1=eo["d1"] + (ei["d1"] - eo["d1"]) * t,
                 d2=eo["d2"] + (ei["d2"] - eo["d2"]) * t,
                 ang=eo["ang"] + (ei["ang"] - eo["ang"]) * t)
        xs[i], ys[i] = ell_xy(e, phis)
    h, w = arr.shape[:2]
    mapx = xs.astype(np.float32); mapy = ys.astype(np.float32)
    strip = cv2.remap(arr, mapx, mapy, cv2.INTER_LINEAR,
                      borderMode=cv2.BORDER_CONSTANT, borderValue=(0, 0, 0, 0))
    return strip  # MH,MW,4


def build_band_model(arr, eo, ei, box_mask, is_red=False):
    """返回 (model float32 MHxMWx3, profL, sub_edges[(t,strength)], valid_cols)。"""
    strip = sample_strip(arr, eo, ei)
    rgb = strip[..., :3].astype(np.float64)
    al = strip[..., 3] / 255.0
    L = 0.299 * rgb[..., 0] + 0.587 * rgb[..., 1] + 0.114 * rgb[..., 2]
    # 列有效：该列多数行不透明，且中点不在问题窗
    col_alpha = (al > 0.85).mean(0)
    midx, midy = ell_xy(dict(cx=(eo["cx"] + ei["cx"]) / 2, cy=(eo["cy"] + ei["cy"]) / 2,
                             d1=(eo["d1"] + ei["d1"]) / 2, d2=(eo["d2"] + ei["d2"]) / 2,
                             ang=(eo["ang"] + ei["ang"]) / 2),
                        np.linspace(0, 360, MW, endpoint=False))
    in_box = cv2.remap(box_mask.astype(np.uint8) * 255,
                       midx.astype(np.float32).reshape(1, -1),
                       midy.astype(np.float32).reshape(1, -1),
                       cv2.INTER_NEAREST, borderValue=0).reshape(-1) > 0
    valid = (col_alpha > 0.8) & (~in_box)
    # 径向剖面（跨干净列取中位数，天然抑制三角/指针等离群）
    prof = np.zeros((MH, 3))
    profL = np.zeros(MH)
    for r in range(MH):
        cols = rgb[r][valid] if valid.sum() else rgb[r]
        prof[r] = np.median(cols, axis=0)
        profL[r] = np.median(L[r][valid] if valid.sum() else L[r])
    prof = cv2.GaussianBlur(prof.astype(np.float32).reshape(MH, 1, 3), (1, 5), 0).reshape(MH, 3)
    profL = cv2.GaussianBlur(profL.astype(np.float32).reshape(MH, 1), (1, 5), 0).reshape(MH)
    # 角向光照增益（标量，周期插值跨过问题窗）
    gain = np.ones(MW)
    for c in range(MW):
        if valid[c]:
            ratio = (L[6:-6, c] / np.maximum(profL[6:-6], 1.0))
            gain[c] = np.median(ratio)
    gain = cyclic_fill_smooth(gain, valid, sigma_cols=10.0)
    gain = np.clip(gain, 0.72, 1.28)
    # 红环径向刷纹：角向残差延拓
    flute = np.zeros(MW)
    if is_red:
        res = (L - profL[:, None]) / np.maximum(gain[None, :], 1e-3)
        for c in range(MW):
            if valid[c]:
                flute[c] = np.median(res[18:58, c])
        flute = cyclic_fill_smooth(flute, valid, sigma_cols=2.2)
        flute = np.clip(flute, -9.0, 9.0)
    # 合成条带
    model = prof[:, None, :] * gain[None, :, None]
    if is_red:
        wrow = np.sin(np.pi * np.linspace(0, 1, MH)) ** 0.6
        model += flute[None, :, None] * wrow[:, None, None]
    model = np.clip(model, 0, 255)
    # 径向分层线（剖面亮度梯度极值 = 倒角沟槽/唇边）
    grad = np.abs(np.gradient(profL))
    sub = []
    cand = [(float(r / (MH - 1)), float(grad[r])) for r in range(10, MH - 10)
            if grad[r] > grad[r - 1] and grad[r] >= grad[r + 1] and grad[r] > 1.6]
    cand.sort(key=lambda z: -z[1])
    for t, s in cand[:3]:
        if all(abs(t - t2) > 0.12 for t2, _ in sub):
            sub.append((t, s))
    sub.sort()
    return model.astype(np.float32), profL, sub, valid


def render_band_pixels(shape, eo, ei, model):
    """把条带模型按像素反演映射回画布，返回 BGR float 图与掩码。"""
    h, w = shape
    ys, xs = np.mgrid[0:h, 0:w]
    phi, tt = pixel_phi_t(xs.astype(np.float64), ys.astype(np.float64), eo, ei)
    mapx = (phi / 360.0 * MW).astype(np.float32)
    mapy = (tt * (MH - 1)).astype(np.float32)
    out = np.empty((h, w, 3), np.float32)
    for c in range(3):
        out[..., c] = cv2.remap(model[..., c], mapx, mapy, cv2.INTER_LINEAR,
                                borderMode=cv2.BORDER_REFLECT)
    mask = ell_mask((h, w), eo, ei)
    return out, mask


def marker_mask(arr, fits):
    """红环内的金三角/金短线（用于预览时保留原像素 & 结构图贴片）。"""
    h, w = arr.shape[:2]
    redm = ell_mask((h, w), fits["red_out"], fits["red_in"])
    redm = cv2.erode(redm, np.ones((3, 3), np.uint8), iterations=1)
    R, G, B = arr[..., 0].astype(int), arr[..., 1].astype(int), arr[..., 2].astype(int)
    gold = ((G / np.maximum(R, 1)) > 0.60) & ((R - B) > 38) & (R > 120) & (arr[..., 3] > 200)
    seed = (gold.astype(np.uint8) * 255) & redm
    n, lab, stats, cent = cv2.connectedComponentsWithStats(seed, 8)
    core = np.zeros((h, w), np.uint8)
    found = []
    for i in range(1, n):
        area = stats[i, cv2.CC_STAT_AREA]
        if 8 <= area <= 320:
            core = cv2.bitwise_or(core, (lab == i).astype(np.uint8) * 255)
            found.append((int(area), tuple(np.round(cent[i], 1))))
    keep = cv2.dilate(core, np.ones((5, 5), np.uint8), iterations=1)
    keep = cv2.bitwise_and(keep, redm)
    return keep, core, found


# ---------------- 绘图 ----------------
COL_BOUND = {
    "sil": (0, 229, 255), "rim_in": (124, 255, 79), "red_out": (255, 59, 48),
    "red_in": (255, 138, 0), "blue_out": (155, 92, 255), "blue_in": (30, 107, 255),
}
NAME_BOUND = {"sil": "盘外轮廓", "rim_in": "黑沿内缘", "red_out": "红环外缘",
              "red_in": "红环内缘", "blue_out": "蓝环外缘", "blue_in": "蓝环内缘"}


def draw_ellipse_line(dr, e, S, fill, width):
    xs, ys = ell_xy(e, np.linspace(0, 360, 900, endpoint=False))
    poly = list(zip((xs * S).tolist(), (ys * S).tolist()))
    dr.line(poly + [poly[0]], fill=fill, width=width, joint="curve")


def draw_boxes(dr, state, S, color=(255, 196, 0, 255)):
    for (x0, y0, x1, y1) in state["boxes"]:
        for x in range(x0 * S, x1 * S, 14):
            dr.line([(x, y0 * S), (min(x + 8, x1 * S), y0 * S)], fill=color, width=3)
            dr.line([(x, y1 * S), (min(x + 8, x1 * S), y1 * S)], fill=color, width=3)
        for y in range(y0 * S, y1 * S, 14):
            dr.line([(x0 * S, y), (x0 * S, min(y + 8, y1 * S))], fill=color, width=3)
            dr.line([(x1 * S, y), (x1 * S, min(y + 8, y1 * S))], fill=color, width=3)


def draw_stripe_grid(dr, fits, subs, S, ray_alpha=64, sub_alpha=150):
    """完整条纹网格：15° 相位线 + 1/3·2/3 径向分层 + 检测到的倒角线 + 六条主边界。"""
    for bid, nm, ko, ki, tint in BANDS[1:]:
        eo, ei = fits[ko], fits[ki]
        for phi in range(0, 360, 15):
            x0, y0 = ell_xy(eo, phi); x1, y1 = ell_xy(ei, phi)
            major = (phi % 45 == 0)
            dr.line([(x0 * S, y0 * S), (x1 * S, y1 * S)],
                    fill=(50, 38, 22, ray_alpha + 18 if major else ray_alpha),
                    width=max(1, S // 5))
        for tt in (1 / 3, 2 / 3):
            e = dict(cx=eo["cx"] + (ei["cx"] - eo["cx"]) * tt,
                     cy=eo["cy"] + (ei["cy"] - eo["cy"]) * tt,
                     d1=eo["d1"] + (ei["d1"] - eo["d1"]) * tt,
                     d2=eo["d2"] + (ei["d2"] - eo["d2"]) * tt,
                     ang=eo["ang"] + (ei["ang"] - eo["ang"]) * tt)
            draw_ellipse_line(dr, e, S, (255, 255, 255, 110), max(1, S // 7))
        for t, strength in subs.get(bid, []):
            e = dict(cx=eo["cx"] + (ei["cx"] - eo["cx"]) * t,
                     cy=eo["cy"] + (ei["cy"] - eo["cy"]) * t,
                     d1=eo["d1"] + (ei["d1"] - eo["d1"]) * t,
                     d2=eo["d2"] + (ei["d2"] - eo["d2"]) * t,
                     ang=eo["ang"] + (ei["ang"] - eo["ang"]) * t)
            draw_ellipse_line(dr, e, S, (110, 76, 28, sub_alpha), max(1, S // 6))
    for k in ("sil", "rim_in", "red_out", "red_in", "blue_out", "blue_in"):
        draw_ellipse_line(dr, fits[k], S, COL_BOUND[k] + (235,), max(2, S // 3))


def draw_band_chips(dr, fits, S, tags=("B1", "B2", "B3", "B4")):
    """在每条环带的最高点放 B 编号小牌。"""
    f = ImageFont.truetype(FONT, max(15, int(S * 2.6)))
    for bid, nm, ko, ki, tint in BANDS[1:]:
        if bid not in tags:
            continue
        em = dict(cx=(fits[ko]["cx"] + fits[ki]["cx"]) / 2,
                  cy=(fits[ko]["cy"] + fits[ki]["cy"]) / 2,
                  d1=(fits[ko]["d1"] + fits[ki]["d1"]) / 2,
                  d2=(fits[ko]["d2"] + fits[ki]["d2"]) / 2,
                  ang=(fits[ko]["ang"] + fits[ki]["ang"]) / 2)
        phis = np.linspace(0, 360, 1440, endpoint=False)
        xs, ys = ell_xy(em, phis)
        j = int(np.argmin(ys))
        cx, cy = xs[j] * S, ys[j] * S
        tb = dr.textbbox((0, 0), bid, font=f)
        tw, th = tb[2] - tb[0], tb[3] - tb[1]
        x0, y0 = cx - tw / 2 - 7, cy - th / 2 - 5
        dr.rounded_rectangle([x0, y0, x0 + tw + 14, y0 + th + 10], 7,
                             fill=(24, 28, 38, 215), outline=(255, 255, 255, 220), width=2)
        dr.text((x0 + 7 - tb[0], y0 + 4 - tb[1]), bid, font=f, fill=(255, 255, 255, 245))


def draw_legend_bar(base, state, title):
    lh = 178
    out = Image.new("RGB", (base.width, base.height + lh), (252, 250, 245))
    out.paste(base, (0, 0))
    dd = ImageDraw.Draw(out)
    f1 = ImageFont.truetype(FONT, 24); f2 = ImageFont.truetype(FONT, 20)
    y = base.height + 12
    dd.text((18, y), title, font=f1, fill=(24, 28, 38))
    keys = ("sil", "rim_in", "red_out", "red_in", "blue_out", "blue_in")
    col_w = base.width // 3
    for i, k in enumerate(keys):
        r, c = divmod(i, 3)
        x = 18 + c * col_w
        yy = y + 42 + r * 34
        dd.rectangle([x, yy + 4, x + 30, yy + 18], fill=COL_BOUND[k])
        dd.text((x + 38, yy), NAME_BOUND[k], font=f2, fill=(30, 34, 44))
    dd.text((18, y + 112), "环带：B0 黑沿/外唇 → B1 外金环 → B2 红环（四三角+金短线）→ B3 内金环 → B4 蓝环 → 中心星盘；黄虚线=底部问题窗",
            font=f2, fill=(90, 80, 60))
    return out


def render_grid(state, arr, fits, subs, S=8, legend=True):
    """主图：v35F 真盘 + 完整条纹网格（所有线条整圈闭合，含底部预测弧段）。"""
    h, w = arr.shape[:2]
    bg = Image.fromarray(flatten(arr), "RGB").resize((w * S, h * S), Image.NEAREST)
    dr = ImageDraw.Draw(bg, "RGBA")
    draw_stripe_grid(dr, fits, subs, S)
    draw_boxes(dr, state, S)
    draw_band_chips(dr, fits, S)
    if not legend:
        return bg
    return draw_legend_bar(
        bg, state,
        f"完整条纹网格图 · {state['tag']}（六条边界＋1/3·2/3 径向分层＋15°相位线，沿拟合椭圆整圈闭合）")


def render_structure(state, arr, fits, models, subs, marker_core, S=8, legend=True):
    h, w = arr.shape[:2]
    # 以真盘为底（保留挂环/黑沿/中心星盘），再把 B1–B4 平涂成结构色
    base = Image.fromarray(flatten(arr), "RGB").resize((w * S, h * S), Image.NEAREST).convert("RGBA")
    for bid, nm, ko, ki, tint in BANDS[1:]:
        mask = ell_mask((h, w), fits[ko], fits[ki])
        model = models[bid]
        col = np.median(model[30:50].reshape(-1, 3), axis=0).astype(int)
        col = tuple(int(c) for c in col)
        mimg = Image.fromarray(mask).resize((w * S, h * S), Image.NEAREST)
        layer = Image.new("RGBA", base.size, col + (255,))
        base.paste(layer, (0, 0), mimg)
    # 金三角/短线：贴核心原像素（NEAREST，保持像素味，无红晕）
    if marker_core is not None and (marker_core > 0).any():
        mrgba = np.zeros_like(arr)
        mrgba[marker_core > 0] = arr[marker_core > 0]
        mimg = Image.fromarray(mrgba, "RGBA").resize((w * S, h * S), Image.NEAREST)
        base.alpha_composite(mimg)
    dr = ImageDraw.Draw(base, "RGBA")
    draw_stripe_grid(dr, fits, subs, S)
    draw_boxes(dr, state, S)
    draw_band_chips(dr, fits, S)
    base = base.convert("RGB")
    if not legend:
        return base
    return draw_legend_bar(
        base, state,
        f"完整条纹结构图 · {state['tag']}（环带平涂＋整圈闭合网格；中心星盘/挂环保留原画像素）")


def render_preview(arr, fits, models, markers, state):
    """在 v35F 原图副本上，仅于问题窗内粘贴椭圆条纹补全（保留金三角）。"""
    h, w = arr.shape[:2]
    out = arr[..., :3].copy()
    paste = np.zeros((h, w), np.uint8)
    for bid in ("B1", "B2", "B3", "B4"):
        ko, ki = {"B1": ("rim_in", "red_out"), "B2": ("red_out", "red_in"),
                  "B3": ("red_in", "blue_out"), "B4": ("blue_out", "blue_in")}[bid]
        rendered, mask = render_band_pixels((h, w), fits[ko], fits[ki], models[bid])
        m = mask > 0
        out[m] = rendered[m]
        paste = cv2.bitwise_or(paste, mask)
    boxm = np.zeros((h, w), np.uint8)
    for (x0, y0, x1, y1) in state["boxes"]:
        cv2.rectangle(boxm, (x0, y0), (x1, y1), 255, -1)
    paste = cv2.bitwise_and(paste, boxm)
    # 保留金三角/短线原像素
    if markers is not None:
        paste = cv2.bitwise_and(paste, cv2.bitwise_not(markers))
    # 边缘羽化
    alpha = cv2.GaussianBlur(paste, (0, 0), 1.1).astype(np.float32) / 255.0
    src = arr[..., :3].astype(np.float32)
    outf = out.astype(np.float32) * alpha[..., None] + src * (1 - alpha[..., None])
    outf = np.clip(outf, 0, 255).astype(np.uint8)
    # 合成到浅灰底（透明区不发黑）
    a = arr[..., 3:4].astype(np.float32) / 255.0
    flat = (outf.astype(np.float32) * a + np.array(BG, np.float32) * (1 - a)).astype(np.uint8)
    return flat, (paste > 0)


def upscale_rgb(rgb, S):
    return Image.fromarray(rgb, "RGB").resize((rgb.shape[1] * S, rgb.shape[0] * S), Image.NEAREST)


def windows_board(state, src_flat, prev, grid_full, S=16):
    """每窗三格：v35F 原图（灰底）｜条纹补全预览｜完整条纹网格。grid_full 为 S=8。"""
    tiles = []
    f = ImageFont.truetype(FONT, 22)
    for nm, (x0, y0, x1, y1) in zip(("L 左底窗", "R 右底窗"), state["boxes"]):
        cw, ch = x1 - x0, y1 - y0
        row = Image.new("RGB", (cw * S * 3 + 40, ch * S + 44), (255, 255, 255))
        g = np.array(grid_full)[y0 * 8:y1 * 8, x0 * 8:x1 * 8]
        crops = [
            ("v35F 原图", src_flat[y0:y1, x0:x1]),
            ("条纹补全预览", prev[y0:y1, x0:x1]),
            ("完整条纹网格", g),
        ]
        x = 0
        for title, crop in crops:
            if crop.shape[0] != ch * S:
                im = Image.fromarray(crop).resize((cw * S, ch * S), Image.NEAREST)
            else:
                im = Image.fromarray(crop)
            row.paste(im, (x, 34))
            dd = ImageDraw.Draw(row)
            dd.text((x + 6, 6), f"{nm} · {title}", font=f, fill=(20, 24, 34))
            x += cw * S + 20
        tiles.append(row)
    W = max(t.width for t in tiles)
    board = Image.new("RGB", (W, sum(t.height for t in tiles) + 16 * (len(tiles) - 1)), (238, 240, 244))
    y = 0
    for t in tiles:
        board.paste(t, (0, y)); y += t.height + 16
    return board


def main():
    all_rows = []
    marker_cache = {}
    for st in STATES:
        arr = np.array(Image.open(st["src"]).convert("RGBA"))
        h, w = arr.shape[:2]
        print(f"== {st['tag']} {w}x{h} {st['src']}")
        fits = GEO[st["key"]]
        boxm = np.zeros((h, w), np.uint8)
        for (x0, y0, x1, y1) in st["boxes"]:
            cv2.rectangle(boxm, (x0, y0), (x1, y1), 255, -1)
        models, subs, valids = {}, {}, {}
        for bid, nm, ko, ki, tint in BANDS[1:]:
            model, profL, sub, valid = build_band_model(
                arr, fits[ko], fits[ki], boxm, is_red=(bid == "B2"))
            models[bid] = model; subs[bid] = sub; valids[bid] = valid
            print(f"  {bid} {nm}: 干净列 {int(valid.sum())}/{MW}  分层线 t={[round(t,2) for t,_ in sub]}")
        keep, core, found = marker_mask(arr, fits)
        if st["key"] == "disabled" and int((core > 0).sum()) < 40 and "normal" in marker_cache:
            keep, core = marker_cache["normal"]  # 同造型去色版，复用 normal 金饰掩码
            found = found or [("reuse-normal",)]
        marker_cache[st["key"]] = (keep, core)
        print(f"  红环金饰组件: {found}")
        src_flat = flatten(arr)
        # 主图 1：完整条纹网格（压真盘）
        grid = render_grid(st, arr, fits, subs, S=8, legend=True)
        p = f"{ROOT}/starplate_v40_stripes_grid_{st['tag']}.png"
        grid.save(p); print("  saved", p, grid.size)
        grid_noleg = render_grid(st, arr, fits, subs, S=8, legend=False)
        # 主图 2：完整条纹结构图（平涂）
        struct = render_structure(st, arr, fits, models, subs, core, S=8, legend=True)
        p = f"{ROOT}/starplate_v40_stripes_structure_{st['tag']}.png"
        struct.save(p); print("  saved", p, struct.size)
        # 预览：问题窗内椭圆条纹补全
        prev, pmask = render_preview(arr, fits, models, keep, st)
        pim = upscale_rgb(prev, 8)
        p = f"{ROOT}/starplate_v40_stripes_preview_{st['tag']}.png"
        pim.save(p); print("  saved", p, pim.size, "粘贴像素", int(pmask.sum()))
        # 窗板
        wb = windows_board(st, src_flat, prev, grid_noleg, S=16)
        p = f"{ROOT}/starplate_v40_stripes_windows_{st['tag']}.png"
        wb.save(p); print("  saved", p, wb.size)
        # 总览行（5x）：原盘 | 补全预览 | 网格
        src5 = upscale_rgb(src_flat, 5)
        prev5 = upscale_rgb(prev, 5)
        grid5 = render_grid(st, arr, fits, subs, S=5, legend=False)
        rh = max(src5.height, prev5.height, grid5.height)
        row = Image.new("RGB", (src5.width + prev5.width + grid5.width + 40, rh + 40), (255, 255, 255))
        dd = ImageDraw.Draw(row); f = ImageFont.truetype(FONT, 22)
        x = 0
        for title, im in (("v35F 原盘", src5), ("完整条纹补全预览", prev5), ("完整条纹网格", grid5)):
            dd.text((x + 6, 6), f"{st['tag']} · {title}", font=f, fill=(20, 24, 34))
            row.paste(im, (x, 36)); x += im.width + 20
        all_rows.append(row)
    W = max(r.width for r in all_rows)
    H = sum(r.height for r in all_rows) + 16 * (len(all_rows) - 1)
    board = Image.new("RGB", (W, H), (232, 235, 240))
    y = 0
    for r in all_rows:
        board.paste(r, (0, y)); y += r.height + 16
    p = f"{ROOT}/starplate_v40_stripes_all.png"
    board.save(p); print("saved", p, board.size)

if __name__ == "__main__":
    main()
