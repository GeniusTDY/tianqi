#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v29 字体校准：用与原版蓝色核心掩码的 IoU 客观挑选字体/加粗量，并量白边厚度。"""
import sys, importlib.util
import numpy as np
from PIL import Image, ImageDraw, ImageFont
import cv2

spec = importlib.util.spec_from_file_location('b', '/workspace/work/starplate_v29/build_v29.py')
b = importlib.util.module_from_spec(spec)
spec.loader.exec_module(b)

TEXT = '天启星盘'
SS = 8

FONTS = [
    ('FZCuYuan', '/workspace/work/slim/assets/www/assets/fonts/c958cdf4.ttf', None),
    ('PangMen', '/workspace/work/slim/assets/www/assets/fonts/da8be5f7.ttf', None),
    ('NotoBold', '/usr/share/fonts/opentype/noto-cjk-otf/NotoSansCJKsc-Bold.otf', None),
    ('NotoBlack-ttc', '/usr/share/fonts/opentype/noto/NotoSansCJK-Black.ttc', 'SC'),
]


def load_font(path, size, want_sc=None):
    if want_sc is None:
        return ImageFont.truetype(path, size)
    for idx in range(10):
        try:
            f = ImageFont.truetype(path, size, index=idx)
        except Exception:
            break
        try:
            family = f.getname()[0]
        except Exception:
            family = ''
        if want_sc.lower() in family.lower():
            return f
    return ImageFont.truetype(path, size)


def render_mask(path, want_sc, size_final, emb_final):
    S = max(8, int(round(size_final * SS)))
    f = load_font(path, S, want_sc)
    sw = int(round(emb_final * SS))
    img = Image.new('L', (1600 * SS // 4, 220 * SS), 0)
    d = ImageDraw.Draw(img)
    d.text((20 * SS, 10 * SS), TEXT, font=f, fill=255,
           stroke_width=sw, stroke_fill=255)
    a = np.array(img)
    ys, xs = np.where(a > 40)
    if len(xs) == 0:
        return None
    crop = img.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))
    w, h = crop.size
    crop = crop.resize((max(1, round(w / SS)), max(1, round(h / SS))), Image.LANCZOS)
    return (np.array(crop) > 110).astype(np.uint8)


def place_iou(cand, target_full, tx0, ty0, tw, th, cx, cy, dx, dy):
    c = cv2.resize(cand, (tw, th), interpolation=cv2.INTER_NEAREST)
    canvas = np.zeros_like(target_full)
    h, w = c.shape
    x0 = int(round(cx - w / 2)) + dx
    y0 = int(round(cy - h / 2)) + dy
    # 贴到全尺寸画布（target_full 即原帧尺寸）
    H, W = target_full.shape
    sx0, sy0 = max(0, -x0), max(0, -y0)
    dx0, dy0 = max(0, x0), max(0, y0)
    cw = min(w - sx0, W - dx0)
    ch = min(h - sy0, H - dy0)
    if cw <= 0 or ch <= 0:
        return 0.0
    canvas[dy0:dy0 + ch, dx0:dx0 + cw] = c[sy0:sy0 + ch, sx0:sx0 + cw]
    inter = (canvas & target_full).sum()
    union = (canvas | target_full).sum()
    return inter / max(1, union)


def main():
    rows = []
    for name in ['3168340070', '1666869563']:
        arr = np.array(Image.open(f'{b.SRC}/{name}.webp').convert('RGBA'))
        mask, blue = b.build_mask(arr)
        H, W = blue.shape
        ys, xs = np.where(blue)
        bx0, bx1, by0, by1 = xs.min(), xs.max(), ys.min(), ys.max()
        tw, th = bx1 - bx0 + 1, by1 - by0 + 1
        cx, cy = (bx0 + bx1) / 2, (by0 + by1) / 2
        print(f'\n=== {name} canvas {W}x{H} blue bbox w={tw} h={th} ===')
        # 白边厚度：白边像素到 blue 的距离
        dist = cv2.distanceTransform((~blue).astype(np.uint8), cv2.DIST_L2, 5)
        ring = mask & ~blue
        dv = dist[ring]
        print(f'white-ring thickness: median={np.median(dv):.2f} p75={np.percentile(dv,75):.2f} '
              f'p90={np.percentile(dv,90):.2f}')

        for fname, path, sc in FONTS:
            # 先求宽度≈tw 的基准字号
            base = 24
            for sz in range(12, 80):
                f = load_font(path, sz * SS, sc)
                adv = f.getlength(TEXT) / SS
                if adv >= tw:
                    base = sz
                    break
            for scale in (0.94, 0.98, 1.0, 1.04):
                sz = base * scale
                for emb in (0.0, 0.8, 1.6, 2.4):
                    cand = render_mask(path, sc, sz, emb)
                    if cand is None:
                        continue
                    ch, cw = cand.shape
                    # 目标高宽按候选自身比例，约束到 tw 宽附近
                    best = (0, None)
                    for ttw in range(tw - 4, tw + 5, 2):
                        tth = max(8, round(ch * ttw / cw))
                        for dx in (-1, 0, 1):
                            for dy in (-1, 0, 1):
                                iou = place_iou(cand, blue, bx0, by0, ttw, tth,
                                                cx, cy, dx, dy)
                                if iou > best[0]:
                                    best = (iou, (ttw, tth, dx, dy))
                    rows.append((name, fname, round(sz, 1), emb, best[0], best[1],
                                round(cand.mean(), 3)))
                    print(f'{fname:14s} sz={sz:5.1f} emb={emb:.1f} IoU={best[0]:.3f} '
                          f'fit={best[1]} density={cand.mean():.3f}')
    rows.sort(key=lambda r: -r[4])
    print('\n===== TOP 12 by IoU =====')
    for r in rows[:12]:
        print(r)


if __name__ == '__main__':
    main()
