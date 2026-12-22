#!/usr/bin/env python3
"""天启星盘 v33：在 v32 基础上定点修复 seam 两端 8 点/4 点钟“接缝错台”（预览提案）。

v32 已做：同源亮度纹理迁移 + 分区逐行去条带 + 禁用中性灰 + 轻锐化。
v33 新增 bridge_seam_bands：用户圈出的两端位置在 16× 取证下表现为 seam 下方
金环高光/暗边/红环被径向中值重建拉成局部水平亮暗带与亮黄斑块；逐行中位数
去条带对这种局部斑块无效。改为对每列取缝上真实窗与缝下稳定窗的 Lab 中位数
做跨缝线性基线，仅把缝带内显著偏离基线的像素拉回；修正场高斯扩散保持相干。
只改 RGB，不动 Alpha（轮廓逐行平滑，无台阶）。

不修改游戏目录、data.json，不提交不发布。
"""
from __future__ import annotations

from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = Path('/workspace')
V30 = ROOT / 'work/starplate_v30'
V31 = ROOT / 'work/starplate_v31'
OUT = ROOT / 'work/starplate_v33'
V32 = ROOT / 'work/starplate_v32'
OUT.mkdir(parents=True, exist_ok=True)

FONT = '/usr/share/fonts/opentype/noto-cjk-otf/NotoSansCJKsc-Bold.otf'
ORDER = ['3168340070', '1666869563', '2672359188']
DISABLED = '2672359188'

CFG = {
    '3168340070': dict(w=135, h=125, seam=74, cx=63.56, cy=60.71, Rg=43.45,
                      disabled=False, label='普通态'),
    '1666869563': dict(w=147, h=139, seam=84, cx=69.50, cy=67.68, Rg=48.19,
                       disabled=False, label='悬停 / 按下'),
    '2672359188': dict(w=135, h=125, seam=74, cx=63.56, cy=60.71, Rg=43.45,
                       disabled=True, label='禁用态'),
}

INK = (239, 244, 255, 255)
DIM = (166, 178, 204, 255)
GOLD = (255, 216, 132, 255)
BLUE = (130, 178, 255, 255)
BG = (18, 23, 34, 255)
PANEL = (245, 247, 252, 255)
BORDER = (74, 86, 116, 255)
MAGENTA = (255, 0, 220, 255)


