#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.11.963 准备：从官方 H5 数据中提取原系专属金色装备（含同时兼容原系/超系者，
统一按仅原系最终形态限制）及 亚历之印，并抓取图标生成图集。"""
import json
import re
import urllib.request
from pathlib import Path
from PIL import Image
import io

ROOT = Path('/workspace/work')
V891 = ROOT / 'v891'
SLIM = ROOT / 'slim' / 'assets' / 'www'
IMG_DIR = SLIM / 'assets' / 'images'
ATLAS_NAME = '3909637001.webp'
ATLAS_PATH = f'assets/images/{ATLAS_NAME}'
CELL_W, CELL_H = 34, 45
COLS = 7

official = json.load(open('/tmp/aola_change.json', encoding='utf-8'))
pets = official['petdictionarydata.json']['data']
eqdata = official['petcarddata.json']['data']
h5 = json.load(open(V891 / 'data_962.json', encoding='utf-8'))
h5text = json.dumps(h5['project'], ensure_ascii=False)


def elem_ids(pid):
    p = pets.get(str(pid))
    if not isinstance(p, list) or len(p) <= 4:
        return None
    f4 = str(p[4] or '')
    ids = []
    for x in re.split(r'[,，\s]+', f4):
        if x.strip().isdigit():
            ids.append(int(x.strip()))
    return ids or None


def status(pid):
    ids = elem_ids(pid)
    if not ids:
        return 'unknown'
    if 1000 in ids or any(23 <= i <= 34 for i in ids):
        return 'super'
    return 'classic'


H5_FINAL = {
    '小星焰': '白皇星焰', '白皇星焰': '白皇星焰',
    '创圣天奇灵': '创圣天奇灵',
    '神照修罗王': '神照修罗王',
    '黯天凯撒皇': '黯天凯撒皇',
    '小辉斗': '龙皇辉斗', '龙皇辉斗': '龙皇辉斗',
    '小紫辰': '雀皇紫辰', '雀皇紫辰': '雀皇紫辰',
    '亚历山大': '亚历山大',
    '御星璃': '御星璃', '[洪荒之主]御星璃': '御星璃',
    '圣麒': '万王圣麒麟', '圣王麒麟': '万王圣麒麟', '万王圣麒麟': '万王圣麒麟',
    '赤月': '噬月武神', '红霜月': '噬月武神', '神武月': '噬月武神', '噬月武神': '噬月武神',
    '赤火鸟': '烈焰凤凰', '烈火鸟': '烈焰凤凰', '烈焰鸟': '烈焰凤凰', '烈焰凤凰': '烈焰凤凰',
    '小奇灵': '帝王奇灵', '奇灵王': '帝王奇灵', '帝王奇灵': '帝王奇灵',
    '小梅卡': '梅卡', '梅卡': '梅卡',
    '奥羽': '圣帝奥天', '奥天': '圣帝奥天', '圣帝奥天': '圣帝奥天',
    '传奇炽寒天凤': '传奇炽寒天凤',
}
PART = {0: ('护符', '传说护符', 1480), 1: ('护靴', '传说护靴', 1482),
        2: ('战刃', '传说战刃', 1479), 3: ('护盾', '传说护盾', 1481)}

existing_eq = {r[0] for r in [x for x in h5['project'][5][0][7] if isinstance(x, list) and len(x) > 5 and x[1] == 1485][0][5][4][0][1:]}
items = []
for v in eqdata.values():
    if not (isinstance(v, list) and len(v) >= 22 and isinstance(v[1], str)):
        continue
    if re.search(r'[Ll][Vv]\d+$', v[1]):
        continue
    if v[7] not in (0, 1, 2, 3) or v[8] != 4:
        continue
    ids = v[16] if isinstance(v[16], list) and v[16] else []
    if not ids:
        continue
    sts = [status(i) for i in ids]
    if 'classic' not in sts:
        continue
    classic_names = [pets[str(i)][1] for i, s in zip(ids, sts) if s == 'classic']
    finals = []
    for nm in classic_names:
        fn = H5_FINAL.get(nm)
        if fn and fn not in finals:
            finals.append(fn)
    # 优先选择 H5 已有的原系最终形态；若都没有则取第一个
    in_h5 = [fn for fn in finals if fn in h5text]
    wear = in_h5[0] if in_h5 else finals[0]
    part, icon_obj, oid = PART[v[7]]
    stats_off = [v[11], v[12], v[13], v[14], v[9], v[10]]  # 攻 防 特攻 特防 体力 速度
    assert v[1] not in existing_eq, v[1]
    items.append({
        'id': v[0], 'name': v[1], 'part': part, 'icon_obj': icon_obj, 'oid': oid,
        'stats': [int(x) for x in stats_off], 'wear': wear,
        'wear_in_h5': wear in h5text,
        'classic_names': classic_names,
    })

assert len(items) == 47, len(items)
# 按部位稳定排序，便于图集定位
items.sort(key=lambda x: (x['oid'], x['id']))

# 下载官方图标并生成图集
icons = []
for it in items:
    url = f"http://aola.100bt.com/h5/petcard/icon/view{it['id']}.png"
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
    with urllib.request.urlopen(req, timeout=30) as r:
        data = r.read()
    im = Image.open(io.BytesIO(data)).convert('RGBA')
    im = im.resize((CELL_W, CELL_H), Image.LANCZOS)
    icons.append(im)

rows = (len(items) + COLS - 1) // COLS
atlas = Image.new('RGBA', (COLS * CELL_W, rows * CELL_H), (0, 0, 0, 0))
for idx, it in enumerate(items):
    cx = (idx % COLS) * CELL_W
    cy = (idx // COLS) * CELL_H
    atlas.paste(icons[idx], (cx, cy))
    it['atlas'] = [cx, cy, CELL_W, CELL_H]

out_img = IMG_DIR / ATLAS_NAME
atlas.save(out_img, 'WEBP', lossless=True, method=6)
atlas_size = out_img.stat().st_size

out = {
    'atlas_name': ATLAS_NAME, 'atlas_path': ATLAS_PATH, 'atlas_size': atlas_size,
    'atlas_dims': [atlas.width, atlas.height], 'items': items,
}
with open(V891 / 'official963.json', 'w', encoding='utf-8') as f:
    json.dump(out, f, ensure_ascii=False, indent=2)

print('items', len(items), 'atlas', atlas.size, out_img, atlas_size)
from collections import Counter
print('wear', Counter(x['wear'] for x in items))
print('missing wear in h5', [x['name'] for x in items if not x['wear_in_h5']])
