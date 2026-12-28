# -*- coding: utf-8 -*-
"""
v3.11.917 补丁：用奥拉星页游官方战斗 SWF 的背面动画（symbol _2），
重建 4 只龙魂亚比玩家侧 _1 对象的全部动画，替换 891 当年从正面 _2 克隆来的假 _1。

背景：
- QQ版《天启竞技场》里，BOSS 用 `<名>_2`（正面，来自页游 SWF 的 symbol _1），
  玩家侧用 `<名>_1`（受击/被暴击/闪避/攻击/特攻/属性/站立一套）。
- 891 移植这 4 只时，源 APK 里只有正面 `_2`，于是直接把 `_2` 克隆成 `_1`，
  导致战斗时玩家侧显示正面立绘（用户反馈）。
- 官网 Flash 页游 `http://aola.100bt.com/play/fightassets/pet{id}.swf` 是标准 CWS，
  同时包含 symbol `_1`（正面/敌方）和 `_2`（背面/我方）两套完整动画：
    龙·炎王→1925，龙·圣羽凌风→2331，龙·帝卡→2023，龙·冰罗皇→2080
- 原数据里 QQ版 `_2` 的各动画帧，就是页游 `_1` 的同一子动画逐帧按 0.75 倍缩放后
  裁进 webp 瓦片的（已逐帧核对：站立/受击/属性/攻击(特攻) 帧数、顺序完全对应）。
- 所以本补丁把 QQ版 `_1` 的各动画换成页游 `_2`（背面）的同名子动画帧：
    * 站立/受击/属性/攻击/特攻：直接按 0.75 倍缩放（放不下时等比缩到画布内），
      瓦片画布尺寸沿用原 `_1` 帧（保持引擎缩放/显示比例不变），
      热点按“与正面帧相同的相对屏幕偏移”重新计算。
    * 被暴击：同受击（1925 的 21 帧按受击序列均匀取样）。
    * 闪避：页游没有对应动作（QQ版自制气泡/位移），用背面站立帧均匀取样代替。
    * 暴击：2331/2080 原本就是特攻第 1 帧，直接复用背面特攻首帧；
      1925/2023 原本是自制黑屏斩击特效（页游无此素材），用背面攻击帧按原帧数
      均匀取样代替（保持背面朝向与完整攻击动作）。
- 页游 SWF 帧的导出方法（FFDec，见 patch 说明）：
    java -jar ffdec-cli.jar -format sprite:png -selectid <ids> -export sprite <out> pet{id}.swf
  源帧目录：/tmp/aolafight/pet{id}.swf 与 /tmp/swfsprites/pet{id}/DefineSprite_{cid}/

用法：python3 patch917_backsprite.py [--preview-only]
"""
import json, os, sys, copy, hashlib, random
from PIL import Image, ImageDraw

BASE = '/workspace/work/v891'
SRC = os.path.join(BASE, 'data_916.json')
OUT = os.path.join(BASE, 'data_917.json')
WWW = '/workspace/work/slim/assets/www'
IMG_DIR = os.path.join(WWW, 'assets/images')
SWF_SRC = '/tmp/swfsprites'

# 页游子动画：S=站立 H=受击 A=攻击/特攻 P=属性
PETS = {
    '龙·炎王': {
        'id': '1925',
        'swf1': {'S': 407, 'H': 414, 'A': 422, 'P': 424},   # 正面(=QQ版 _2 来源)
        'swf2': {'S': 121, 'H': 122, 'A': 208, 'P': 328},   # 背面(=本次 _1 来源)
    },
    '龙·圣羽凌风': {
        'id': '2331',
        'swf1': {'S': 254, 'H': 259, 'A': 263, 'P': 266},
        'swf2': {'S': 78, 'H': 81, 'A': 179, 'P': 225},
    },
    '龙·帝卡': {
        'id': '2023',
        'swf1': {'S': 313, 'H': 316, 'A': 372, 'P': 380},
        'swf2': {'S': 95, 'H': 96, 'A': 205, 'P': 211},
    },
    '龙·冰罗皇': {
        'id': '2080',
        'swf1': {'S': 479, 'H': 487, 'A': 506, 'P': 515},
        'swf2': {'S': 166, 'H': 171, 'A': 323, 'P': 388},
    },
}

