#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.11.933 技能替换界面真机残留修复（仅 autoRuntime.js 改动，data.json 与 929~932 相同）

v3.11.932 真机录屏问题（切宠后卡片变少）：
  1) 隐藏槽位只设了 inst.visible=false，但真机上这些旧文字仍被绘制出来
     （极·灵狼 7 张卡时，槽 7/8 残留上一只龙·帝卡的「气冲九霄 / 龙·魂闪」；
      龙·炎王 24 级只解锁 1 张卡时，槽 1~8 全是上一只的残留文字）；
  2) 左侧携带技能为「无」时，查不到 通用技能信息 行就退回第 0 行，
     结果把表头「技能名 / 技能威力 / 技能最大PP」当技能显示在空槽上。

本版修法（仍只改 autoRuntime.js，不改 data.json）：
  · 隐藏槽位不再只靠 visible：同时把文本清空（SetText('') + 重新排版）并移到屏幕外
    (-2000,-2000)，重新显示时再放回原位重写文字；系别图标隐藏时也一并移出屏幕；
  · findGmRow 找不到返回 -1，不再退回第 0 行表头；左侧携带技能为「无」/空/0/查不到
    通用技能信息时按空技能处理（清空文字、无图标），已学习技能查不到数据时也不再显示表头；
  · 打开界面时兜底清理本层里不属于对象池的游离文本/按钮实例（清空 + 隐藏 + 移出屏幕），
    防止任何历史残留文字盖在新界面上。
"""
import hashlib
import shutil
import sys
import zipfile
from pathlib import Path

ROOT = Path('/workspace/work')
V891 = ROOT / 'v891'
SLIM = ROOT / 'slim' / 'assets' / 'www'
ZIP_OUT = ROOT / 'patch-3.11.933.zip'
ZIP_TIME = (2026, 12, 29, 0, 21, 0)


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
    data929 = V891 / 'data_929.json'
    data933 = V891 / 'data_933.json'
    assert md5(data929) == '5af83c4e5ec57c20ecab03eca711aca0', 'data_929 基线被改动'
    shutil.copyfile(data929, data933)

    ar = SLIM / 'autoRuntime.js'
    src = ar.read_text(encoding='utf-8')
    must = [
        'v3.11.933',
        'window.__TQ_SKILLUI_PREBUILD__',
        'window.__TQ_SKILLUI_UPDATE__',
        'function ensurePool',
        'function updateSkillUI',
        'function computeState',
        'function layoutHasBlocks',
        'function relayoutText',
        'function refreshVisibleTexts',
        'function scheduleRedrawCheck',
        'function isEmptySkillRaw',
        'function blankSkill',
        'function neutralizeOrphans',
        "if (inst.x !== -2000 || inst.y !== -2000) place(inst, -2000, -2000);",
        "if (val === '' || val === '无') return -1;",
        "typeof param === 'string' && param.toLowerCase() === target",
        '系别图标',
    ]
    for m in must:
        assert m in src, f'autoRuntime 缺少要点：{m}'
    for old in ('__TQ_SKILLBOX_HEAL__', 'repairText', 'computeExpect', 'plugins_.Function.prototype.cnds.OnFunction'):
        assert old not in src, f'旧逻辑残留：{old}'

    assert md5(SLIM / 'data.json') == md5(data933), 'slim data.json 与 data_933 不一致'

    build_zip(data933, ar)
    z = zipfile.ZipFile(ZIP_OUT)
    infos = [(i.filename, i.date_time) for i in z.infolist()]
    assert infos == [
        ('assets/', ZIP_TIME),
        ('assets/www/', ZIP_TIME),
        ('assets/www/data.json', ZIP_TIME),
        ('assets/www/autoRuntime.js', ZIP_TIME),
    ], f'zip 条目异常：{infos}'
    print('data_933.json MD5:', md5(data933))
    print('autoRuntime.js MD5:', md5(ar), 'size:', ar.stat().st_size)
    print('patch-3.11.933.zip MD5:', md5(ZIP_OUT), 'size:', ZIP_OUT.stat().st_size)


if __name__ == '__main__':
    sys.exit(main())
