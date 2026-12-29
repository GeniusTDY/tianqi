#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.11.954 技能替换界面图标事件驱动根治，去掉全部定时器（只改 autoRuntime.js；data.json 同 v953）

根因（事件表 115「背包整体信息系统」第 7 块）：
  游戏点击/切换背包时先 Wait 0.05s → Destroy 全部「系别图标」族实例（把技能替换层刚摆好的
  属性图标一起清掉）→ 调用函数「亚比背包系别图标创建」重建背包自己的图标。
  v953 用 150ms 定时器兜底补回，本版改为事件驱动：
  1) 删除 startIconGuard 150ms 轮询、文本 60/200/500/1000ms 定时器、install 200ms 轮询；
  2) 在 runtime.trigger（OnFunction）返回后同步调用 ensureSkillIconsAlive：
     技能层可见且发现本轮图标被毁/被隐藏（游戏 Destroy 会立刻把实例 isDestroyed 置真），
     当场 ensurePool 补建 + assignIcons 摆回，同一帧完成；
     （refTable.js 加载时缓存了原 CallFunction 函数引用，包 CallFunction 不生效，必须拦 trigger）
  3) 技能层隐藏时直接返回，无任何周期性开销。
"""
import hashlib
import shutil
import sys
import zipfile
from pathlib import Path

ROOT = Path('/workspace/work')
V891 = ROOT / 'v891'
SLIM = ROOT / 'slim' / 'assets' / 'www'
ZIP_OUT = ROOT / 'patch-3.11.954.zip'
ZIP_TIME = (2026, 12, 29, 0, 42, 0)
DATA_MD5 = 'fb4d860fe07c56490bc2bb992b4ef8e5'
AR_MD5 = '3abaf70328750643210c5de0646f2689'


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


def main():
    data953 = V891 / 'data_953.json'
    data954 = V891 / 'data_954.json'
    assert md5(data953) == DATA_MD5, 'data_953 基线被改动'
    shutil.copyfile(data953, data954)

    ar = SLIM / 'autoRuntime.js'
    src = ar.read_text(encoding='utf-8')
    must = [
        'v3.11.954',
        'function ensureSkillIconsAlive(rt)',
        'ensureSkillIconsAlive(this)',
        'if ((fnCond && cond === fnCond) || (!fnCond && typeof param === \'string\'))',
        'refTable 在加载时缓存了原 CallFunction 函数引用',
        '同步检查技能层图标',
        'for (var col = maxCol; col >= 1; col--)',
    ]
    for m in must:
        assert m in src, f'autoRuntime 缺少要点：{m}'
    for bad in ('function startIconGuard', '__tqSkillUIIconGuard', 'function scheduleRedrawCheck',
                '__tqSkillUIRedrawTimers', 'retryTimer', 'REDRAW_CHECK_MS',
                'function wrapCallAction', '__tqSkillUICallWrapped'):
        assert bad not in src, f'定时器/旧代码残留：{bad}'
    assert md5(ar) == AR_MD5, f'autoRuntime MD5 不符：{md5(ar)}'
    assert md5(data954) == DATA_MD5
    assert (SLIM / 'data.json').read_bytes() == data954.read_bytes(), 'slim data.json 与 data_954 不一致'

    build_zip(data954, ar)
    z = zipfile.ZipFile(ZIP_OUT)
    infos = [(i.filename, i.date_time) for i in z.infolist()]
    assert infos == [
        ('assets/', ZIP_TIME),
        ('assets/www/', ZIP_TIME),
        ('assets/www/data.json', ZIP_TIME),
        ('assets/www/autoRuntime.js', ZIP_TIME),
    ], f'zip 条目异常：{infos}'
    print('data_954.json MD5:', md5(data954))
    print('autoRuntime.js MD5:', md5(ar), 'size:', ar.stat().st_size)
    print('patch-3.11.954.zip MD5:', md5(ZIP_OUT), 'size:', ZIP_OUT.stat().st_size)


if __name__ == '__main__':
    sys.exit(main())