SWF_SCALE = 0.75  # 原转换器缩放：页游 SWF 像素 * 0.75 = C2 瓦片像素


def load_swf2(pet_id, key, cid):
    d = f'{SWF_SRC}/pet{pet_id}/DefineSprite_{cid}'
    fs = sorted(os.listdir(d), key=lambda x: int(x.split('.')[0]))
    return [Image.open(os.path.join(d, f)).convert('RGBA') for f in fs]


def old_tile(fr):
    im = Image.open(os.path.join(WWW, fr[0])).convert('RGBA')
    return im.crop((fr[2], fr[3], fr[2] + fr[4], fr[3] + fr[5]))


def sample_idxs(n_src, n_dst):
    if n_dst <= 1:
        return [0]
    if n_dst == n_src:
        return list(range(n_dst))
    if n_src == 1:
        return [0] * n_dst
    return [round(i * (n_src - 1) / (n_dst - 1)) for i in range(n_dst)]


def plan_anim(pet_name, anim_name, n_old, lens):
    """返回 [(swf2 key, 0-based frame idx), ...]，长度 = n_old"""
    if anim_name == '站立':
        return [('S', i) for i in sample_idxs(lens['S'], n_old)]
    if anim_name in ('攻击', '特攻'):
        return [('A', i) for i in sample_idxs(lens['A'], n_old)]
    if anim_name == '属性':
        if pet_name == '龙·冰罗皇':
            # 原数据 42 帧对应页游属性 40 帧（错位 2，前面多 2 帧）
            return [('P', min(max(i - 2, 0), lens['P'] - 1)) for i in range(n_old)]
        return [('P', i) for i in sample_idxs(lens['P'], n_old)]
    if anim_name == '受击':
        return [('H', i) for i in sample_idxs(lens['H'], n_old)]
    if anim_name == '被暴击':
        # 同受击（2331/2023/2080 原本就是受击帧；1925 的 21 帧也按受击序列铺开）
        return [('H', i) for i in sample_idxs(lens['H'], n_old)]
    if anim_name == '闪避':
        # 页游无对应动作（QQ版自制气泡/位移），用背面站立帧代替
        return [('S', i) for i in sample_idxs(lens['S'], n_old)]
    if anim_name == '暴击':
        if n_old <= 1:
            return [('A', 0)]
        # 1925/2023 原为自制特效斩击，用完整背面攻击帧按原帧数铺开
        return [('A', i) for i in sample_idxs(lens['A'], n_old)]
    return None


