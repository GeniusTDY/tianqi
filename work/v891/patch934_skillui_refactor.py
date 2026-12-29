#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.11.934 技能替换界面代码整理与深度优化（仅 autoRuntime.js 内部重构，行为与 v3.11.933 一致；data.json 未变）

整理点：
  1) 槽位坐标表 RIGHT_POS / LEFT_POS 启动时预计算，刷新时直接引用，不再每次分配坐标对象；
  2) 通用技能信息建立「名称 -> 行」缓存索引 gmRowMap（按原 ArrForEach 的 x 外 y 内、后者覆盖前者顺序，
     缓存在数组实例上），查找技能 O(1)，取代每次打开十几次全表逐格扫描；
     技能学习先一次扫出同名宠物行号再按列取值，不再每列重复扫全表；
  3) 每次打开只遍历一次本层实例并按类型分组（groupInstancesByType），按钮/遮挡/20 种系别图标池共用；
     系别图标类型集合按运行时缓存（collectIconTypes）；
  4) 右侧/左侧显隐逻辑收拢为 showRightSlot/hideRightSlot/showLeftSlot/hideLeftSlot 与
     showText/hideText/showIcon/showRightButton/hideRightButton/showLeftButton；去掉重复分支、
     无用字段（iconTypeList/iconPools）与无用参数；Text.SetText 动作函数解析一次后缓存复用；
  5) neutralizeOrphans 改用对象恒等判断（不依赖 uid）；携带集合与技能索引使用无原型对象，
     规避 __proto__ 之类键名的边界问题；背包亚比序号非法（NaN/负数）统一归 0。
保留 v3.11.931~933 的全部修复行为：
  · 加载时预建整套实例（9 组右卡按钮+3 文本、4 组左卡文本、20 种系别图标各 13 个、遮挡），只补缺失不重复创建；
  · 拦截 CallFunction('技能替换界面设置') 按第三参数函数名匹配，不依赖 window.drama；
  · 文本刷新强制 SetText + updateTextLayout + 文字块校验；
  · 隐藏槽位 清空文本 + 移到屏幕外 + visible=false 三保险，恢复时放回原位重写；
  · 「无」/空/查不到技能按空技能（blankSkill），绝不退回第 0 行表头；打开时清理游离文本/按钮实例。
"""
import hashlib
import shutil
import sys
import zipfile
from pathlib import Path

ROOT = Path('/workspace/work')
V891 = ROOT / 'v891'
SLIM = ROOT / 'slim' / 'assets' / 'www'
ZIP_OUT = ROOT / 'patch-3.11.934.zip'
ZIP_TIME = (2026, 12, 29, 0, 22, 0)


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
    data934 = V891 / 'data_934.json'
    assert md5(data929) == '5af83c4e5ec57c20ecab03eca711aca0', 'data_929 基线被改动'
    shutil.copyfile(data929, data934)

    ar = SLIM / 'autoRuntime.js'
    src = ar.read_text(encoding='utf-8')
    must = [
        'v3.11.934',
        'window.__TQ_SKILLUI_PREBUILD__',
        'window.__TQ_SKILLUI_UPDATE__',
        'var RIGHT_POS = []',
        'var LEFT_POS = []',
        'function findSkillLayer',
        'function groupInstancesByType',
        'function gmRowMap',
        'function rowOfSkill',
        'function computeState',
        'function ensurePool',
        'function showRightSlot',
        'function hideRightSlot',
        'function showLeftSlot',
        'function hideLeftSlot',
        'function showText',
        'function hideText',
        'function showIcon',
        'function neutralizeOrphans',
        'function updateSkillUI',
        "place(inst, OFF_X, OFF_Y);",
        "typeof param === 'string' && param.toLowerCase() === target",
        "ICON_FAMILY = '系别图标'",
    ]
    for m in must:
        assert m in src, f'autoRuntime 缺少要点：{m}'
    for old in ('__TQ_SKILLBOX_HEAL__', 'repairText', 'computeExpect', 'collectByType',
                'iconPoolsByKey', 'forceText', 'plugins_.Function.prototype.cnds.OnFunction'):
        assert old not in src, f'旧逻辑残留：{old}'

    assert md5(SLIM / 'data.json') == md5(data934), 'slim data.json 与 data_934 不一致'

    build_zip(data934, ar)
    z = zipfile.ZipFile(ZIP_OUT)
    infos = [(i.filename, i.date_time) for i in z.infolist()]
    assert infos == [
        ('assets/', ZIP_TIME),
        ('assets/www/', ZIP_TIME),
        ('assets/www/data.json', ZIP_TIME),
        ('assets/www/autoRuntime.js', ZIP_TIME),
    ], f'zip 条目异常：{infos}'
    print('data_934.json MD5:', md5(data934))
    print('autoRuntime.js MD5:', md5(ar), 'size:', ar.stat().st_size)
    print('patch-3.11.934.zip MD5:', md5(ZIP_OUT), 'size:', ZIP_OUT.stat().st_size)


if __name__ == '__main__':
    sys.exit(main())
