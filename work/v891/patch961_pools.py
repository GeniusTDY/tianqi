#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.11.961 阶段3：把新增 42 件金色装备/30 个特性加入既有随机礼包池，保证可获取。"""
import json
from pathlib import Path

V891 = Path('/workspace/work/v891')
DATA = V891 / 'data_961.json'
app = json.load(open('/tmp/qqapk/apk_961.json', encoding='utf-8'))
d = json.load(open(DATA, encoding='utf-8'))
P = d['project']

def get_by_path(root, path):
    x = root
    for q in path:
        x = x[q]
    return x

# 按内容查找字符串数组（元素 [2, 名称]）
def find_str_array(root, sample_names):
    res = []
    def rec(x, path):
        if isinstance(x, list):
            if len(x) >= 4 and all(isinstance(v, list) and len(v) == 2 and v[0] == 2 and isinstance(v[1], str) for v in x):
                names = {v[1] for v in x}
                if any(n in names for n in sample_names):
                    res.append(x)
            for i, v in enumerate(x):
                if isinstance(v, list):
                    rec(v, path + [i])
    rec(root, [])
    return res

gold_names = [it['name'] for it in app['gold_items']]
trait_names = [it['name'] for it in app['traits']]

# 装备池：sheet87 随机紫色装备礼包；sheet125 星盘奇遇随机装备
eq_sheets = [(87, ['传说无双战刃']), (125, ['普通铁齿战刃'])]
for si, sample in eq_sheets:
    arrs = find_str_array(P[6][si], sample)
    assert len(arrs) == 1, (si, len(arrs))
    arr = arrs[0]
    existing = {v[1] for v in arr}
    for n in gold_names:
        if n not in existing:
            arr.append([2, n])

# 特性池：sheet87 随机特性礼包；sheet125 星盘奇遇随机特性
tr_sheets = [(87, ['狂斗志']), (125, ['怒吼'])]
for si, sample in tr_sheets:
    arrs = find_str_array(P[6][si], sample)
    assert len(arrs) == 1, (si, len(arrs))
    arr = arrs[0]
    existing = {v[1] for v in arr}
    for n in trait_names:
        if n not in existing:
            arr.append([2, n])

with open(DATA, 'w', encoding='utf-8') as f:
    json.dump(d, f, ensure_ascii=False, separators=(',', ':'))
print('pools updated, size', DATA.stat().st_size)
