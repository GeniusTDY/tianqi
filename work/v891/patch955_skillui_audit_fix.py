#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.11.955 技能替换界面深度审计修复（只改 autoRuntime.js；data.json 同 v954）

本版对技能替换界面相关代码（data.json 预制实例/类型/事件逻辑 + autoRuntime 技能模块）
做完整审计后修复两处：
  1) v954 图标事件驱动的设备兼容隐患：
     ensureSkillIconsAlive 恢复钩子原先用 cond === window.drama...OnFunction 判断，
     但 v932 已证实部分真机引擎构建拿不到同一个 drama/插件对象引用；一旦引用不等，
     「亚比背包系别图标创建」返回后的同步恢复永远不触发，真机图标会再次被背包清掉。
     现改为只认引擎 CallFunction 固定传入的第三参数函数名（typeof param === 'string'），
     原函数返回后一律同步检查技能层图标（技能层隐藏时 O(1) 返回）；
     目标函数「技能替换界面设置」仍在前面分支拦截，不会重复刷新。
  2) ensureSkillIconsAlive 热路径优化：
     先做 O(1) 的 isDestroyed/visible/ic.layer 对比，确认异常后才用 aliveInLayer 复核，
     正常无异常时不再每次函数调用都遍历图层实例 indexOf。
  数据规则、显示顺序、对象池与零定时器设计与原版/前版保持一致。
"""
import hashlib
import shutil
import sys
import zipfile
from pathlib import Path

ROOT = Path('/workspace/work')
V891 = ROOT / 'v891'
SLIM = ROOT / 'slim' / 'assets' / 'www'
ZIP_OUT = ROOT / 'patch-3.11.955.zip'
ZIP_TIME = (2026, 12, 29, 0, 43, 0)
DATA_MD5 = 'fb4d860fe07c56490bc2bb992b4ef8e5'
AR_MD5 = 'af521af18e5042dc92c40f152b496b31'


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
    data954 = V891 / 'data_954.json'
    data955 = V891 / 'data_955.json'
    assert md5(data954) == DATA_MD5, 'data_954 基线被改动'
    shutil.copyfile(data954, data955)

    ar = SLIM / 'autoRuntime.js'
    src = ar.read_text(encoding='utf-8')
    must = [
        'v3.11.955',
        'function ensureSkillIconsAlive(rt)',
        'ensureSkillIconsAlive(this)',
        'if (typeof param === \'string\')',
        '(ic.layer ? ic.layer !== layer : !aliveInLayer(layer, ic))',
        'refTable 在加载时缓存了原 CallFunction 函数引用',
        '同步检查技能层图标',
        'for (var col = maxCol; col >= 1; col--)',
    ]
    for m in must:
        assert m in src, f'autoRuntime 缺少要点：{m}'
    for bad in ('function startIconGuard', '__tqSkillUIIconGuard', 'function scheduleRedrawCheck',
                '__tqSkillUIRedrawTimers', 'retryTimer', 'REDRAW_CHECK_MS',
                'function wrapCallAction', '__tqSkillUICallWrapped',
                'var fnCond = null;', 'cond === fnCond', 'plugins_.Function.prototype.cnds.OnFunction'):
        assert bad not in src, f'引用比较/定时器/旧代码残留：{bad}'
    assert md5(ar) == AR_MD5, f'autoRuntime MD5 不符：{md5(ar)}'
    assert md5(data955) == DATA_MD5
    assert (SLIM / 'data.json').read_bytes() == data955.read_bytes(), 'slim data.json 与 data_955 不一致'

    build_zip(data955, ar)
    z = zipfile.ZipFile(ZIP_OUT)
    infos = [(i.filename, i.date_time) for i in z.infolist()]
    assert infos == [
        ('assets/', ZIP_TIME),
        ('assets/www/', ZIP_TIME),
        ('assets/www/data.json', ZIP_TIME),
        ('assets/www/autoRuntime.js', ZIP_TIME),
    ], f'zip 条目异常：{infos}'
    print('data_955.json MD5:', md5(data955))
    print('autoRuntime.js MD5:', md5(ar), 'size:', ar.stat().st_size)
    print('patch-3.11.955.zip MD5:', md5(ZIP_OUT), 'size:', ZIP_OUT.stat().st_size)


if __name__ == '__main__':
    sys.exit(main())
