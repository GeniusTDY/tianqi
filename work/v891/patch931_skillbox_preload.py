#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.11.931 技能替换界面「加载时预生成」（仅 autoRuntime.js 改动，data.json 与 929/930 相同）

根因：事件表 114 函数「技能替换界面设置」每次打开都先 Destroy 旧按钮/文本/图标，
再同帧用嵌套 ArrForEach + PickLastCreated 重建整套卡片；真机/WebView 上偶发某张卡
3 个文本没生成或被清空（v3.11.929 录屏三次重建分别丢 圣灵噬魂/傲风/龙爪）。v930 的
每帧扫描看护只能事后补，属于治标。

本版改为加载时就全部准备好（只改 autoRuntime.js，不改事件表数据）：
  · 布局加载完成（start_first_layout / doChangeLayout 之后）就在「技能替换」层上一次性
    预建整套实例：9 组右侧 已学习技能按钮(1550)+技能名_1(1556)+威力_1(1558)+PP_1(1560)、
    4 组左侧 技能名(1555)+威力(1557)+PP(1559)、技能切换遮挡(1565)、系别图标对象池
    （对象族 2327 全部 20 种元素各 13 个，覆盖左4+右9），并加载全部类型纹理；
  · 接管 CallFunction("技能替换界面设置")：打开时只按当前宠物数据同步刷新预建实例的
    文本/坐标/显隐/序号（instance_vars[0]），不再销毁重建；实例池幂等复用（若被误删
    只补缺失槽位）；
  · 完全移除 v925/v930 的 rt.tick 包装与每帧扫描治愈；
  · 点击选卡/保存替换/关闭等原事件逻辑不变（1549/1550/1551/1554）。
"""
import hashlib
import shutil
import sys
import zipfile
from pathlib import Path

ROOT = Path('/workspace/work')
V891 = ROOT / 'v891'
SLIM = ROOT / 'slim' / 'assets' / 'www'
ZIP_OUT = ROOT / 'patch-3.11.931.zip'
ZIP_TIME = (2026, 12, 29, 0, 19, 0)


def md5(p: Path) -> str:
    h = hashlib.md5()
    with p.open('rb') as f:
        for chunk in iter(lambda: f.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


def build_zip(data_path: Path, ar_path: Path):
    zf = zipfile.ZipFile(ZIP_OUT, 'w')
    # 目录条目（与 930 包一致：ZIP_STORED 空内容，external_attr 1107099664）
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
    # 文件条目（external_attr 2175008768，ZIP_DEFLATED compression level 9）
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
    data931 = V891 / 'data_931.json'
    assert md5(data929) == '5af83c4e5ec57c20ecab03eca711aca0', 'data_929 基线被改动'
    shutil.copyfile(data929, data931)

    ar = SLIM / 'autoRuntime.js'
    src = ar.read_text(encoding='utf-8')
    must = [
        'v3.11.931',
        '加载时预生成',
        'window.__TQ_SKILLUI_PREBUILD__',
        'window.__TQ_SKILLUI_UPDATE__',
        'function ensurePool',
        'function updateSkillUI',
        'function computeState',
        '系别图标',
        '替换界面技能名_1',
    ]
    for m in must:
        assert m in src, f'autoRuntime 缺少要点：{m}'
    # 旧的每帧扫描治愈模块必须已彻底移除
    for old in ('__TQ_SKILLBOX_HEAL__', 'repairText', 'computeExpect'):
        assert old not in src, f'旧扫描治愈残留：{old}'

    assert md5(SLIM / 'data.json') == md5(data931), 'slim data.json 与 data_931 不一致'

    build_zip(data931, ar)
    z = zipfile.ZipFile(ZIP_OUT)
    infos = [(i.filename, i.date_time) for i in z.infolist()]
    assert infos == [
        ('assets/', ZIP_TIME),
        ('assets/www/', ZIP_TIME),
        ('assets/www/data.json', ZIP_TIME),
        ('assets/www/autoRuntime.js', ZIP_TIME),
    ], f'zip 条目异常：{infos}'
    print('data_931.json MD5:', md5(data931))
    print('autoRuntime.js MD5:', md5(ar), 'size:', ar.stat().st_size)
    print('patch-3.11.931.zip MD5:', md5(ZIP_OUT), 'size:', ZIP_OUT.stat().st_size)


if __name__ == '__main__':
    sys.exit(main())
