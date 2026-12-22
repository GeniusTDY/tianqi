#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v27：把罗盘圆盘与“天启星盘”标题拆成独立图层。

输出内容：
1. 无文字罗盘层：沿用 v10 结构重建 + v26 逐像素材质校准；
2. 独立原标题层：从原始 WebP 抽出的蓝字白边像素，只做下移；
3. 重绘标题层：蓝白精修版、金漆统一版，禁用帧额外提供银灰版；
4. 每层均导出 PNG 与无损 WebP，WebP 使用 exact=True 防止透明 RGB 被归一化。

本脚本只写入 /workspace/work/starplate_v27，不替换游戏目录中的正式素材。
"""
import os
import sys
import shutil
import numpy as np
from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, '/tmp/star_edit')
import build_v10 as B
import build_v26 as V26

OUT = '/workspace/work/starplate_v27'
os.makedirs(OUT, exist_ok=True)

TEXT = '天启星盘'
FONT_PATH = '/usr/share/fonts/opentype/noto-cjk-otf/NotoSansCJKsc-Bold.otf'
SS = 8  # 超采样倍数，缩小后保留较干净的描边与渐变

NAMES = ['3168340070', '1666869563', '2672359188']
DISABLED = '2672359188'

# 颜色均为 RGB
BLUE_STOPS = [
    (0.00, (42, 102, 255)),
    (0.42, (17, 66, 244)),
    (0.74, (8, 45, 218)),
    (1.00, (3, 26, 174)),
]
GOLD_STOPS = [
    (0.00, (255, 246, 190)),
    (0.24, (250, 214, 105)),
    (0.58, (220, 153, 38)),
    (0.82, (174, 105, 22)),
    (1.00, (116, 67, 13)),
]
SILVER_STOPS = [
    (0.00, (255, 255, 255)),
    (0.38, (232, 236, 242)),
    (0.72, (184, 193, 205)),
    (1.00, (126, 137, 153)),
]


def save_bundle(arr, stem):
    """保存 PNG + 无损 WebP，并立即回读校验。"""
    png_path = os.path.join(OUT, stem + '.png')
    webp_path = os.path.join(OUT, stem + '.webp')
    Image.fromarray(arr, 'RGBA').save(png_path)
    Image.fromarray(arr, 'RGBA').save(
        webp_path, format='WEBP', lossless=True, quality=100,
        method=6, exact=True)
    back = np.array(Image.open(webp_path).convert('RGBA'))
    if back.shape != arr.shape or not np.array_equal(back, arr):
        diff = int(np.any(back != arr, axis=2).sum()) if back.shape == arr.shape else -1
        raise RuntimeError(f'WebP 回读不一致: {stem}, diff={diff}')
    return png_path, webp_path


def alpha_over_full(dst, layer):
    """与 build_v10 完全相同的逐像素 over 公式，用于原版分层往返校验。"""
    out = dst.copy()
    ys, xs = np.where(layer[..., 3] > 0)
    for y, x in zip(ys, xs):
        out[y, x] = B.over_px(layer[y, x], out[y, x])
    return out


def gradient_array(width, height, stops):
    ys = np.linspace(0.0, 1.0, height, dtype=np.float32)
    pos = np.array([p for p, _ in stops], dtype=np.float32)
    colors = np.array([c for _, c in stops], dtype=np.float32)
    grad = np.empty((height, width, 3), dtype=np.uint8)
    for c in range(3):
        col = np.interp(ys, pos, colors[:, c])
        grad[..., c] = np.repeat(np.clip(col, 0, 255).astype(np.uint8)[:, None], width, axis=1)
    return grad


def color_mask(mask, rgb):
    h, w = mask.shape
    arr = np.zeros((h, w, 4), dtype=np.uint8)
    arr[..., 0] = rgb[0]
    arr[..., 1] = rgb[1]
    arr[..., 2] = rgb[2]
    arr[..., 3] = mask
    return arr


def fit_font(draw, target_w, target_h, stroke_s):
    """在超采样画布中选择尽量填满目标字框的字号。"""
    best = None
    for size in range(10 * SS, 76 * SS + 1, 2):
        font = ImageFont.truetype(FONT_PATH, size)
        box = draw.textbbox((0, 0), TEXT, font=font, stroke_width=stroke_s)
        w = box[2] - box[0]
        h = box[3] - box[1]
        if w <= target_w and h <= target_h:
            best = (size, font, box)
        else:
            # 字号单调增大；一旦超出，后面的也不必继续。
            if best is not None:
                break
    if best is None:
        raise RuntimeError('无法在目标字框内渲染标题')
    return best


def render_text_layer(canvas_h, canvas_w, box, style):
    """在完整画布上渲染独立重绘文字层。

    box 为最终像素坐标 [x0, y0, x1, y1)，由原标题外框下移并内缩 1px 得到。
    """
    x0, y0, x1, y1 = box
    bw, bh = x1 - x0, y1 - y0
    tw, th = bw * SS, bh * SS
    scale = bh / 39.0

    if style == 'blue':
        outer_w = 3.05 * scale
        outer_color = (249, 252, 255)
        mid_w = 0.0
        mid_color = None
        stops = BLUE_STOPS
    elif style == 'gold':
        outer_w = 4.15 * scale       # 外侧奶油金分离边
        outer_color = (255, 244, 202)
        mid_w = 2.35 * scale         # 深棕描边
        mid_color = (83, 47, 12)
        stops = GOLD_STOPS
    elif style == 'silver':
        outer_w = 4.05 * scale
        outer_color = (247, 250, 255)
        mid_w = 2.30 * scale
        mid_color = (78, 87, 101)
        stops = SILVER_STOPS
    else:
        raise ValueError(style)

    probe = Image.new('L', (16, 16), 0)
    pd = ImageDraw.Draw(probe)
    outer_s = int(round(outer_w * SS))
    _size, font, fbox = fit_font(pd, tw, th, outer_s)

    pad = outer_s + 24 * SS
    tmp_w = (fbox[2] - fbox[0]) + pad * 2
    tmp_h = (fbox[3] - fbox[1]) + pad * 2
    origin = (pad - fbox[0], pad - fbox[1])

    def make_mask(stroke_final):
        sw = int(round(stroke_final * SS))
        im = Image.new('L', (tmp_w, tmp_h), 0)
        d = ImageDraw.Draw(im)
        d.text(origin, TEXT, font=font, fill=255,
               stroke_width=sw, stroke_fill=255)
        return im

    outer_img = make_mask(outer_w)
    crop = outer_img.getbbox()
    if crop is None:
        raise RuntimeError('标题外描边掩码为空')

    def normalized(mask_img):
        return np.array(
            mask_img.crop(crop).resize((tw, th), Image.LANCZOS),
            dtype=np.uint8)

    outer_a = normalized(outer_img)
    inner_a = normalized(make_mask(0.0))

    sheet = Image.new('RGBA', (tw, th), (0, 0, 0, 0))
    sheet.alpha_composite(Image.fromarray(color_mask(outer_a, outer_color), 'RGBA'))
    if mid_w > 0:
        mid_a = normalized(make_mask(mid_w))
        sheet.alpha_composite(Image.fromarray(color_mask(mid_a, mid_color), 'RGBA'))

    grad = gradient_array(tw, th, stops)
    fill = np.zeros((th, tw, 4), dtype=np.uint8)
    fill[..., :3] = grad
    fill[..., 3] = inner_a
    sheet.alpha_composite(Image.fromarray(fill, 'RGBA'))

    patch = sheet.resize((bw, bh), Image.LANCZOS)
    layer = Image.new('RGBA', (canvas_w, canvas_h), (0, 0, 0, 0))
    layer.alpha_composite(patch, (x0, y0))
    return np.array(layer, dtype=np.uint8)


def title_target_box(text_layer, k):
    """对齐原标题完整外框并应用下移；不额外缩小，避免实机比例下文字变轻。"""
    ys, xs = np.where(text_layer[..., 3] > 0)
    if len(ys) == 0:
        raise RuntimeError('原标题层为空')
    x0 = int(xs.min())
    x1 = int(xs.max()) + 1
    y0 = int(ys.min()) + k
    y1 = int(ys.max()) + 1 + k
    return x0, y0, x1, y1


def strong_blue_count(arr, y0):
    r, g, b, a = [arr[..., i].astype(int) for i in range(4)]
    m = ((a > 128) & (b > 180) & (b - r > 75) & (b - g > 45) & (r < 175))
    m[:y0, :] = False
    return int(m.sum())


def main():
    built = {}
    m_normal = None

    # 1) v10：生成补洞 comp、原文字层和对齐矩阵。
    # 注意：只有禁用帧复用普通帧的对齐矩阵；悬停帧尺寸不同，必须独立 SIFT。
    for name in NAMES:
        gray = name == DISABLED
        override = m_normal if name == DISABLED else None
        canvas10, text0, mat, comp0 = B.build_one(
            name, gray=gray, M_override=override)
        if name == '3168340070':
            m_normal = mat
        built[name] = {
            'canvas10': canvas10,
            'text0': text0,
            'comp0': comp0,
            'k': B.SHIFT[name],
        }

    # 2) 直接以用户已目检过的 /workspace/work/starplate_v26 定稿为校准来源，
    #    避免重新运行 KMeans 带来的随机/版本漂移；将非文字校准迁回 comp 层。
    for name in NAMES:
        info = built[name]
        k = info['k']
        canvas10 = info['canvas10']
        out26 = np.array(Image.open(
            f'/workspace/work/starplate_v26/{name}_v26.png').convert('RGBA'))
        keep, keep2 = B.build_masks(B.load(f'{B.BACKUP}{name}.webp'))
        text_new, _text_dil = V26.shifted_text_mask(
            B.load(f'{B.BACKUP}{name}.webp').shape, keep2, k)
        h, w = out26.shape[:2]
        h0, w0 = info['comp0'].shape[:2]
        if (h, w) != (h0 + k, w0):
            raise RuntimeError(f'{name}: 尺寸异常 {(h, w)} vs {(h0 + k, w0)}')
        if canvas10.shape != out26.shape:
            raise RuntimeError(f'{name}: v10/v26 画布尺寸不一致')

        changed = np.any(out26 != canvas10, axis=2)
        yy = np.broadcast_to(np.arange(h)[:, None], (h, w))
        outside_disc = changed & (yy >= h0)
        in_title = changed & text_new
        if outside_disc.any():
            raise RuntimeError(f'{name}: v26 校准越出原始圆盘高度')
        if in_title.any():
            raise RuntimeError(f'{name}: v26 校准进入了新标题掩码')

        comp_cal = info['comp0'].copy()
        changed0 = changed[:h0]
        comp_cal[changed0] = out26[:h0][changed0]

        disc = np.zeros((h, w, 4), dtype=np.uint8)
        disc[:h0] = comp_cal

        text_orig = np.zeros((h, w, 4), dtype=np.uint8)
        text_orig[k:k + h0] = info['text0']

        composite_orig = alpha_over_full(disc, text_orig)
        if not np.array_equal(composite_orig, out26):
            diff = int(np.any(composite_orig != out26, axis=2).sum())
            raise RuntimeError(f'{name}: 原版分层往返与 v26 不一致，差异 {diff} px')

        box = title_target_box(info['text0'], k)
        blue_layer = render_text_layer(h, w, box, 'blue')
        gold_layer = render_text_layer(h, w, box, 'gold')

        blue_comp = Image.alpha_composite(
            Image.fromarray(disc, 'RGBA'),
            Image.fromarray(blue_layer, 'RGBA'))
        gold_comp = Image.alpha_composite(
            Image.fromarray(disc, 'RGBA'),
            Image.fromarray(gold_layer, 'RGBA'))

        outputs = [
            (disc, f'{name}_disc'),
            (text_orig, f'{name}_text_original'),
            (composite_orig, f'{name}_v27_original_split'),
            (blue_layer, f'{name}_text_blue'),
            (np.array(blue_comp, dtype=np.uint8), f'{name}_v27_blue'),
            (gold_layer, f'{name}_text_gold'),
            (np.array(gold_comp, dtype=np.uint8), f'{name}_v27_gold'),
        ]

        if name == DISABLED:
            silver_layer = render_text_layer(h, w, box, 'silver')
            silver_comp = Image.alpha_composite(
                Image.fromarray(disc, 'RGBA'),
                Image.fromarray(silver_layer, 'RGBA'))
            outputs.extend([
                (silver_layer, f'{name}_text_silver'),
                (np.array(silver_comp, dtype=np.uint8), f'{name}_v27_silver'),
            ])

        for arr, stem in outputs:
            save_bundle(arr, stem)

        orig = B.load(f'{B.BACKUP}{name}.webp')
        keep, keep2 = B.build_masks(orig)
        title_y0 = int(np.where(keep2.any(axis=1))[0].min())
        blue_before = strong_blue_count(orig, title_y0)
        blue_after = strong_blue_count(disc[:h0], title_y0)
        print(f'[v27] {name}: box={box}, size={w}x{h}, '
              f'v26_changes={int(changed.sum())}, '
              f'blue_core {blue_before}->{blue_after}, '
              f'disc_bytes={os.path.getsize(os.path.join(OUT, name + "_disc.webp"))}')

    # 持久化本轮使用的全部核心脚本。
    shutil.copy(B.__file__, os.path.join(OUT, 'build_v10.py'))
    shutil.copy(V26.__file__, os.path.join(OUT, 'build_v26.py'))
    self_path = os.path.abspath(__file__)
    if os.path.abspath(os.path.join(OUT, 'build_v27.py')) != self_path:
        shutil.copy(self_path, os.path.join(OUT, 'build_v27.py'))
    print('[v27] done ->', OUT)


if __name__ == '__main__':
    main()
