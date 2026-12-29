#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.11.956 技能替换界面图标从根上隔离（data.json 新增 20 个专用克隆图标类型 + autoRuntime.js 切过去）

真正根因：
  技能替换层复用了背包的「系别图标」族（族类型 2327，成员为 20 个元素图标类型 101/97/.../105）。
  游戏每次刷新背包都会执行 Destroy(2327) 把整个族的所有实例销毁（事件表 115/104/68/148），
  技能层的图标也被一起清掉。v954/v955 的 runtime.trigger 返回后检查补建只是事后补救，
  且每次函数调用都要多跑一遍检测。

本版根治：
  1) data.json：把「系别图标」族里 20 个元素图标类型完整克隆为 20 个独立类型
     「技能替换系别_<元素>」（放到类型表末尾，原类型索引全部不变），克隆类型不加入
     任何家族（families 为空），不会受到 Destroy(系别图标族) 影响；
     同时在对象库布局 objectBankLayout 里为每个克隆类型补一条默认实例（否则引擎
     createInstance 取不到 default_instance 会返回 null）。
  2) autoRuntime.js：图标池只收集/创建「技能替换系别_*」类型，元素名去前缀映射；
     新数据下 __tqSkillUIIconLegacy 恒为 false，删掉运行期图标恢复检查（只保留
     旧 data.json 的兼容分支：找不到克隆类型才退回原族并沿用 v955 恢复逻辑）。
     零定时器、零每帧扫描，背包刷新后也不再需要补建。
