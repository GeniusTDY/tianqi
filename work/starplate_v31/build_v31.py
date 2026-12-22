#!/usr/bin/env python3
"""天启星盘 v31：只继续精修圆盘层；文字层直接复用 v30 的干净分层。

所有产物均为预览/提案：不修改游戏目录、data.json，也不执行发布。
"""
from __future__ import annotations

from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = Path('/workspace')
V27 = ROOT / 'work/v27_recovered/work/starplate_v27'
V30 = ROOT / 'work/starplate_v30'
OUT = ROOT / 'work/starplate_v31'
OUT.mkdir(parents=True, exist_ok=True)

FONT = '/usr/share/fonts/opentype/noto-cjk-otf/NotoSansCJKsc-Bold.otf'
ORDER = ['3168340070', '1666869563', '2672359188']
DISABLED = '2672359188'

CFG = {
    '3168340070': dict(w=135, h0=120, shift=5, disabled=False, label='普通态',
                       cx=63.56, cy=60.71, radius=43.45),
    '1666869563': dict(w=147, h0=133, shift=6, disabled=False, label='悬停 / 按下',
                       cx=69.50, cy=67.68, radius=48.19),
    '2672359188': dict(w=135, h0=120, shift=5, disabled=True, label='禁用态',
                       cx=63.56, cy=60.71, radius=43.45),
}

INK = (239, 244, 255, 255)
DIM = (166, 178, 204, 255)
GOLD = (255, 216, 132, 255)
BLUE = (130, 178, 255, 255)
SILVER = (218, 228, 244, 255)
BG = (16, 21, 33, 255)
PANEL = (245, 247, 252, 255)
BORDER = (74, 86, 116, 255)