def make_frames_for_anim(pet_name, info, anim_name, old_frames, swf2_cache):
    """按原动画画布尺寸生成背面瓦片列表 + 每帧热点"""
    Wt, Ht = old_frames[0][4], old_frames[0][5]
    assert all(f[4] == Wt and f[5] == Ht for f in old_frames), (pet_name, anim_name, 'tile dims vary')
    # 正面参考：首帧热点像素 & 首帧内容中心
    f0 = old_frames[0]
    A_fx, A_fy = f0[7] * Wt, f0[8] * Ht
    tib = old_tile(f0).getbbox()
    assert tib is not None, (pet_name, anim_name, 'old tile empty')
    C_fx, C_fy = (tib[0] + tib[2]) / 2.0, (tib[1] + tib[3]) / 2.0

    lens = {k: len(v) for k, v in swf2_cache.items()}
    plan = plan_anim(pet_name, anim_name, len(old_frames), lens)
    assert plan is not None and len(plan) == len(old_frames), (pet_name, anim_name, len(old_frames), lens)

    # 背面帧（页游 _2 子动画）
    src_frames = [swf2_cache[k][i] for k, i in plan]

    # 全部帧联合边界（页游像素坐标）
    ux0 = uy0 = 10**9
    ux1 = uy1 = -1
    for im in src_frames:
        bb = im.getbbox()
        if not bb:
            continue
        ux0 = min(ux0, bb[0]); uy0 = min(uy0, bb[1])
        ux1 = max(ux1, bb[2]); uy1 = max(uy1, bb[3])
    assert ux1 > ux0, (pet_name, anim_name, 'all back frames empty')
    uw, uh = ux1 - ux0, uy1 - uy0

    S = SWF_SCALE
    if uw * S > Wt - 2 or uh * S > Ht - 2:
        S = min(S, (Wt - 2) / uw, (Ht - 2) / uh)
    # 居中放置整个动画的联合边界
    tmin_x = (Wt - uw * S) / 2.0
    tmin_y = (Ht - uh * S) / 2.0
    ox = tmin_x - ux0 * S
    oy = tmin_y - uy0 * S
    oxi, oyi = int(round(ox)), int(round(oy))

    tiles = []
    for im in src_frames:
        canvas = Image.new('RGBA', (Wt, Ht), (0, 0, 0, 0))
        bb = im.getbbox()
        if bb:
            # 先按 S 缩放整张源帧再贴（保持帧内相对位置）
            nw, nh = max(1, int(round(im.width * S))), max(1, int(round(im.height * S)))
            scaled = im.resize((nw, nh), Image.LANCZOS)
            canvas.alpha_composite(scaled, (oxi, oyi)) if (oxi >= 0 and oyi >= 0) else canvas.paste(scaled, (oxi, oyi), scaled)
        tiles.append(canvas)

    # 用实际生成的背面首帧内容中心反算热点：保持 (内容中心 - 热点) 与正面一致
    cb = tiles[0].getbbox()
    assert cb is not None, (pet_name, anim_name, 'back f0 empty')
    C_bx, C_by = (cb[0] + cb[2]) / 2.0, (cb[1] + cb[3]) / 2.0
    A_nx = C_bx - (C_fx - A_fx)
    A_ny = C_by - (C_fy - A_fy)
    hx = A_nx / Wt
    hy = A_ny / Ht
    return tiles, (hx, hy), S, (Wt, Ht)


def unique_name(data, used):
    h = hashlib.md5(data + str(random.random()).encode()).hexdigest()
    for off in range(0, 32, 8):
        n = str(int(h[off:off + 8], 16)).lstrip('0') or '1'
        if n not in used and not os.path.exists(os.path.join(IMG_DIR, n + '.webp')):
            used.add(n)
            return n + '.webp'
    raise RuntimeError('name clash')


def save_webp(im, path):
    im.save(path, 'WEBP', quality=90, method=4)


