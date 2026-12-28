#!/usr/bin/env python3
# v3.11.918: 4 只龙魂亚比「背包/仓库预览小图」（<宠>亚比球展示）原来用的是龙魂六龙头像图集里的
# 69x69 大头头像格，和旧亚比全身小图（约 70~95 x 78~89）不一致。
# 改为用官方正面站立立绘（<宠>_2 站立第 0 帧）裁出内容后等比缩成 ~84px 高的全身小图。
import json, os, random, sys
from PIL import Image

BASE = '/workspace/work/v891/data_917.json'
OUT = '/workspace/work/v891/data_918.json'
WWW = '/workspace/work/slim/assets/www'
PETS = ['龙·炎王', '龙·圣羽凌风', '龙·帝卡', '龙·冰罗皇']
TARGET_H = 84
MAX_W = 95


def get_obj(p3, nm):
    r = [x for x in p3 if isinstance(x, list) and len(x) > 1 and x[0] == nm]
    assert len(r) == 1, (nm, len(r))
    return r[0]


def old_tile(WWW, fr):
    im = Image.open(os.path.join(WWW, fr[0])).convert('RGBA')
    return im.crop((fr[2], fr[3], fr[2] + fr[4], fr[3] + fr[5]))


def make_mini(src_frame):
    im = old_tile(WWW, src_frame)
    bb = im.getbbox()
    assert bb, 'empty standing frame'
    content = im.crop(bb)
    s = TARGET_H / content.height
    w = max(1, round(content.width * s))
    h = TARGET_H
    if w > MAX_W:
        s2 = MAX_W / w
        w = MAX_W
        h = max(1, round(h * s2))
    return content.resize((w, h), Image.LANCZOS)


def frame_entry(path, size, w, h, hx=0.5, hy=0.5):
    poly = [-hx, -hy, 1 - hx, -hy, 1 - hx, 1 - hy, -hx, 1 - hy]
    circ = [-hx, -hy, w, w, h]
    return [path, size, 0, 0, w, h, 1, hx, hy, [], poly, 0, 0, circ]


def unique_name(dirpath):
    while True:
        nm = str(random.randint(100000000, 999999999)) + '.webp'
        if not os.path.exists(os.path.join(dirpath, nm)):
            return nm


def main():
    preview_only = '--preview-only' in sys.argv
    root = json.load(open(BASE, encoding='utf-8'))
    p3 = root['project'][3]
    lib = root['project'][40][6][0][14]
    imgdir = os.path.join(WWW, 'assets/images')
    previews = []
    for pet in PETS:
        o2 = get_obj(p3, pet + '_2')
        stand = [a for a in o2[7] if a[0] == '站立'][0]
        mini = make_mini(stand[7][0])
        w, h = mini.size
        ob = get_obj(p3, pet + '亚比球展示')
        ball_idx = p3.index(ob)
        anim = ob[7][0]
        assert anim[0] == '动画_1' and len(anim[7]) == 1, (pet, anim[0], len(anim[7]))
        old = anim[7][0]
        print(f'{pet}: {old[4]}x{old[5]} ({old[0].split("/")[-1]} {old[2]},{old[3]}) -> {w}x{h}')
        previews.append((pet, mini))
        if preview_only:
            continue
        nm = unique_name(imgdir)
        outp = os.path.join(imgdir, nm)
        mini.save(outp, 'WEBP', quality=90, method=4)
        sz = os.path.getsize(outp)
        anim[7] = [frame_entry('assets/images/' + nm, sz, w, h, 0.5, 0.5)]
        # 更新对象库默认实例宽高（保持热点 0.5/0.5）
        hits = [e for e in lib if isinstance(e, list) and len(e) > 4 and e[1] == ball_idx]
        assert len(hits) == 1, (pet, len(hits))
        e = hits[0]
        old_wh = (e[0][3], e[0][4])
        e[0][3] = w
        e[0][4] = h
        print(f'   lib[{lib.index(e)}] wh {old_wh} -> {(w, h)} hot=({e[0][8]},{e[0][9]})')

    # 预览图：白底 + 蓝底
    if previews:
        cell = 140
        cv = Image.new('RGB', (len(previews) * (cell + 10), 2 * (cell + 20)), (255, 255, 255))
        from PIL import ImageDraw
        d = ImageDraw.Draw(cv)
        for i, (pet, mini) in enumerate(previews):
            for row, bgc in enumerate([(255, 255, 255, 255), (25, 90, 170, 255)]):
                tile = Image.new('RGBA', mini.size, bgc)
                tile.alpha_composite(mini)
                sc = min(cell / tile.width, cell / tile.height)
                tb = tile.convert('RGB').resize((max(1, int(tile.width * sc)), max(1, int(tile.height * sc))), Image.LANCZOS)
                cv.paste(tb, (i * (cell + 10) + 5, row * (cell + 20) + 20))
            d.text((i * (cell + 10) + 2, 2), f'{pet} {mini.size[0]}x{mini.size[1]}', fill=(0, 0, 0))
        cv.save('/tmp/patch918_prev.png')
        print('preview /tmp/patch918_prev.png')

    if not preview_only:
        json.dump(root, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
        print('wrote', OUT, os.path.getsize(OUT))


if __name__ == '__main__':
    main()
