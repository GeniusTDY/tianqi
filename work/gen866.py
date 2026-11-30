import os
import numpy as np
from PIL import Image

OUT = '/workspace/work/rev866/assets/www/assets/images'
os.makedirs(OUT, exist_ok=True)


def content_bbox(im, thr=4):
    a = np.array(im)[:, :, 3]
    ys, xs = np.where(a > thr)
    return xs.min(), ys.min(), xs.max() + 1, ys.max() + 1


def fit_into(src_path, box_w, box_h, scale, anchor='center', out_path=None,
             anchor_y=None):
    im = Image.open(src_path).convert('RGBA')
    x0, y0, x1, y1 = content_bbox(im)
    content = im.crop((x0, y0, x1, y1))
    tw = max(1, int(round(content.width * scale)))
    th = max(1, int(round(content.height * scale)))
    content = content.resize((tw, th), Image.LANCZOS)

    canvas = Image.new('RGBA', (box_w, box_h), (0, 0, 0, 0))
    px = int(round((box_w - tw) / 2))
    if anchor_y is not None:
        py = int(round(anchor_y))
    else:
        py = int(round((box_h - th) / 2))
    canvas.alpha_composite(content, (px, py))
    if out_path:
        canvas.save(out_path, format='WEBP', lossless=True, quality=100, method=6)
    print(f'{src_path} content={content.width}x{content.height} scale={scale:.4f} '
          f'-> paste=({px},{py}) out={canvas.size} file={out_path}')
    return canvas


# 静态：背包_top_g-12.png(180x190)，内容 85x105
# 目标 78x85，图标宽度对齐当前 APK（内容宽 59）
static = fit_into('/workspace/work/背包_top_g-12.png', 78, 85,
                  59 / 85.0, out_path=f'{OUT}/288535618.webp')

# 按压：按下_合成_up8.png(140x138)，青色底板宽 123
# 目标 97x97，底板宽度对齐当前 APK 的 83px，底板底边对齐 y=82
pressed = fit_into('/workspace/work/按下_合成_up8.png', 97, 97,
                   83 / 123.0, anchor_y=82 - 117 * (83 / 123.0),
                   out_path=f'{OUT}/1266381458.webp')

# 预览：白底 + 深底，4x
def preview(im, out, bg, sc=4):
    b = Image.new('RGBA', im.size, bg)
    b.alpha_composite(im)
    b = b.resize((im.width * sc, im.height * sc), Image.NEAREST)
    b.convert('RGB').save(out)

preview(static, '/workspace/work/view866_static.png', (255, 255, 255, 255))
preview(pressed, '/workspace/work/view866_pressed.png', (255, 255, 255, 255))
preview(static, '/workspace/work/view866_static_dark.png', (38, 52, 70, 255))
preview(pressed, '/workspace/work/view866_pressed_dark.png', (38, 52, 70, 255))