def pack_tiles(tiles, Wt, Ht, used, out_files, tag):
    """把同尺寸瓦片打成 webp（小图拼 POT 图集，大图单帧单文件）。
    返回 [(relpath, filesize, offx, offy), ...] 与 tiles 一一对应。"""
    # 去重
    uniq = []
    key2idx = {}
    mapping = []
    for t in tiles:
        k = hashlib.md5(t.tobytes()).hexdigest()
        if k not in key2idx:
            key2idx[k] = len(uniq)
            uniq.append(t)
        mapping.append(key2idx[k])

    if Wt > 1024 or Ht > 1024 or Wt * Ht > 240000:
        res = []
        for idx, t in enumerate(uniq):
            fname = unique_name(t.tobytes(), used)
            fp = os.path.join(IMG_DIR, fname)
            save_webp(t, fp)
            res.append(('assets/images/' + fname, os.path.getsize(fp), 0, 0))
        return [res[m] for m in mapping]

    # 1024 宽逐行货架打包（同类瓦片尺寸一致，行内按高度分组）
    order = sorted(range(len(uniq)), key=lambda i: -uniq[i].height)
    sheets = []
    sh = {'rows': [], 'y': 0}
    cur_row = None
    for i in order:
        t = uniq[i]
        w, h = t.size
        if cur_row and cur_row['x'] + w <= 1024 and h == cur_row['h']:
            cur_row['items'].append((i, cur_row['x'], sh['y']))
            cur_row['x'] += w + 1
            continue
        # 新行
        ny = (sh['y'] + cur_row['h'] + 1) if cur_row else 0
        if ny + h > 1024:
            sheets.append(sh)
            sh = {'rows': [], 'y': 0}
            ny = 0
        cur_row = {'items': [(i, 0, ny)], 'x': w + 1, 'h': h}
        sh['rows'].append(cur_row)
        sh['y'] = ny
    if cur_row:
        sheets.append(sh)

    res = [None] * len(uniq)
    for sh in sheets:
        need_h = 1
        for r in sh['rows']:
            for (_, _, ry) in r['items']:
                need_h = max(need_h, ry + r['h'])
        ph = 1
        while ph < need_h:
            ph *= 2
        ph = max(ph, 64)
        canvas = Image.new('RGBA', (1024, ph), (0, 0, 0, 0))
        for r in sh['rows']:
            for (i, x, y) in r['items']:
                canvas.paste(uniq[i], (int(x), int(y)))
        fname = unique_name(canvas.tobytes()[:4096], used)
        fp = os.path.join(IMG_DIR, fname)
        save_webp(canvas, fp)
        fsize = os.path.getsize(fp)
        for r in sh['rows']:
            for (i, x, y) in r['items']:
                res[i] = ('assets/images/' + fname, fsize, int(x), int(y))
    return [res[m] for m in mapping]


def frame_entry(packed, Wt, Ht, hx, hy):
    path, fsize, ox, oy = packed
    poly = [-hx, -hy, 1 - hx, -hy, 1 - hx, 1 - hy, -hx, 1 - hy]
    circle = [-hx, -hy, Wt, Wt, Ht]
    return [path, fsize, ox, oy, Wt, Ht, 1, hx, hy, [], poly, 0, 0, circle]