"""
import copy
import hashlib
import json
import shutil
import sys
import zipfile
from pathlib import Path

ROOT = Path('/workspace/work')
V891 = ROOT / 'v891'
SLIM = ROOT / 'slim' / 'assets' / 'www'
ZIP_OUT = ROOT / 'patch-3.11.956.zip'
ZIP_TIME = (2026, 12, 29, 0, 44, 0)
SRC_DATA_MD5 = 'fb4d860fe07c56490bc2bb992b4ef8e5'
DATA_MD5 = '2568ee8d3036ed3ff9b48004a7d50424'
AR_MD5 = '74dbc8dd1f73c0d8e12366fefc965c81'
ICON_PREFIX = '技能替换系别_'


def md5(p: Path) -> str:
    h = hashlib.md5()
    with p.open('rb') as f:
        for chunk in iter(lambda: f.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


def build_zip(data_path: Path, ar_path: Path):
    zf = zipfile.ZipFile(ZIP_OUT, 'w')
    for d in ('assets/', 'assets/www/'):
        zi = zipfile.ZipInfo(d, ZIP_TIME)
        zi.external_attr = 1107099664
        zi.internal_attr = 0
        zi.create_system = 3
        zi.create_version = 20
        zi.extract_version = 20
        zi.flag_bits = 0
        zi.compress_type = zipfile.ZIP_STORED
        zf.writestr(zi, b'')
    for name, src in (('assets/www/data.json', data_path), ('assets/www/autoRuntime.js', ar_path)):
        zi = zipfile.ZipInfo(name, ZIP_TIME)
        zi.external_attr = 2175008768
        zi.internal_attr = 0
        zi.create_system = 3
        zi.create_version = 20
        zi.extract_version = 20
        zi.flag_bits = 0
        zi.compress_type = zipfile.ZIP_DEFLATED
        zf.writestr(zi, src.read_bytes(), compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
    zf.close()


def clone_icon_types(data_path: Path):
    data = json.load(open(data_path, encoding='utf-8'))
    p = data['project']
    fam = p[4][1]
    assert p[3][fam[0]][0] == '系别图标' and p[3][fam[0]][2] is True, '系别图标族结构变化'
    members = fam[1:]
    assert len(members) == 20, f'系别图标族成员数异常：{len(members)}'
    existing_names = {str(t[0]) for t in p[3]}
    bank_items = p[40][6][0][14]
    bank_by_type = {it[1]: it for it in bank_items}
    assert all(tid in bank_by_type for tid in members), '对象库缺少图标默认实例'

    seen_big, seen_uid = set(), set()

    def walk(x):
        if isinstance(x, list):
            for v in x:
                walk(v)
        elif isinstance(x, int) and x > 10 ** 14:
            seen_big.add(x)

    walk(data)

    def collect_uids(layout):
        for layer in layout[6]:
            for it in layer[14]:
                if isinstance(it[2], int):
                    seen_uid.add(it[2])

    for L in p[5]:
        collect_uids(L)
    collect_uids(p[40])

    base = 1799000000000000
    uid_base = 500000
    new_bank = []
    new_ids = []
    for n, tid in enumerate(members):
        s = p[3][tid]
        assert s[1] == 5 and s[2] is False and s[0], f'图标类型结构异常：{tid}'
        c = copy.deepcopy(s)
        c[0] = ICON_PREFIX + s[0]
        assert c[0] not in existing_names, f'类型重名：{c[0]}'
        tsid = base + n * 1000
        vsid = base + n * 1000 + 1
        assert tsid not in seen_big and vsid not in seen_big, 'sid 冲突'
        c[11] = tsid
        c[3] = [vsid]
        for ai, anim in enumerate(c[7]):
            asid = base + n * 1000 + 2 + ai
            assert asid not in seen_big, '动画 sid 冲突'
            anim[6] = asid
        new_tid = len(p[3])
        p[3].append(c)
        existing_names.add(c[0])
        new_ids.append(new_tid)

        bi = copy.deepcopy(bank_by_type[tid])
        bi[1] = new_tid
        uid = uid_base + n
        assert uid not in seen_uid, 'uid 冲突'
        bi[2] = uid
        new_bank.append(bi)

    bank_items.extend(new_bank)

    # 断言克隆类型不在任何家族内，原族成员/顺序保持不变
    assert p[4][1][1:] == members and len(members) == 20
    for row in p[4]:
        for tid in row:
            if tid in new_ids:
                raise AssertionError(f'克隆类型被加入家族：{tid}')
    assert len(p[3]) == 2766
    assert len(bank_items) == 1721

    with open(data_path, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))


def main():
    data955 = V891 / 'data_955.json'
    data956 = V891 / 'data_956.json'
    assert md5(data955) == SRC_DATA_MD5, 'data_955 基线被改动'
    shutil.copyfile(data955, data956)
    clone_icon_types(data956)
    assert md5(data956) == DATA_MD5, f'data_956 MD5 不符：{md5(data956)}'
    (SLIM / 'data.json').write_bytes(data956.read_bytes())

    ar = SLIM / 'autoRuntime.js'
    src = ar.read_text(encoding='utf-8')
    must = [
        'v3.11.956',
        "var ICON_PREFIX = '技能替换系别_';",
        'String(t.name).indexOf(ICON_PREFIX) === 0',
        'rt.__tqSkillUIIconLegacy = false;',
        'rt.__tqSkillUIIconLegacy = true;',
        'rawName.indexOf(ICON_PREFIX) === 0 ? rawName.slice(ICON_PREFIX.length) : rawName',
        "if (rt.__tqSkillUIIconLegacy && typeof param === 'string')",
        'function ensureSkillIconsAlive(rt)',
        'for (var col = maxCol; col >= 1; col--)',
    ]
    for m in must:
        assert m in src, f'autoRuntime 缺少要点：{m}'
    for bad in ('function startIconGuard', '__tqSkillUIIconGuard', 'function scheduleRedrawCheck',
                '__tqSkillUIRedrawTimers', 'retryTimer', 'REDRAW_CHECK_MS',
                'function wrapCallAction', '__tqSkillUICallWrapped',
                'var fnCond = null;', 'cond === fnCond', 'plugins_.Function.prototype.cnds.OnFunction'):
        assert bad not in src, f'定时器/旧代码残留：{bad}'
    # 新 data 下不能再无条件在每次函数返回后检查图标
    assert "if (typeof param === 'string'){\n        try { ensureSkillIconsAlive(rt); }" not in src, \
        '仍存在无条件图标恢复检查'
    assert md5(ar) == AR_MD5, f'autoRuntime MD5 不符：{md5(ar)}'

    build_zip(data956, ar)
    z = zipfile.ZipFile(ZIP_OUT)
    infos = [(i.filename, i.date_time) for i in z.infolist()]
    assert infos == [
        ('assets/', ZIP_TIME),
        ('assets/www/', ZIP_TIME),
        ('assets/www/data.json', ZIP_TIME),
        ('assets/www/autoRuntime.js', ZIP_TIME),
    ], f'zip 条目异常：{infos}'
    print('data_956.json MD5:', md5(data956), 'size:', data956.stat().st_size)
    print('autoRuntime.js MD5:', md5(ar), 'size:', ar.stat().st_size)
    print('patch-3.11.956.zip MD5:', md5(ZIP_OUT), 'size:', ZIP_OUT.stat().st_size)


if __name__ == '__main__':
    sys.exit(main())
