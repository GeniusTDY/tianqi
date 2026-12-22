#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
天启星盘 v28 预览图生成（只生成预览，不修改游戏目录任何文件）
输出：
  /workspace/starplate_v28_overview.png  三态 × 原始/蓝白/金漆/银灰 方案总览
  /workspace/starplate_v28_layers.png    普通态分层拆解
  /workspace/starplate_v28_mock.png      starplate3 实机位置/比例模拟
"""
import os
from PIL import Image, ImageDraw, ImageFont

V28 = '/workspace/work/starplate_v28'
SRC = '/workspace/work/slim/assets/www/assets/images'
SHOT = '/workspace/work/starplate3.png'
OUT = '/workspace'

FB = '/usr/share/fonts/opentype/noto-cjk-otf/NotoSansCJKsc-Bold.otf'
FR = '/usr/share/fonts/opentype/noto-cjk-otf/NotoSansCJKsc-Regular.otf'

# 配色（深色展示板 + 浅色棋盘格卡片）
BG0 = (17, 22, 34)
BG1 = (27, 34, 52)
INK = (238, 243, 255)
INK_DIM = (158, 170, 196)
INK_FAINT = (110, 122, 150)
CARD_BORDER = (66, 78, 108)
CARD_BG = (244, 246, 251)
CHECK_A = (255, 255, 255)
CHECK_B = (223, 228, 238)
ACCENT_BLUE = (96, 148, 255)
ACCENT_GOLD = (240, 196, 96)
ACCENT_SILVER = (196, 206, 224)


def font(size, bold=True):
    return ImageFont.truetype(FB if bold else FR, size)


def text_size(draw, text, f):
    b = draw.textbbox((0, 0), text, font=f)
    return b[2] - b[0], b[3] - b[1]


def draw_text(draw, xy, text, f, fill, anchor='la'):
    draw.text(xy, text, font=f, fill=fill, anchor=anchor)


def checker(w, h, tile=4):
    """原始分辨率棋盘格（之后随素材一起放大）。"""
    img = Image.new('RGB', (w, h), CHECK_A)
    d = ImageDraw.Draw(img)
    for y in range(0, h, tile):
        for x in range(0, w, tile):
            if (x // tile + y // tile) % 2:
                d.rectangle([x, y, x + tile - 1, y + tile - 1], fill=CHECK_B)
    return img


def asset_card_image(path, k, tile=4):
    """素材先合成到原尺寸棋盘，再 LANCZOS 放大，避免 alpha 边缘黑/白边。"""
    im = Image.open(path).convert('RGBA')
    w, h = im.size
    bg = checker(w, h, tile).convert('RGBA')
    bg.alpha_composite(im)
    return bg.convert('RGB').resize((max(1, round(w * k)), max(1, round(h * k))),
                                    Image.LANCZOS)


def rounded_mask(size, r):
    m = Image.new('L', size, 0)
    d = ImageDraw.Draw(m)
    d.rounded_rectangle([0, 0, size[0] - 1, size[1] - 1], radius=r, fill=255)
    return m


def paste_card(board, cx, cy, cw, ch, asset_path, k, radius=20):
    """在 board(RGB) 上贴一张圆角棋盘卡片，asset 居中。返回卡片 box。"""
    x0, y0 = cx - cw // 2, cy - ch // 2
    x1, y1 = x0 + cw, y0 + ch
    card = Image.new('RGB', (cw, ch), CARD_BG)
    if asset_path and os.path.exists(asset_path):
        pic = asset_card_image(asset_path, k)
        pw, ph = pic.size
        card.paste(pic, ((cw - pw) // 2, (ch - ph) // 2))
    mask = rounded_mask((cw, ch), radius)
    board.paste(card, (x0, y0), mask)
    d = ImageDraw.Draw(board)
    d.rounded_rectangle([x0, y0, x1 - 1, y1 - 1], radius=radius,
                        outline=CARD_BORDER, width=2)
    return x0, y0, x1, y1


def header_block(draw, W, title, sub):
    draw_text(draw, (60, 46), title, font(50), INK)
    draw_text(draw, (62, 112), sub, font(25, False), INK_DIM)
    draw.line([62, 156, W - 62, 156], fill=(48, 58, 84), width=2)


# ---------------------------------------------------------------------------
# 图 1：方案总览
# ---------------------------------------------------------------------------
def make_overview():
    W = 2600
    M = 60
    LW = 176          # 行标签列宽
    G = 26            # 列间距
    COLS = 4
    CW = (W - 2 * M - LW - (COLS - 1) * G) // COLS   # 558
    CH = 556
    K = 3.5
    top = 196
    head_h = 92
    row_gap = 26
    foot_h = 92
    H = top + head_h + 3 * CH + 2 * row_gap + foot_h

    board = Image.new('RGB', (W, H), BG0)
    # 轻微纵向渐变
    grad = Image.new('RGB', (1, H))
    for y in range(H):
        t = y / max(1, H - 1)
        grad.putpixel((0, y), tuple(int(BG0[i] + (BG1[i] - BG0[i]) * t) for i in range(3)))
    board = grad.resize((W, H))
    d = ImageDraw.Draw(board)

    header_block(d, W, '天启星盘 · 文字 / 圆盘分层重建 v28',
                 '文字与罗盘已拆成独立图层，可分别替换；下方统一放大 3.5 倍，便于看清笔画、描边与圆盘修补效果')

    col_titles = [
        ('原始素材', '游戏当前烘焙效果（蓝字 + 白边）', INK),
        ('方案 A · 蓝白精修', '保留原版识别 · 字形更干净锐利', ACCENT_BLUE),
        ('方案 B · 金漆统一', '金漆渐变 + 深棕描边 · 与红金罗盘统一', ACCENT_GOLD),
        ('方案 C · 银灰配套', '银灰渐变 + 深灰描边 · 仅禁用态', ACCENT_SILVER),
    ]
    grid_x0 = M + LW
    for c, (t1, t2, col) in enumerate(col_titles):
        cx = grid_x0 + c * (CW + G) + CW // 2
        draw_text(d, (cx, top + 6), t1, font(31), col, anchor='ma')
        draw_text(d, (cx, top + 50), t2, font(20, False), INK_DIM, anchor='ma')

    rows = [
        ('普通态', '3168340070', '135 × 120',
         f'{SRC}/3168340070.webp',
         f'{V28}/3168340070_v28_blue.png',
         f'{V28}/3168340070_v28_gold.png', None),
        ('悬停 / 按下', '1666869563', '147 × 133',
         f'{SRC}/1666869563.webp',
         f'{V28}/1666869563_v28_blue.png',
         f'{V28}/1666869563_v28_gold.png', None),
        ('禁用态', '2672359188', '135 × 120',
         f'{SRC}/2672359188.webp',
         f'{V28}/2672359188_v28_blue.png',
         f'{V28}/2672359188_v28_gold.png',
         f'{V28}/2672359188_v28_silver.png'),
    ]

    y = top + head_h
    for name, _id, size, orig, blue, gold, silver in rows:
        cy = y + CH // 2
        # 行标签
        draw_text(d, (M + 6, cy - 34), name, font(33), INK)
        draw_text(d, (M + 6, cy + 10), size, font(21, False), INK_FAINT)
        draw_text(d, (M + 6, cy + 40), '源帧尺寸', font(18, False), INK_FAINT)

        paths = [orig, blue, gold, silver]
        for c, p in enumerate(paths):
            cx = grid_x0 + c * (CW + G) + CW // 2
            if p is None:
                x0, y0, x1, y1 = cx - CW // 2, cy - CH // 2, cx + CW // 2, cy + CH // 2
                d.rounded_rectangle([x0, y0, x1 - 1, y1 - 1], radius=20,
                                    outline=(58, 68, 96), width=2)
                # 虚线感：中间放说明
                draw_text(d, (cx, cy - 18), '银灰配套', font(27), INK_FAINT, anchor='ma')
                draw_text(d, (cx, cy + 22), '仅用于禁用态行', font(21, False),
                          INK_FAINT, anchor='ma')
            else:
                paste_card(board, cx, cy, CW, CH, p, K)
        y += CH + row_gap

    fy = H - foot_h + 18
    d = ImageDraw.Draw(board)
    d.line([62, fy - 14, W - 62, fy - 14], fill=(40, 49, 72), width=1)
    draw_text(d, (62, fy),
              '说明：v28 为重建设计预览，非游戏内实际分辨率；提案画布 135×125 / 147×139（为重绘大字预留高度），'
              '原始三帧与 data.json 均未改动。',
              font(21, False), INK_DIM)
    draw_text(d, (62, fy + 34),
              '推荐：想保留原版识别选 A 蓝白精修；想更精致、与红金罗盘统一优先看 B 金漆统一；禁用态建议 C 银灰配套。',
              font(21, False), ACCENT_GOLD)

    p = f'{OUT}/starplate_v28_overview.png'
    board.save(p, optimize=True)
    print('saved', p, board.size)


# ---------------------------------------------------------------------------
# 图 2：分层拆解
# ---------------------------------------------------------------------------
def make_layers():
    W = 2680
    M = 60
    G = 24
    COLS = 4
    CW = (W - 2 * M - (COLS - 1) * G) // COLS
    K = 4.0
    head_top = 196
    card_top = 272
    card_h = 600
    bar_top = card_top + card_h + 28
    bar_h = 104
    H = bar_top + bar_h + 30

    board = Image.new('RGB', (W, H), BG0)
    grad = Image.new('RGB', (1, H))
    for yy in range(H):
        t = yy / max(1, H - 1)
        grad.putpixel((0, yy), tuple(int(BG0[i] + (BG1[i] - BG0[i]) * t) for i in range(3)))
    board = grad.resize((W, H))
    d = ImageDraw.Draw(board)

    header_block(d, W, '分层拆解：圆盘与文字分开处理（普通态 3168340070）',
                 '每层都是同尺寸透明 PNG，可独立替换、独立调样式；合成稿 = 圆盘层 + 任一文字层')

    cards = [
        ('① 圆盘层', '移除烘焙文字后，按环向材质补色修复',
         f'{V28}/3168340070_disc.png', ACCENT),
        ('② 原文字抽层', '从原始 WebP 分离；上沿夹带少量罗盘杂边',
         f'{V28}/3168340070_text_original.png', INK_DIM),
        ('③ 重绘文字层 · 蓝白', '蓝色纵向渐变 + 白色外描边',
         f'{V28}/3168340070_text_blue.png', ACCENT_BLUE),
        ('④ 重绘文字层 · 金漆', '金漆渐变 + 深棕描边 + 奶油色分离边',
         f'{V28}/3168340070_text_gold.png', ACCENT_GOLD),
    ]
    for c, (t1, t2, path, col) in enumerate(cards):
        cx = M + CW // 2 + c * (CW + G)
        # 标题
        draw_text(d, (cx, head_top + 2), t1, font(29), col, anchor='ma')
        # 副标题
        draw_text(d, (cx, head_top + 46), t2, font(19, False), INK_DIM, anchor='ma')
        paste_card(board, cx, card_top + card_h // 2, CW, card_h, path, K)

    # 底部合成公式条（与卡片保留 28px 间距，不重叠）
    x0, x1 = 60, W - 60
    d.rounded_rectangle([x0, bar_top, x1, bar_top + bar_h], radius=18,
                        fill=(24, 31, 48), outline=CARD_BORDER, width=2)
    draw_text(d, (x0 + 34, bar_top + 18),
              '合成关系：① 圆盘层   ＋   ③ 蓝白文字层  /  ④ 金漆文字层  （禁用态另有 ⑤ 银灰文字层）   ＝   最终按钮',
              font(26), INK)
    draw_text(d, (x0 + 34, bar_top + 58),
              '如实说明：圆盘底部 6 点内圈仍有一小块棕黄修补痕迹，正常合成后基本被文字遮挡；选定方向后可继续精修圆盘像素。',
              font(20, False), INK_DIM)

    p = f'{OUT}/starplate_v28_layers.png'
    board.save(p, optimize=True)
    print('saved', p, board.size)


# ---------------------------------------------------------------------------
# 图 0：普通态三方案大尺寸主对比（首选发送图）
# ---------------------------------------------------------------------------
def make_hero():
    W = 2520
    M = 60
    G = 30
    CW = (W - 2 * M - 2 * G) // 3
    K = 5.6
    head_top = 196
    card_top = 306
    card_h = 760
    foot_top = card_top + card_h + 30
    H = foot_top + 118

    board = Image.new('RGB', (W, H), BG0)
    grad = Image.new('RGB', (1, H))
    for yy in range(H):
        t = yy / max(1, H - 1)
        grad.putpixel((0, yy), tuple(int(BG0[i] + (BG1[i] - BG0[i]) * t) for i in range(3)))
    board = grad.resize((W, H))
    d = ImageDraw.Draw(board)

    header_block(d, W, '天启星盘 · 普通态三方案放大对比（v28 重建）',
                 '同一罗盘底图、同一“天启星盘”四字，只改变文字层样式；圆盘与文字已分离，选定后可直接替换对应图层')

    cols = [
        ('原始素材', '游戏当前效果 · 蓝字白边（烘焙在整图里）', INK,
         f'{SRC}/3168340070.webp'),
        ('方案 A · 蓝白精修', '保留原版识别 · 字形更饱满、描边更干净', ACCENT_BLUE,
         f'{V28}/3168340070_v28_blue.png'),
        ('方案 B · 金漆统一', '金漆渐变 + 深棕描边 · 与红金罗盘更统一', ACCENT_GOLD,
         f'{V28}/3168340070_v28_gold.png'),
    ]
    for c, (t1, t2, col, path) in enumerate(cols):
        cx = M + CW // 2 + c * (CW + G)
        draw_text(d, (cx, head_top + 2), t1, font(34), col, anchor='ma')
        draw_text(d, (cx, head_top + 52), t2, font(22, False), INK_DIM, anchor='ma')
        paste_card(board, cx, card_top + card_h // 2, CW, card_h, path, K, radius=24)

    d.line([62, foot_top + 8, W - 62, foot_top + 8], fill=(40, 49, 72), width=1)
    draw_text(d, (62, foot_top + 26),
              '怎么选：A 与现行版本一脉相承，改动最稳；B 视觉更华丽，和红金罗盘材质呼应最强；禁用态（灰盘）另配了银灰方案，见总览图。',
              font(24), INK)
    draw_text(d, (62, foot_top + 68),
              '当前仅生成预览与独立图层，未替换游戏素材、未改 data.json；你确认方向后我再做最终像素精修、三帧导出与实机部署。',
              font(22, False), INK_DIM)

    p = f'{OUT}/starplate_v28_hero.png'
    board.save(p, optimize=True)
    print('saved', p, board.size)


ACCENT = (120, 220, 170)


# ---------------------------------------------------------------------------
# 图 3：实机比例模拟（基于 starplate3.png）
# ---------------------------------------------------------------------------
def make_mock():
    base = Image.open(SHOT).convert('RGB')
    # 向下补白到 724，露出完整新稿（v28 高度 125，0.88 缩放后底部约到 702）
    canvas = Image.new('RGB', (1200, 724), (255, 255, 255))
    canvas.paste(base, (0, 0))

    OX, OY, S = 296, 592, 0.88
    ERASE = (286, 584, 430, 704)
    CROP = (245, 548, 475, 724)
    ZOOM = 2.6

    # 卡 1：原始截图裁剪（擦除前）
    orig_crop = canvas.crop(CROP)

    # 擦除旧按钮（该区域底色为纯白）
    erased = canvas.copy()
    ed = ImageDraw.Draw(erased)
    ed.rectangle(ERASE, fill=(255, 255, 255))

    variants = [
        ('当前线上截图', None, INK_DIM),
        ('v28 · 蓝白精修', f'{V28}/2672359188_v28_blue.png', ACCENT_BLUE),
        ('v28 · 银灰配套', f'{V28}/2672359188_v28_silver.png', ACCENT_SILVER),
        ('v28 · 金漆统一', f'{V28}/2672359188_v28_gold.png', ACCENT_GOLD),
    ]
    crops = [orig_crop]
    for _name, path, _col in variants[1:]:
        frame = erased.copy()
        asset = Image.open(path).convert('RGBA')
        a = asset.resize((round(asset.width * S), round(asset.height * S)),
                         Image.LANCZOS)
        frame_rgba = frame.convert('RGBA')
        frame_rgba.alpha_composite(a, (OX, OY))
        frame = frame_rgba.convert('RGB')
        crops.append(frame.crop(CROP))

    cw0, ch0 = CROP[2] - CROP[0], CROP[3] - CROP[1]
    cw, ch = round(cw0 * ZOOM), round(ch0 * ZOOM)

    W = 2600
    M = 60
    G = 26
    CW = (W - 2 * M - 3 * G) // 4
    img_h = ch
    top = 196
    label_h = 58
    H = top + label_h + img_h + 150

    board = Image.new('RGB', (W, H), BG0)
    grad = Image.new('RGB', (1, H))
    for yy in range(H):
        t = yy / max(1, H - 1)
        grad.putpixel((0, yy), tuple(int(BG0[i] + (BG1[i] - BG0[i]) * t) for i in range(3)))
    board = grad.resize((W, H))
    d = ImageDraw.Draw(board)

    header_block(d, W, '实机位置 / 比例模拟（取自 starplate3.png 底部截图）',
                 '按钮按 data.json 中的 0.88 缩放贴回原坐标，裁剪区再放大 2.6 倍；仅为模拟图，未改动截图与游戏文件')

    for i, ((name, _p, col), crop) in enumerate(zip(variants, crops)):
        cx = M + CW // 2 + i * (CW + G)
        draw_text(d, (cx, top + 2), name, font(28), col, anchor='ma')
        pic = crop.resize((cw, ch), Image.LANCZOS)
        px = cx - cw // 2
        py = top + label_h
        # 卡片底 + 圆角
        card = Image.new('RGB', (cw + 20, ch + 20), CARD_BG)
        mask = rounded_mask(card.size, 18)
        board.paste(card, (px - 10, py - 10), mask)
        board.paste(pic, (px, py))
        d.rounded_rectangle([px - 10, py - 10, px + cw + 9, py + ch + 9],
                            radius=18, outline=CARD_BORDER, width=2)

    ny = top + label_h + img_h + 34
    d.line([62, ny - 12, W - 62, ny - 12], fill=(40, 49, 72), width=1)
    draw_text(d, (62, ny + 4),
              '左 1 为截图中真实的禁用态（灰盘 + 蓝字）；其余为擦除旧按钮后贴入 v28 禁用帧。'
              '蓝白与原版识别一致，银灰与灰盘最统一，金漆为跨状态统一风格的尝试。',
              font(21, False), INK_DIM)
    draw_text(d, (62, ny + 40),
              '注意：截图本身底边裁切了按钮，模拟稿向下补白 24px 以显示完整新字稿；实际游戏内按钮高度以 data.json 为准。',
              font(21, False), INK_FAINT)

    p = f'{OUT}/starplate_v28_mock.png'
    board.save(p, optimize=True)
    print('saved', p, board.size)


if __name__ == '__main__':
    make_hero()
    make_overview()
    make_layers()
    make_mock()
    print('ALL_PREVIEWS_DONE')