def main():
    preview_only = '--preview-only' in sys.argv
    root = json.load(open(SRC, encoding='utf-8'))
    p = root['project']
    p3 = p[3]
    used = set()
    previews = {}
    new_webps = []
    # 只读加载 swf2 帧
    swf2_all = {}
    for pet_name, info in PETS.items():
        pid = info['id']
        swf2_all[pet_name] = {k: load_swf2(pid, k, cid) for k, cid in info['swf2'].items()}

    # 生成所有动画瓦片（先不写文件，等预览检查后才真正落盘）
    generated = {}  # (pet, anim) -> (tiles, hot, S, dims)
    for pet_name, info in PETS.items():
        obj = [x for x in p3 if isinstance(x, list) and len(x) > 1 and x[0] == pet_name + '_1']
        assert len(obj) == 1, (pet_name, len(obj))
        o = obj[0]
        anmap = {a[0]: a for a in o[7]}
        # 攻击/特攻 共用一套背面攻击帧（两者旧帧画布/热点一致）
        atk_old = anmap.get('攻击') or anmap.get('特攻')
        atk_tiles, atk_hot, atk_S, atk_dims = make_frames_for_anim(pet_name, info, '攻击', atk_old[7], swf2_all[pet_name])
        for a in o[7]:
            an = a[0]
            if an in ('攻击', '特攻'):
                tiles, hot, S, dims = atk_tiles, atk_hot, atk_S, atk_dims
            elif an == '暴击':
                n = len(a[7])
                if n <= 1:
                    tiles = [atk_tiles[0]]
                else:
                    tiles = [atk_tiles[i] for i in sample_idxs(len(atk_tiles), n)]
                hot, S, dims = atk_hot, atk_S, atk_dims
            else:
                tiles, hot, S, dims = make_frames_for_anim(pet_name, info, an, a[7], swf2_all[pet_name])
            generated[(pet_name, an)] = (tiles, hot, S, dims)
            print(f'{pet_name} {an}: frames={len(tiles)} canvas={dims} scale={S:.3f} hot=({hot[0]:.3f},{hot[1]:.3f})')

    # 预览拼图
    os.makedirs('/tmp/patch917_prev', exist_ok=True)
    for pet_idx, pet_name in enumerate(PETS):
        rows = []
        for an in ['站立', '受击', '属性', '攻击', '特攻', '暴击', '闪避', '被暴击']:
            tiles = generated[(pet_name, an)][0]
            n = len(tiles)
            idxs = sorted(set([0, n // 3, (2 * n) // 3, n - 1]))
            ims = []
            for i in idxs:
                t = tiles[i]
                bg = Image.new('RGBA', t.size, (255, 255, 255, 255))
                bg.alpha_composite(t)
                sc = min(260 / t.width, 200 / t.height, 1.0)
                im = bg.convert('RGB').resize((max(1, int(t.width * sc)), max(1, int(t.height * sc))), Image.LANCZOS)
                ims.append((i, im))
            rows.append((f'{an} n={n}', ims))
        W = max(sum(im.width + 6 for _, im in ims) + 20 for _, ims in rows)
        H = sum(200 + 24 for _ in rows) + 10
        cv = Image.new('RGBA', (W, H), (255, 255, 255, 255))
        d = ImageDraw.Draw(cv)
        y = 6
        for label, ims in rows:
            d.text((8, y), label, fill=(0, 0, 0, 255))
            x = 8
            for i, im in ims:
                d.text((x, y + 12), f'f{i}', fill=(120, 120, 120, 255))
                cv.alpha_composite(im.convert('RGBA'), (x, y + 24))
                x += im.width + 6
            y += 200 + 24
        out_prev = f'/tmp/patch917_prev/{pet_idx}_{pet_name}.png'
        cv.convert('RGB').save(out_prev)
        print('preview', out_prev)

    if preview_only:
        return

    # 真正落盘：为每个动画打包 webp，替换 _1 帧
    for pet_name, info in PETS.items():
        o = [x for x in p3 if isinstance(x, list) and len(x) > 1 and x[0] == pet_name + '_1'][0]
        anmap = {a[0]: a for a in o[7]}
        an_attack = '攻击' if '攻击' in anmap else '特攻'
        atk_tiles, atk_hot, atk_S, atk_dims = generated[(pet_name, an_attack)]
        packed = pack_tiles(atk_tiles, atk_dims[0], atk_dims[1], used, new_webps, f'{pet_name}_攻击')
        attack_entries = [frame_entry(pk, atk_dims[0], atk_dims[1], atk_hot[0], atk_hot[1]) for pk in packed]
        for a in o[7]:
            an = a[0]
            if an in ('攻击', '特攻'):
                a[7] = copy.deepcopy(attack_entries)
            elif an == '暴击':
                n = len(a[7])
                if n <= 1:
                    a[7] = [copy.deepcopy(attack_entries[0])]
                else:
                    idxs = sample_idxs(len(attack_entries), n)
                    a[7] = [copy.deepcopy(attack_entries[i]) for i in idxs]
            else:
                tiles, hot, S, dims = generated[(pet_name, an)]
                packed = pack_tiles(tiles, dims[0], dims[1], used, new_webps, f'{pet_name}_{an}')
                a[7] = [frame_entry(pk, dims[0], dims[1], hot[0], hot[1]) for pk in packed]

    json.dump(root, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False)
    print('wrote', OUT, os.path.getsize(OUT))


if __name__ == '__main__':
    main()