def font(size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(FONT, max(8, int(round(size))))


def smoothstep(e0: float, e1: float, x: np.ndarray | float) -> np.ndarray | float:
    t = np.clip((x - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def checker(w: int, h: int, tile: int = 5) -> Image.Image:
    im = Image.new('RGBA', (w, h), (238, 240, 246, 255))
    d = ImageDraw.Draw(im)
    c1 = (228, 232, 241, 255)
    c2 = (209, 216, 229, 255)
    for y in range(0, h, tile):
        for x in range(0, w, tile):
            if (x // tile + y // tile) % 2 == 0:
                d.rectangle([x, y, x + tile - 1, y + tile - 1], fill=c1)
            else:
                d.rectangle([x, y, x + tile - 1, y + tile - 1], fill=c2)
    return im


def on_checker(im: Image.Image, tile: int = 5) -> Image.Image:
    bg = checker(im.width, im.height, tile)
    bg.alpha_composite(im)
    return bg


def save_bundle(arr: np.ndarray, stem: str) -> tuple[Path, Path]:
    png = OUT / f'{stem}.png'
    webp = OUT / f'{stem}.webp'
    Image.fromarray(arr, 'RGBA').save(png)
    Image.fromarray(arr, 'RGBA').save(
        webp, format='WEBP', lossless=True, quality=100, method=6, exact=True)
    back = np.array(Image.open(webp).convert('RGBA'))
    if back.shape != arr.shape or not np.array_equal(back, arr):
        raise RuntimeError(f'WebP 无损回读失败: {stem}')
    return png, webp


def bridge_seam_bands(L: np.ndarray, A: np.ndarray, B: np.ndarray,
                      base: np.ndarray, cfg: dict) -> int:
    """v33 新增：跨 seam 逐列桥接，消除 8 点/4 点钟局部水平错台与亮/暗斑块。

    每列取 seam 上方真实窗、下方稳定重建窗的 Lab 中位数作为上下锚点，构造跨缝
    线性基线；只把缝带内显著偏离基线的像素按垂直/角度权重拉回。修正场做小
    sigma 高斯扩散，避免按列处理产生竖痕。仅作用于颜色通道。
    """
    h, w = L.shape
    cx, cy, seam = cfg['cx'], cfg['cy'], cfg['seam']
    yy, xx = np.mgrid[0:h, 0:w]
    theta = (np.degrees(np.arctan2(yy - cy, xx - cx)) + 360.0) % 360.0
    opaque = base[..., 3] > 200

    y0, y1 = seam - 2, seam + 11       # 修正带（14 行）
    u0, u1 = seam - 7, seam - 3        # 上锚点窗（seam 上方真实像素）
    d0, d1 = seam + 10, seam + 14      # 下锚点窗（重建区已稳定行）

    corr_l = np.zeros((h, w), np.float32)
    corr_a = np.zeros((h, w), np.float32)
    corr_b = np.zeros((h, w), np.float32)
    wsum = np.zeros((h, w), np.float32)

    ys_all = np.arange(y0, y1 + 1)
    t = (ys_all - y0) / max(1, (y1 - y0))

    for x in range(w):
        up = opaque[u0:u1 + 1, x]
        dn = opaque[d0:d1 + 1, x]
        if int(up.sum()) < 2 or int(dn.sum()) < 2:
            continue
        u_l = float(np.median(L[u0:u1 + 1, x][up]))
        d_l = float(np.median(L[d0:d1 + 1, x][dn]))
        u_a = float(np.median(A[u0:u1 + 1, x][up]))
        d_a = float(np.median(A[d0:d1 + 1, x][dn]))
        u_b = float(np.median(B[u0:u1 + 1, x][up]))
        d_b = float(np.median(B[d0:d1 + 1, x][dn]))
        base_l = u_l * (1 - t) + d_l * t
        base_a = u_a * (1 - t) + d_a * t
        base_b = u_b * (1 - t) + d_b * t

        for k, y in enumerate(ys_all):
            if not opaque[y, x]:
                continue
            # 垂直权重：seam+2~4 最强，向上下衰减
            wy = float(np.exp(-((y - (seam + 3.0)) ** 2) / (2 * 3.8 ** 2)))
            th = float(theta[y, x])
            # 整个底部扇区轻修；两端 junction（8 点/4 点钟）加强
            wend = float(smoothstep(6, 16, th) * (1 - smoothstep(164, 174, th)))
            wj = float(
                smoothstep(8, 20, th) * (1 - smoothstep(28, 40, th))
                + smoothstep(140, 152, th) * (1 - smoothstep(160, 172, th))
            )
            wang = 0.55 * wend + 0.72 * min(1.0, wj)

            dl = float(L[y, x] - base_l[k])
            gate_l = float(np.clip((abs(dl) - 3.5) / 10.0, 0.0, 1.0))
            wgt = wy * wang * gate_l
            if wgt <= 0.01:
                continue
            corr_l[y, x] = -dl * wgt
            da = float(A[y, x] - base_a[k])
            db = float(B[y, x] - base_b[k])
            gate_ab = float(np.clip((abs(da) + abs(db) - 5.5) / 10.0, 0.0, 1.0))
            corr_a[y, x] = -da * wgt * 0.45 * gate_ab
            corr_b[y, x] = -db * wgt * 0.45 * gate_ab
            wsum[y, x] = wgt

    # 空间相干扩散：把单列修正轻摊到相邻列，避免新竖痕
    corr_l = cv2.GaussianBlur(corr_l, (0, 0), 1.2)
    corr_a = cv2.GaussianBlur(corr_a, (0, 0), 1.2)
    corr_b = cv2.GaussianBlur(corr_b, (0, 0), 1.2)
    apply = wsum > 0.01
    L[apply] = np.clip(L[apply] + corr_l[apply], 0, 255)
    A[apply] = np.clip(A[apply] + corr_a[apply], 0, 255)
    B[apply] = np.clip(B[apply] + corr_b[apply], 0, 255)
    return int(apply.sum())


def repair_disc(base: np.ndarray, cfg: dict) -> np.ndarray:
    """v32 修复 + v33 接缝桥接；不改 Alpha 轮廓。"""
    out = base.copy()
    h, w = base.shape[:2]
    cx, cy, Rg, seam = cfg['cx'], cfg['cy'], cfg['Rg'], cfg['seam']

    lab = cv2.cvtColor(base[..., :3], cv2.COLOR_RGB2LAB).astype(np.float32)
    L, A, B = lab[..., 0].copy(), lab[..., 1].copy(), lab[..., 2].copy()

    yy, xx = np.mgrid[0:h, 0:w]
    rr = np.hypot(xx - cx, yy - cy)
    theta = (np.degrees(np.arctan2(yy - cy, xx - cx)) + 360.0) % 360.0

    # ---- 同半径侧扇区的 Lab 径向中位数（材质基线） ----
    side = (
        (base[..., 3] > 200)
        & (rr > Rg * 0.55) & (rr < Rg + 0.8)
        & (((theta > 12) & (theta < 56)) | ((theta > 124) & (theta < 168)))
    )
    rbins = np.arange(Rg * 0.50, Rg + 1.001, 0.5)
    med = np.full((len(rbins), 3), np.nan, np.float32)
    for i, r in enumerate(rbins):
        sel = side & (np.abs(rr - r) < 0.35)
        if sel.sum() >= 15:
            med[i] = np.median(lab[sel], axis=0)
    for c in range(3):
        ok = ~np.isnan(med[:, c])
        med[:, c] = np.interp(rbins, rbins[ok], med[ok, c])

    def baseline(r: float) -> np.ndarray:
        return np.array([np.interp(r, rbins, med[:, c]) for c in range(3)], np.float32)

    # ---- 1) 底部环带：迁移侧扇区真实材质的“相干”亮度偏差 ----
    # 逐像素只记录偏差与权重，随后做空间高斯扩散，避免独立取样造成碎斑点。
    target = (
        (base[..., 3] > 180)
        & (theta >= 24) & (theta <= 156)
        & (rr >= Rg * 0.60) & (rr <= Rg - 0.9)
        & (yy >= seam - 6)
    )
    ys, xs = np.where(target)
    d_field = np.zeros((h, w), np.float32)
    w_field = np.zeros((h, w), np.float32)
    for y, x in zip(ys, xs):
        t, r = float(theta[y, x]), float(rr[y, x])
        w_ang = float(smoothstep(24, 42, t) * (1.0 - smoothstep(138, 156, t)))
        w_y = 0.22 + 0.78 * float(smoothstep(seam - 6, seam + 3, y))
        w_r = float(smoothstep(Rg * 0.60, Rg * 0.67, r)
                     * (1.0 - smoothstep(Rg - 2.4, Rg - 0.9, r)))
        weight = w_ang * w_y * w_r
        if weight <= 0.02:
            continue

        # 右半底部映射到右下可见弧，左半映射到左下可见弧（保持同一圈材质）
        t_d = t - 42.0 if t <= 90.0 else t + 42.0
        samples: list[np.ndarray] = []
        for dt in (0.0, -5.0, 5.0):
            for dr in (-0.45, 0.0, 0.45):
                ang = np.radians(t_d + dt)
                rad = r + dr
                sx = int(round(cx + rad * np.cos(ang)))
                sy = int(round(cy + rad * np.sin(ang)))
                if 0 <= sx < w and 0 <= sy < h and base[sy, sx, 3] > 200:
                    samples.append(lab[sy, sx, 0])
                    break
        if not samples:
            continue
        donor_l = float(np.median(np.array(samples)))
        d_field[y, x] = donor_l - float(baseline(r)[0])
        w_field[y, x] = weight

    sigma = 1.25 if cfg['disabled'] else 1.05
    wsum = cv2.GaussianBlur(w_field, (0, 0), sigma)
    dsum = cv2.GaussianBlur(d_field * w_field, (0, 0), sigma)
    coherent = dsum / np.maximum(wsum, 1e-6)
    strength_tex = 0.30 if cfg['disabled'] else 0.42
    apply = w_field > 0.01
    L[apply] = np.clip(L[apply] + coherent[apply] * w_field[apply] * strength_tex, 0, 255)
    moved = int(apply.sum())

    # ---- 2) 逐行去条带（仅亮度；分区域，保留径向大渐变） ----
    def destripe(mask: np.ndarray, strength: float, ksize: int = 15, sigma: float = 3.0) -> None:
        ym, xm = np.where(mask)
        if len(ym) < 40:
            return
        row_med = np.full(h, np.nan, np.float32)
        for y in np.unique(ym):
            sel = ym == y
            if sel.sum() >= 8:
                row_med[y] = np.median(L[ym[sel], xm[sel]])
        idx = np.arange(h)
        ok = ~np.isnan(row_med)
        if ok.sum() < 5:
            return
        filled = np.interp(idx, idx[ok], row_med[ok])
        trend = cv2.GaussianBlur(filled.reshape(1, -1), (ksize, 1), sigma).reshape(-1)
        corr = (trend - filled) * strength
        L[mask] = np.clip(L[mask] + corr[ym], 0, 255)

    opaque = base[..., 3] > 200
    # 2a 底部金色/黑色外环层（同心色环最明显处）
    destripe(
        opaque & (theta >= 30) & (theta <= 150)
        & (rr >= Rg - 7.5) & (rr <= Rg + 0.6)
        & (yy >= seam - 4) & (yy <= seam + 30),
        0.48,
    )
    # 2b 红色环带区（普通/悬停）或灰色环带（禁用），弱化横向行跳变
    destripe(
        opaque & (theta >= 46) & (theta <= 134)
        & (rr >= Rg * 0.58) & (rr <= Rg * 0.82)
        & (yy >= seam) & (yy <= seam + 28),
        0.30 if cfg['disabled'] else 0.34,
        ksize=17, sigma=3.2,
    )
    # 2c seam 与外轮廓在 8 点/4 点钟方向的交界小台阶
    junction = (
        opaque & (rr >= Rg - 9.0) & (rr <= Rg + 1.0)
        & (yy >= seam - 6) & (yy <= seam + 10)
        & (((theta >= 8) & (theta <= 32)) | ((theta >= 148) & (theta <= 172)))
    )
    destripe(junction, 0.62, ksize=9, sigma=2.0)

    # ---- 2d) v33 新增：seam 两端局部错台/斑块的跨缝逐列桥接 ----
    bridged = bridge_seam_bands(L, A, B, base, cfg)

    # ---- 3) 合回 RGB；禁用态强制中性灰 ----
    if cfg['disabled']:
        A[:] = 128.0
        B[:] = 125.5
    repaired = cv2.cvtColor(
        np.clip(cv2.merge([L, A, B]), 0, 255).astype(np.uint8),
        cv2.COLOR_LAB2RGB,
    )

    # 很轻的清晰度，避免放大条带
    rf = cv2.cvtColor(repaired, cv2.COLOR_RGB2LAB).astype(np.float32)
    l2 = rf[..., 0]
    sharp = l2 - cv2.GaussianBlur(l2, (0, 0), 0.9)
    rf[..., 0] = np.clip(l2 + sharp * 0.18, 0, 255)
    if cfg['disabled']:
        rf[..., 1] = 128.0
        rf[..., 2] = 125.5
    repaired = cv2.cvtColor(np.clip(rf, 0, 255).astype(np.uint8), cv2.COLOR_LAB2RGB)

    out[..., :3] = repaired
    out[..., 3] = base[..., 3]
    out[base[..., 3] < 8] = [0, 0, 0, 0]
    print(f"[v33] {cfg['label']} {base.shape} texture_px={moved} bridge_px={bridged}")
    return out


def load_v30_text(name: str, style: str) -> np.ndarray:
    return np.array(Image.open(V30 / f'{name}_text_{style}.png').convert('RGBA'))


def composite(disc: np.ndarray, text: np.ndarray) -> np.ndarray:
    im = Image.fromarray(disc, 'RGBA')
    im.alpha_composite(Image.fromarray(text, 'RGBA'))
    return np.array(im)


def build_all() -> dict[str, dict[str, np.ndarray]]:
    res: dict[str, dict[str, np.ndarray]] = {}
    for name in ORDER:
        cfg = CFG[name]
        v31 = np.array(Image.open(V31 / f'{name}_v31_disc.png').convert('RGBA'))
        disc = repair_disc(v31, cfg)

        blue = composite(disc, load_v30_text(name, 'blue'))
        gold = composite(disc, load_v30_text(name, 'gold'))
        save_bundle(disc, f'{name}_v33_disc')
        save_bundle(blue, f'{name}_v33_blue')
        save_bundle(gold, f'{name}_v33_gold')
        item = dict(v31=v31, disc=disc, blue=blue, gold=gold)

        if name == DISABLED:
            silver = composite(disc, load_v30_text(name, 'silver'))
            save_bundle(silver, f'{name}_v33_silver')
            item['silver'] = silver
        res[name] = item
    return res


# 用户圈选的两个 seam junction 裁剪窗口（原图坐标）
JROI = {
    '3168340070': {'L': (4, 62, 80, 100), 'R': (82, 62, 132, 100)},
    '1666869563': {'L': (4, 72, 88, 114), 'R': (94, 72, 147, 114)},
    '2672359188': {'L': (2, 62, 78, 104), 'R': (84, 62, 135, 104)},
}
JZOOM = 14
TAG = {'3168340070': 'normal', '1666869563': 'hover', '2672359188': 'disabled'}


def junction_tile(arr: np.ndarray, box: tuple[int, int, int, int], seam: int) -> Image.Image:
    x0, y0, x1, y1 = box
    H, W = arr.shape[:2]
    canvas = np.zeros((y1 - y0, x1 - x0, 4), np.uint8)
    canvas[..., :3] = PANEL[:3]
    canvas[..., 3] = 255
    sx0, sy0 = max(0, x0), max(0, y0)
    sx1, sy1 = min(W, x1), min(H, y1)
    if sx1 > sx0 and sy1 > sy0:
        canvas[sy0 - y0:sy1 - y0, sx0 - x0:sx1 - x0] = arr[sy0:sy1, sx0:sx1]
    im = Image.fromarray(canvas, 'RGBA').resize(
        ((x1 - x0) * JZOOM, (y1 - y0) * JZOOM), Image.Resampling.NEAREST)
    d = ImageDraw.Draw(im)
    sy = (seam - y0) * JZOOM
    d.line([(0, sy), (im.width, sy)], fill=MAGENTA, width=2)
    return im


def make_junction_boards(res: dict[str, dict[str, np.ndarray]]) -> list[Path]:
    paths: list[Path] = []
    for name in ORDER:
        cfg = CFG[name]
        v32 = np.array(Image.open(V32 / f'{name}_v32_disc.png').convert('RGBA'))
        v33 = res[name]['disc']
        panels = []
        for side in ['L', 'R']:
            box = JROI[name][side]
            t_old = junction_tile(v32, box, cfg['seam'])
            t_new = junction_tile(v33, box, cfg['seam'])
            tw, th = t_old.size
            head = 44
            row = Image.new('RGBA', (tw * 2 + 24, th + head), BG)
            d = ImageDraw.Draw(row)
            side_name = 'LEFT 8点钟' if side == 'L' else 'RIGHT 4点钟'
            d.text((4, 4), f'{side_name}  box={box}  {JZOOM}× 最近邻',
                   font=font(20), fill=GOLD)
            d.text((4, 25), 'v32 修改前', font=font(16), fill=DIM)
            d.text((tw + 28, 25), 'v33 接缝桥接后', font=font(16), fill=(150, 230, 170, 255))
            row.alpha_composite(t_old, (0, head))
            row.alpha_composite(t_new, (tw + 24, head))
            d.rectangle([0, head, tw - 1, head + th - 1], outline=BORDER, width=2)
            d.rectangle([tw + 24, head, tw + 24 + tw - 1, head + th - 1],
                        outline=BORDER, width=2)
            panels.append(row)

        W = max(p.width for p in panels) + 80
        H = sum(p.height for p in panels) + 124 + 24
        board = Image.new('RGBA', (W, H), BG)
        d = ImageDraw.Draw(board)
        d.text((40, 26),
               f"天启星盘 v33 · {cfg['label']} {name} · 用户圈选两端接缝 v32 → v33",
               font=font(34), fill=INK)
        d.text((42, 76),
               '品红线 = v10 重建 seam；v33 跨缝桥接只压局部水平亮/暗错台，保留金环高光、刻线与红/灰环材质。',
               font=font(19), fill=DIM)
        y = 116
        for p in panels:
            board.alpha_composite(p, (40, y))
            y += p.height + 24

        out = ROOT / f'starplate_v33_junction_{TAG[name]}.png'
        board.convert('RGB').save(out, optimize=True)
        print('saved', out, board.size, out.stat().st_size)
        paths.append(out)
    return paths


def make_large(res: dict[str, dict[str, np.ndarray]]) -> Path:
    scale = 4
    cell_w, cell_h = 620, 640
    margin, top, head = 48, 170, 40
    w = margin * 2 + cell_w * 3 + 30 * 2
    h = top + head + cell_h + 96
    board = Image.new('RGBA', (w, h), BG)
    d = ImageDraw.Draw(board)
    d.text((margin, 36), '天启星盘 · v33 修复后圆盘大图（4× 平滑放大）',
           font=font(42), fill=INK)
    d.text((margin + 2, 100),
           'v33 在 v32 基础上定点桥接 seam 两端 8 点/4 点钟的水平错台与亮/暗斑块；其余处理不变，禁用态为中性灰。',
           font=font(21), fill=DIM)

    for i, name in enumerate(ORDER):
        cfg = CFG[name]
        x = margin + i * (cell_w + 30)
        d.rounded_rectangle([x, top, x + cell_w, top + head + cell_h], radius=22, fill=PANEL)
        d.text((x + 24, top + 16), cfg['label'], font=font(27), fill=(34, 42, 60, 255))
        d.text((x + cell_w - 24, top + 22), f"{cfg['w']}×{cfg['h']}",
               font=font(19), fill=(120, 132, 158, 255), anchor='ra')
        im = Image.fromarray(res[name]['disc'], 'RGBA')
        im = im.resize((im.width * scale, im.height * scale), Image.Resampling.LANCZOS)
        bg = checker(im.width, im.height, 12)
        bg.alpha_composite(im)
        max_w, max_h = cell_w - 48, cell_h - 40
        s = min(max_w / bg.width, max_h / bg.height)
        if s < 1:
            bg = bg.resize((round(bg.width * s), round(bg.height * s)), Image.Resampling.LANCZOS)
        px = x + (cell_w - bg.width) // 2
        py = top + head + (cell_h - bg.height) // 2
        board.alpha_composite(bg.convert('RGBA'), (px, py))
        d.rounded_rectangle([x, top, x + cell_w, top + head + cell_h], radius=22,
                            outline=BORDER, width=2)

    d.text((margin, h - 52), '本图仅为美术预览；文字层沿用 v30，可另行微调。',
           font=font(20), fill=GOLD)
    p = ROOT / 'starplate_v33_large.png'
    board.convert('RGB').save(p, optimize=True)
    print('saved', p, board.size, p.stat().st_size)
    return p


def verify(board_paths: list[Path]) -> None:
    for p in board_paths + [ROOT / 'starplate_v33_large.png']:
        with Image.open(p) as im:
            im.verify()
        with Image.open(p) as im:
            print('verify', p.name, im.size, p.stat().st_size)
    for name in ORDER:
        for suffix in ['v33_disc.png', 'v33_disc.webp', 'v33_blue.png', 'v33_blue.webp',
                       'v33_gold.png', 'v33_gold.webp']:
            p = OUT / f'{name}_{suffix}'
            if not p.exists() or p.stat().st_size == 0:
                raise RuntimeError(f'missing {p}')
    for suffix in ['v33_silver.png', 'v33_silver.webp']:
        p = OUT / f'{DISABLED}_{suffix}'
        if not p.exists() or p.stat().st_size == 0:
            raise RuntimeError(f'missing {p}')


def main() -> None:
    res = build_all()
    paths = make_junction_boards(res)
    make_large(res)
    verify(paths)
    print('V33_DONE')


if __name__ == '__main__':
    main()