def font(size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(FONT, max(8, int(round(size))))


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


def paste_center(board: Image.Image, pic: Image.Image, box: tuple[int, int, int, int]) -> None:
    x0, y0, x1, y1 = box
    board.alpha_composite(
        pic,
        (x0 + (x1 - x0 - pic.width) // 2,
         y0 + (y1 - y0 - pic.height) // 2),
    )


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


def fill_rgb(rgb: np.ndarray, alpha: np.ndarray) -> np.ndarray:
    """透明区域用周边颜色补满，避免缩放/滤波时产生黑边或杂色。"""
    mask = (alpha < 8).astype(np.uint8) * 255
    return cv2.inpaint(rgb, mask, 5, cv2.INPAINT_TELEA)


def add_repaired_ring_texture(im: np.ndarray, source: np.ndarray, cfg: dict) -> np.ndarray:
    """只在底部被标题遮挡后重建的红/灰环带，回补来自可见环带的细微亮度纹理。

    不复制整块图案，也不改变外轮廓；仅加入低幅度 luminance residual。
    """
    out = im.copy()
    h, w = im.shape[:2]
    cx, cy, radius = cfg['cx'], cfg['cy'], cfg['radius']
    yy, xx = np.mgrid[0:h, 0:w]
    rr = np.hypot(xx - cx, yy - cy)
    theta = (np.degrees(np.arctan2(yy - cy, xx - cx)) + 360.0) % 360.0

    src_lab = cv2.cvtColor(source[..., :3], cv2.COLOR_RGB2LAB).astype(np.float32)
    src_l = src_lab[..., 0]
    residual = src_l - cv2.GaussianBlur(src_l, (0, 0), 1.1)

    r, g, b = im[..., 0].astype(int), im[..., 1].astype(int), im[..., 2].astype(int)
    target = (
        (im[..., 3] > 180)
        & (rr >= 21)
        & (rr <= radius - 7.5)
        & (theta >= 55)
        & (theta <= 125)
    )
    if not cfg['disabled']:
        target &= (r > 105) & (r - g > 24) & (r - b > 18)
    else:
        target &= (abs(r - g) < 10) & (abs(g - b) < 10) & (r > 70) & (r < 190)

    ys, xs = np.where(target)
    for y, x in zip(ys, xs):
        samples: list[float] = []
        # 底部中心分别映射到左右两侧可见环带，避免从原标题像素取样。
        for base_theta in (theta[y, x] - 72.0, theta[y, x] + 72.0):
            for delta in range(-8, 9, 2):
                angle = np.radians(base_theta + delta)
                sx = int(round(cx + rr[y, x] * np.cos(angle)))
                sy = int(round(cy + rr[y, x] * np.sin(angle)))
                if not (0 <= sx < w and 0 <= sy < source.shape[0]):
                    continue
                if source[sy, sx, 3] <= 180:
                    continue
                sr, sg, sb = source[sy, sx, :3].astype(int)
                if not cfg['disabled']:
                    ok = sr > 105 and sr - sg > 22 and sr - sb > 16
                else:
                    ok = abs(sr - sg) < 12 and abs(sg - sb) < 12
                if ok:
                    samples.append(float(residual[sy, sx]))
                    break
        if not samples:
            continue

        delta_l = float(np.median(samples)) * 0.38
        lab = cv2.cvtColor(out[y, x, :3][None, None], cv2.COLOR_RGB2LAB).astype(np.float32)
        lab[0, 0, 0] = np.clip(lab[0, 0, 0] + delta_l, 0, 255)
        out[y, x, :3] = cv2.cvtColor(lab.astype(np.uint8), cv2.COLOR_LAB2RGB)[0, 0]
    return out


def refine_disc(disc27: np.ndarray, source: np.ndarray, cfg: dict) -> np.ndarray:
    """4× 超采样保边精修；保留 v27 的结构、Alpha 和外轮廓。"""
    h, w = disc27.shape[:2]
    scale = 4
    up = cv2.resize(disc27, (w * scale, h * scale), interpolation=cv2.INTER_LANCZOS4)
    alpha = up[..., 3]
    rgb = fill_rgb(up[..., :3], alpha)

    lab = cv2.cvtColor(rgb, cv2.COLOR_RGB2LAB).astype(np.float32)
    light, chroma_a, chroma_b = cv2.split(lab)

    # 色度通道多降噪，亮度通道只做轻微保边平滑，避免把金属刻线糊掉。
    chroma_a = chroma_a * 0.22 + cv2.bilateralFilter(chroma_a, 9, 11, 4.5) * 0.78
    chroma_b = chroma_b * 0.22 + cv2.bilateralFilter(chroma_b, 9, 11, 4.5) * 0.78
    light = light * 0.72 + cv2.bilateralFilter(light, 7, 15, 2.2) * 0.28

    refined = cv2.cvtColor(
        cv2.merge([
            np.clip(light, 0, 255),
            np.clip(chroma_a, 0, 255),
            np.clip(chroma_b, 0, 255),
        ]).astype(np.uint8),
        cv2.COLOR_LAB2RGB,
    )
    refined = cv2.GaussianBlur(refined, (0, 0), 0.35)
    rgb = cv2.resize(refined, (w, h), interpolation=cv2.INTER_AREA)

    # 最终只加很轻的局部对比度，恢复低分辨率下容易发闷的金边和指针。
    labf = cv2.cvtColor(rgb, cv2.COLOR_RGB2LAB).astype(np.float32)
    light = labf[..., 0]
    light_blur = cv2.GaussianBlur(light, (0, 0), 0.65)
    labf[..., 0] = np.clip(light * 1.18 - light_blur * 0.18, 0, 255)
    if cfg['disabled']:
        labf[..., 1] = 128.0
        labf[..., 2] = 125.5
    rgb = cv2.cvtColor(np.clip(labf, 0, 255).astype(np.uint8), cv2.COLOR_LAB2RGB)

    # 仅净化最外侧黑边中的压缩杂色，不改变 Alpha 轮廓。
    original_alpha = disc27[..., 3]
    edge_distance = cv2.distanceTransform((original_alpha > 0).astype(np.uint8), cv2.DIST_L2, 5)
    gray = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)
    rgb[(original_alpha > 0) & (edge_distance <= 1.35) & (gray < 66)] = (7, 7, 9)

    out = np.dstack([rgb, original_alpha])
    out = add_repaired_ring_texture(out, source, cfg)
    out[..., 3] = original_alpha
    out[original_alpha < 8] = [0, 0, 0, 0]
    return out.astype(np.uint8)


def load_v30_text(name: str, style: str) -> np.ndarray:
    return np.array(Image.open(V30 / f'{name}_text_{style}.png').convert('RGBA'))


def composite(disc: np.ndarray, text: np.ndarray) -> np.ndarray:
    im = Image.fromarray(disc, 'RGBA')
    im.alpha_composite(Image.fromarray(text, 'RGBA'))
    return np.array(im)


def build_all() -> dict[str, dict[str, np.ndarray]]:
    result: dict[str, dict[str, np.ndarray]] = {}
    for name in ORDER:
        cfg = CFG[name]
        source = np.array(Image.open(ROOT / 'work/slim/assets/www/assets/images' / f'{name}.webp').convert('RGBA'))
        disc27 = np.array(Image.open(V27 / f'{name}_disc.png').convert('RGBA'))
        disc30 = np.array(Image.open(V30 / f'{name}_disc_clean.png').convert('RGBA'))
        disc31 = refine_disc(disc27, source, cfg)

        blue_text = load_v30_text(name, 'blue')
        gold_text = load_v30_text(name, 'gold')
        blue = composite(disc31, blue_text)
        gold = composite(disc31, gold_text)

        save_bundle(disc31, f'{name}_v31_disc')
        save_bundle(blue, f'{name}_v31_blue')
        save_bundle(gold, f'{name}_v31_gold')
        result[name] = dict(
            source=source, disc27=disc27, disc30=disc30, disc=disc31,
            blue_text=blue_text, gold_text=gold_text, blue=blue, gold=gold,
        )

        if name == DISABLED:
            silver_text = load_v30_text(name, 'silver')
            silver = composite(disc31, silver_text)
            save_bundle(silver, f'{name}_v31_silver')
            result[name]['silver_text'] = silver_text
            result[name]['silver'] = silver

        print(f'[v31] {name} {cfg["label"]} {cfg["w"]}x{cfg["h0"] + cfg["shift"]}')
    return result


def fit_picture(im: Image.Image, box_w: int, box_h: int, min_scale: float = 0.1) -> Image.Image:
    scale = max(min_scale, min((box_w - 34) / im.width, (box_h - 38) / im.height))
    return on_checker(im, tile=4).resize(
        (round(im.width * scale), round(im.height * scale)),
        Image.Resampling.LANCZOS,
    )


def make_disc_proof(res: dict[str, dict[str, np.ndarray]]) -> Path:
    w = 2200
    margin, label_w, gap = 48, 168, 24
    cols = 3
    card_w = (w - 2 * margin - label_w - (cols - 1) * gap) // cols
    top, head_h, card_h, row_gap = 176, 52, 500, 24
    h = top + head_h + len(ORDER) * (card_h + row_gap) + 112

    board = Image.new('RGBA', (w, h), BG)
    d = ImageDraw.Draw(board)
    d.text((margin, 38), '天启星盘 · v31 圆盘层二轮精修', font=font(45), fill=INK)
    d.text((margin + 2, 101), '只处理圆盘：4× 超采样保边降噪、净化黑边杂色、回补底部环带细微纹理；文字层沿用 v30。',
           font=font(22), fill=DIM)

    x0 = margin + label_w
    for c, title in enumerate(['v27 分层圆盘', 'v30 降噪版', 'v31 精细圆盘']):
        x = x0 + c * (card_w + gap) + card_w // 2
        color = [DIM, BLUE, GOLD][c]
        d.text((x, top), title, font=font(28), fill=color, anchor='ma')

    for r, name in enumerate(ORDER):
        cfg = CFG[name]
        y = top + head_h + r * (card_h + row_gap)
        cy = y + card_h // 2
        d.text((margin + 2, cy - 35), cfg['label'], font=font(30), fill=INK)
        d.text((margin + 2, cy + 12), f"{cfg['w']}×{cfg['h0'] + cfg['shift']}", font=font(20), fill=DIM)

        arrays = [res[name]['disc27'], res[name]['disc30'], res[name]['disc']]
        for c, arr in enumerate(arrays):
            bx = x0 + c * (card_w + gap)
            box = (bx, y, bx + card_w, y + card_h)
            d.rounded_rectangle(box, radius=20, fill=PANEL)
            pic = fit_picture(Image.fromarray(arr, 'RGBA'), card_w, card_h)
            paste_center(board, pic, (bx + 10, y + 10, bx + card_w - 10, y + card_h - 10))
            d.rounded_rectangle(box, radius=20, outline=BORDER, width=2)

    fy = h - 82
    d.line([margin, fy - 16, w - margin, fy - 16], fill=(42, 52, 78, 255), width=2)
    d.text((margin, fy), 'v31 仍为预览提案：未替换游戏素材、未修改 data.json、未提交或发布。', font=font(21), fill=DIM)
    d.text((margin, fy + 33), '重点检查：底部补全环带是否更自然、金属刻线是否更清楚、黑色外轮廓是否干净。', font=font(21), fill=GOLD)

    p = ROOT / 'starplate_v31_disc.png'
    board.convert('RGB').save(p, optimize=True)
    print('saved', p, board.size, p.stat().st_size)
    return p


def make_zoom_proof(res: dict[str, dict[str, np.ndarray]]) -> Path:
    name = '3168340070'
    versions = [
        ('v27', res[name]['disc27']),
        ('v30', res[name]['disc30']),
        ('v31', res[name]['disc']),
    ]
    regions = [
        ('中心罗盘 / 指针', (34, 32, 102, 102), 8),
        ('底部补全环带', (18, 72, 118, 122), 8),
        ('左侧金边 / 外轮廓', (6, 22, 46, 112), 8),
    ]

    w = 2600
    margin = 48
    col_w = 800
    gap = 24
    top = 174
    label_h = 42
    row_gap = 34

    prepared = []
    for region_title, box, zoom in regions:
        crop_w = (box[2] - box[0]) * zoom
        crop_h = (box[3] - box[1]) * zoom
        crops = []
        for _, arr in versions:
            im = Image.fromarray(arr, 'RGBA').crop(box)
            im = on_checker(im, tile=4).resize((crop_w, crop_h), Image.Resampling.NEAREST)
            crops.append(im)
        prepared.append((region_title, crops, crop_w, crop_h))

    h = top + sum(label_h + crop_h + row_gap for _, _, _, crop_h in prepared) + 58
    board = Image.new('RGBA', (w, h), BG)
    d = ImageDraw.Draw(board)
    d.text((margin, 36), '天启星盘 · v31 圆盘分区放大检查', font=font(44), fill=INK)
    d.text((margin + 2, 99), '普通态原图尺寸 135×125；下图按区域 8× 最近邻放大，用于检查像素级杂色、接缝、锐度和轮廓。',
           font=font(22), fill=DIM)

    for c, (label, _) in enumerate(versions):
        x = margin + c * (col_w + gap) + col_w // 2
        d.text((x, 132), label, font=font(27), fill=[DIM, BLUE, GOLD][c], anchor='ma')

    y = top
    for region_title, crops, crop_w, crop_h in prepared:
        d.text((margin, y), region_title, font=font(27), fill=GOLD)
        row_y = y + label_h
        for c, im in enumerate(crops):
            x = margin + c * (col_w + gap) + (col_w - crop_w) // 2
            d.rounded_rectangle((x, row_y, x + crop_w, row_y + crop_h), radius=18, fill=PANEL)
            board.alpha_composite(im, (x, row_y))
            d.rounded_rectangle((x, row_y, x + crop_w, row_y + crop_h), radius=18, outline=BORDER, width=2)
        y += label_h + crop_h + row_gap

    d.text((margin, h - 46), '左：v27 分层底图；中：v30 降噪版；右：v31 保边精修与局部纹理回补。',
           font=font(21), fill=DIM)

    p = ROOT / 'starplate_v31_disc_zoom.png'
    board.convert('RGB').save(p, optimize=True)
    print('saved', p, board.size, p.stat().st_size)
    return p


def make_overview(res: dict[str, dict[str, np.ndarray]]) -> Path:
    w = 2560
    margin, label_w, gap = 56, 142, 22
    cols = 4
    card_w = (w - 2 * margin - label_w - (cols - 1) * gap) // cols
    top, head_h, card_h, row_gap = 188, 54, 520, 24
    h = top + head_h + len(ORDER) * card_h + (len(ORDER) - 1) * row_gap + 118

    board = Image.new('RGBA', (w, h), BG)
    d = ImageDraw.Draw(board)
    d.text((margin, 38), '天启星盘 · v31 圆盘精修 + v30 文字层总览', font=font(45), fill=INK)
    d.text((margin + 2, 102), '列：v31 纯净圆盘层 / A 蓝白合成 / B 金漆合成 / C 银灰合成（银灰仅禁用态）；行：普通、悬停按下、禁用。',
           font=font(22), fill=DIM)

    gx = margin + label_w
    for c, (title, color) in enumerate([
        ('v31 圆盘层', GOLD), ('A · 蓝白精修', BLUE),
        ('B · 金漆统一', GOLD), ('C · 银灰配套', SILVER),
    ]):
        x = gx + c * (card_w + gap) + card_w // 2
        d.text((x, top), title, font=font(29), fill=color, anchor='ma')

    for r, name in enumerate(ORDER):
        cfg = CFG[name]
        y = top + head_h + r * (card_h + row_gap)
        cy = y + card_h // 2
        d.text((margin + 2, cy - 34), cfg['label'], font=font(31), fill=INK)
        d.text((margin + 2, cy + 12), f"{cfg['w']}×{cfg['h0'] + cfg['shift']}", font=font(20), fill=DIM)

        pics = [
            res[name]['disc'], res[name]['blue'], res[name]['gold'],
            res[name].get('silver'),
        ]
        for c, arr in enumerate(pics):
            x = gx + c * (card_w + gap)
            box = (x, y, x + card_w, y + card_h)
            d.rounded_rectangle(box, radius=20, fill=PANEL)
            if arr is None:
                d.text((x + card_w // 2, cy - 16), '银灰配套', font=font(26), fill=(120, 132, 158, 255), anchor='ma')
                d.text((x + card_w // 2, cy + 22), '仅禁用态', font=font(20), fill=(142, 152, 174, 255), anchor='ma')
            else:
                pic = fit_picture(Image.fromarray(arr, 'RGBA'), card_w, card_h)
                paste_center(board, pic, (x + 10, y + 10, x + card_w - 10, y + card_h - 10))
            d.rounded_rectangle(box, radius=20, outline=BORDER, width=2)

    fy = h - 88
    d.line([margin, fy - 14, w - margin, fy - 14], fill=(42, 52, 78, 255), width=2)
    d.text((margin, fy), 'v31 只改圆盘层并复用 v30 文字层；未替换游戏素材，未修改 data.json，未提交或发布。',
           font=font(21), fill=DIM)
    d.text((margin, fy + 34), '请重点确认圆盘的干净程度、金属细节和底部补全纹理；文字方案可随后单独微调。',
           font=font(21), fill=GOLD)

    p = ROOT / 'starplate_v31_overview.png'
    board.convert('RGB').save(p, optimize=True)
    print('saved', p, board.size, p.stat().st_size)
    return p


def make_mock() -> Path:
    shot_path = ROOT / 'work/starplate3.png'
    shot = Image.open(shot_path).convert('RGB')
    ext = Image.new('RGB', (1200, 726), (255, 255, 255))
    ext.paste(shot, (0, 0))
    arr = np.array(ext)
    arr[585:700, 288:428] = 255
    base = Image.fromarray(arr).convert('RGBA')

    def mock_for(path: Path) -> Image.Image:
        im = Image.open(path).convert('RGBA')
        im = im.resize((round(im.width * 0.88), round(im.height * 0.88)), Image.Resampling.LANCZOS)
        out = base.copy()
        out.alpha_composite(im, (296, 592))
        return out.convert('RGB')

    mocks = [
        ('普通态 · v31 圆盘 + A 蓝白', mock_for(OUT / '3168340070_v31_blue.png')),
        ('普通态 · v31 圆盘 + B 金漆', mock_for(OUT / '3168340070_v31_gold.png')),
        ('禁用态 · v31 圆盘 + C 银灰', mock_for(OUT / '2672359188_v31_silver.png')),
    ]
    crop = (285, 575, 475, 726)
    zoom = 4
    cw, ch = (crop[2] - crop[0]) * zoom, (crop[3] - crop[1]) * zoom
    pad, head, gap = 36, 54, 26
    w = cw + 2 * pad
    h = 118 + len(mocks) * (ch + head + gap) + pad

    board = Image.new('RGB', (w, h), (18, 23, 34))
    d = ImageDraw.Draw(board)
    d.text((pad, 32), '天启星盘 v31 · 实机比例局部模拟', font=font(34), fill=GOLD)
    d.text((pad, 78), '按 v27/v30 相同 0.88× 比例与坐标贴回，检查圆盘与文字在真实 UI 比例下的整体效果。',
           font=font(19), fill=DIM)

    y = 118
    for title, im in mocks:
        d.text((pad, y), title, font=font(24), fill=INK)
        pic = im.crop(crop).resize((cw, ch), Image.Resampling.NEAREST)
        board.paste(pic, (pad, y + head))
        d.rectangle([pad, y + head, pad + cw - 1, y + head + ch - 1], outline=BORDER, width=2)
        y += ch + head + gap

    p = ROOT / 'starplate_v31_mock_zoom.png'
    board.save(p, optimize=True)
    print('saved', p, board.size, p.stat().st_size)
    return p


def verify() -> None:
    previews = [
        ROOT / 'starplate_v31_disc.png',
        ROOT / 'starplate_v31_disc_zoom.png',
        ROOT / 'starplate_v31_overview.png',
        ROOT / 'starplate_v31_mock_zoom.png',
    ]
    for p in previews:
        with Image.open(p) as im:
            im.verify()
        with Image.open(p) as im:
            print('verify', p.name, im.size, p.stat().st_size)

    for name in ORDER:
        for suffix in ['v31_disc.png', 'v31_disc.webp', 'v31_blue.png', 'v31_blue.webp',
                       'v31_gold.png', 'v31_gold.webp']:
            p = OUT / f'{name}_{suffix}'
            if not p.exists() or p.stat().st_size == 0:
                raise RuntimeError(f'missing {p}')
    for suffix in ['v31_silver.png', 'v31_silver.webp']:
        p = OUT / f'{DISABLED}_{suffix}'
        if not p.exists() or p.stat().st_size == 0:
            raise RuntimeError(f'missing {p}')


def main() -> None:
    result = build_all()
    make_disc_proof(result)
    make_zoom_proof(result)
    make_overview(result)
    make_mock()
    verify()
    print('V31_DONE')


if __name__ == '__main__':
    main()
